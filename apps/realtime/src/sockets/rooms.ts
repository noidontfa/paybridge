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
  private readonly rooms = new Map<string, Set<WebSocket>>();

  /** For as long as the socket lives: rooms never change. */
  join(room: string, socket: WebSocket): void {
    const sockets = this.rooms.get(room) ?? new Set<WebSocket>();
    this.rooms.set(room, sockets.add(socket));
    socket.once('close', () => {
      sockets.delete(socket);
      if (sockets.size === 0) this.rooms.delete(room);
    });
  }

  deliver({ room, kind, id }: RealtimeUpdateMessage): void {
    for (const socket of this.rooms.get(room) ?? []) {
      send(socket, { type: 'update', kind, id });
    }
  }
}
