import { Injectable } from '@nestjs/common';
import type {
  RealtimeUpdateMessage,
  ServerMessage,
} from '@paybridge/realtime/contract';
import { WebSocket } from 'ws';

export function send(socket: WebSocket, message: ServerMessage): void {
  if (socket.readyState === WebSocket.OPEN) {
    socket.send(JSON.stringify(message));
  }
}

/** This instance's authenticated sockets, by the room their ticket named. */
@Injectable()
export class Rooms {
  private readonly rooms = new Map<
    string,
    Map<WebSocket, ReadonlySet<string>>
  >();

  /**
   * For as long as the socket lives: rooms and Permissions never change. The
   * Permissions are those its ticket holds (none for a Customer).
   */
  join(
    room: string,
    socket: WebSocket,
    permissions: readonly string[] = [],
  ): void {
    const sockets =
      this.rooms.get(room) ?? new Map<WebSocket, ReadonlySet<string>>();
    sockets.set(socket, new Set(permissions));
    this.rooms.set(room, sockets);
    socket.once('close', () => {
      sockets.delete(socket);
      if (sockets.size === 0) this.rooms.delete(room);
    });
  }

  /**
   * To every socket of the room, or, when the update needs a Permission, to
   * those whose ticket holds it.
   */
  deliver({ room, kind, id, permission }: RealtimeUpdateMessage): void {
    for (const [socket, held] of this.rooms.get(room) ?? []) {
      if (permission !== undefined && !held.has(permission)) continue;
      send(socket, { type: 'update', kind, id });
    }
  }
}
