import {
  Inject,
  Injectable,
  Logger,
  type OnModuleDestroy,
  type OnModuleInit,
} from '@nestjs/common';
import {
  CLOSE_CODES,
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
    this.owners.set(socket, ownerOf(claims));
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
    const [subject, matches] =
      'userId' in message
        ? ([
            `User ${message.userId}`,
            (owner: Owner) => owner.userId === message.userId,
          ] as const)
        : ([
            `Organization ${message.organizationId}`,
            (owner: Owner) => owner.organizationId === message.organizationId,
          ] as const);
    let closed = 0;
    for (const [socket, owner] of this.owners) {
      if (!matches(owner)) continue;
      socket.close(CLOSE_CODES.revoked, 'revoked');
      closed += 1;
    }
    if (closed > 0) {
      this.logger.log(`Revoked: ${subject}, ${closed} socket(s) closed`);
    }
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
