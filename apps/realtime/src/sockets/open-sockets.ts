import {
  Inject,
  Injectable,
  Logger,
  type OnModuleDestroy,
  type OnModuleInit,
} from '@nestjs/common';
import {
  CLOSE_CODES,
  TICKET_LIFETIME_SECONDS,
  type ConnectionTicketClaims,
  type RevocationMessage,
} from '@paybridge/realtime/contract';
import { WebSocket } from 'ws';
import { REALTIME_CONFIG, type RealtimeConfig } from '../config.js';

const DEFAULT_SOCKET_LIFETIME_MS = 60 * 60_000;
const DEFAULT_PING_INTERVAL_MS = 30_000;

/** Who an accepted socket belongs to, as its ticket said. */
interface Owner {
  readonly userId: string | undefined;
  /** Set for a User of an Organization; a Super Admin viewing one has none. */
  readonly organizationId: string | undefined;
}

/** How long a revocation is remembered: past a ticket's life no ticket predates it. */
const REVOCATION_MEMORY_MS = (TICKET_LIFETIME_SECONDS + 10) * 1000;

interface RememberedRevocation {
  readonly message: RevocationMessage;
  readonly at: number;
}

const ownerOf = (claims: ConnectionTicketClaims): Owner =>
  // A Customer's ticket names no User, and neither revocation concerns it.
  'sub' in claims
    ? {
        userId: claims.sub,
        organizationId: claims.role === 'SUPER_ADMIN' ? undefined : claims.org,
      }
    : { userId: undefined, organizationId: undefined };

/**
 * What keeps open sockets honest (ADR 0018): a ticket is checked only when a
 * socket connects, so after that a socket ends by a revocation, by its
 * lifetime, or because it stopped answering pings.
 */
@Injectable()
export class OpenSockets implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(OpenSockets.name);
  /** Every socket that has passed the origin check, with whether it has ponged. */
  private readonly alive = new Map<WebSocket, boolean>();
  private readonly owners = new Map<WebSocket, Owner>();
  /** Revocations of the last minute or so, for sockets still being verified. */
  private recentRevocations: RememberedRevocation[] = [];
  private heartbeat: NodeJS.Timeout | undefined;

  constructor(
    @Inject(REALTIME_CONFIG) private readonly config: RealtimeConfig,
  ) {}

  onModuleInit(): void {
    this.heartbeat = setInterval(
      () => this.ping(),
      this.config.pingIntervalMs ?? DEFAULT_PING_INTERVAL_MS,
    );
  }

  onModuleDestroy(): void {
    clearInterval(this.heartbeat);
  }

  /** Pings the socket from now on, until it ends. Ticket or not. */
  watch(socket: WebSocket): void {
    this.alive.set(socket, true);
    socket.on('pong', () => this.alive.set(socket, true));
    socket.once('close', () => {
      this.alive.delete(socket);
      this.owners.delete(socket);
    });
  }

  /** The socket's ticket was accepted: its life is now limited. */
  accept(socket: WebSocket, claims: ConnectionTicketClaims): void {
    const owner = ownerOf(claims);
    // A revocation after the ticket was issued has not seen this socket: it
    // arrived while the ticket was being checked, or before the socket
    // connected. The ticket's `iat` is in whole seconds, so a revocation in
    // the same second counts: a spurious close only makes the page reconnect.
    const issuedAt = 'iat' in claims ? claims.iat * 1000 : 0;
    const revoked = this.forgetOldRevocations().find(
      ({ message, at }) => at >= issuedAt && this.concerns(message, owner),
    );
    if (revoked) {
      this.logger.log('Revoked while connecting: socket closed');
      socket.close(CLOSE_CODES.revoked, 'revoked');
      return;
    }
    this.owners.set(socket, owner);
    const timer = setTimeout(() => {
      this.logger.log('Lifetime ended: socket closed, the page reconnects');
      socket.close(CLOSE_CODES.lifetimeEnded, 'lifetime ended');
    }, this.config.socketLifetimeMs ?? DEFAULT_SOCKET_LIFETIME_MS);
    socket.once('close', () => clearTimeout(timer));
  }

  /**
   * Closes the sockets of a User, or of an Organization's Users. A Super
   * Admin viewing the Organization and the Customers of its Payments are not
   * its Users.
   */
  revoke(message: RevocationMessage): void {
    this.forgetOldRevocations().push({ message, at: Date.now() });
    const subject =
      'userId' in message
        ? `User ${message.userId}`
        : `Organization ${message.organizationId}`;
    let closed = 0;
    for (const [socket, owner] of this.owners) {
      if (!this.concerns(message, owner)) continue;
      socket.close(CLOSE_CODES.revoked, 'revoked');
      closed += 1;
    }
    if (closed > 0) {
      this.logger.log(`Revoked: ${subject}, ${closed} socket(s) closed`);
    }
  }

  private concerns(message: RevocationMessage, owner: Owner): boolean {
    return 'userId' in message
      ? owner.userId === message.userId
      : owner.organizationId === message.organizationId;
  }

  private forgetOldRevocations(): RememberedRevocation[] {
    const oldest = Date.now() - REVOCATION_MEMORY_MS;
    this.recentRevocations = this.recentRevocations.filter(
      ({ at }) => at >= oldest,
    );
    return this.recentRevocations;
  }

  private ping(): void {
    for (const [socket, answered] of this.alive) {
      if (!answered) {
        // Gone without a word: there is no one to say goodbye to.
        this.logger.warn('Heartbeat missed: socket terminated');
        socket.terminate();
        continue;
      }
      this.alive.set(socket, false);
      if (socket.readyState === WebSocket.OPEN) socket.ping();
    }
  }
}
