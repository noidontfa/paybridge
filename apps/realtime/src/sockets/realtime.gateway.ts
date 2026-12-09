import type { IncomingMessage } from 'node:http';
import { Inject, Logger } from '@nestjs/common';
import { WebSocketGateway, type OnGatewayConnection } from '@nestjs/websockets';
import {
  CLOSE_CODES,
  organizationRoom,
  paymentRoom,
  type ConnectionTicketClaims,
} from '@paybridge/realtime/contract';
import { WebSocket, type RawData } from 'ws';
import { z } from 'zod';
import { REALTIME_CONFIG, type RealtimeConfig } from '../config.js';
import { REFUSALS, type Refusal } from '../tickets/refusal.js';
import { TicketVerifier } from '../tickets/ticket-verifier.js';
import { OpenSockets } from './open-sockets.js';
import { Rooms, send } from './rooms.js';

const DEFAULT_AUTH_TIMEOUT_MS = 5_000;
/** The standard "internal error": the client may try again. */
const COULD_NOT_CHECK = 1011;

const authSchema = z.object({ type: z.literal('auth'), ticket: z.string() });

const roomOf = (claims: ConnectionTicketClaims): string =>
  'payment' in claims
    ? paymentRoom(claims.payment)
    : organizationRoom(claims.org, claims.mode);

/** The ticket of an auth message; undefined for anything else. */
function ticketIn(data: RawData): string | undefined {
  try {
    return authSchema.safeParse(JSON.parse((data as Buffer).toString())).data
      ?.ticket;
  } catch {
    // Not reported: the parser's error quotes the message, which may hold a ticket.
    return undefined;
  }
}

/**
 * Push-only: the one message read from a client is its first, which carries
 * its ticket.
 */
@WebSocketGateway()
export class RealtimeGateway implements OnGatewayConnection {
  private readonly logger = new Logger(RealtimeGateway.name);

  constructor(
    @Inject(REALTIME_CONFIG) private readonly config: RealtimeConfig,
    @Inject(TicketVerifier) private readonly tickets: TicketVerifier,
    @Inject(Rooms) private readonly rooms: Rooms,
    @Inject(OpenSockets) private readonly openSockets: OpenSockets,
  ) {}

  handleConnection(socket: WebSocket, request: IncomingMessage): void {
    // ws closes the socket itself; unheard, the error would end the process.
    socket.on('error', (error) => this.logger.debug(String(error)));
    const { origin } = request.headers;

    // The upgrade is already complete: a browser is told no close code for a
    // refused one, and would retry for ever.
    if (!origin || !this.config.allowedOrigins.includes(origin)) {
      this.refuse(socket, 'originRefused', origin);
      return;
    }

    this.openSockets.watch(socket);
    const deadline = setTimeout(
      () => this.refuse(socket, 'authTimeout', origin),
      this.config.authTimeoutMs ?? DEFAULT_AUTH_TIMEOUT_MS,
    );
    socket.once('close', () => clearTimeout(deadline));
    socket.once('message', (data) => {
      clearTimeout(deadline);
      void this.authenticate(socket, data, origin);
    });
  }

  private async authenticate(
    socket: WebSocket,
    data: RawData,
    origin: string,
  ): Promise<void> {
    // A message that arrives while the socket is closing counts for nothing.
    if (socket.readyState !== WebSocket.OPEN) return;
    const ticket = ticketIn(data);
    if (ticket === undefined) {
      this.refuse(socket, 'invalidAuthMessage', origin);
      return;
    }
    try {
      const verdict = await this.tickets.verify(ticket);
      if ('refusal' in verdict) {
        this.refuse(socket, verdict.refusal, origin);
        return;
      }
      // Gone while the ticket was checked: there is nothing to join.
      if (socket.readyState !== WebSocket.OPEN) return;
      const { claims } = verdict;
      this.rooms.join(
        roomOf(claims),
        socket,
        'permissions' in claims ? claims.permissions : [],
      );
      this.openSockets.accept(socket, claims);
      send(socket, { type: 'ready' });
    } catch (error) {
      this.logger.error(`Ticket could not be checked: ${String(error)}`);
      socket.close(COULD_NOT_CHECK, 'try again');
    }
  }

  private refuse(
    socket: WebSocket,
    refusal: Refusal,
    origin: string | undefined,
  ): void {
    const reason = REFUSALS[refusal];
    this.logger.warn(
      `Connection refused: ${reason} (origin ${origin ?? 'none'})`,
    );
    socket.close(CLOSE_CODES[refusal], reason);
  }
}
