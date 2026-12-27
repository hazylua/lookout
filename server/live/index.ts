import type { LiveMessage } from "../../shared/live";
import type { Socket, SocketHandler } from "../shared/sockets";

export type Live = ReturnType<typeof createLive>;

export function createLive() {
  const sockets = new Set<Socket>();
  return {
    connect(): SocketHandler {
      return {
        open: (socket) => void sockets.add(socket),
        close: (socket) => void sockets.delete(socket),
      };
    },
    broadcast(message: LiveMessage) {
      const text = JSON.stringify(message);
      for (const socket of sockets) socket.send(text);
    },
  };
}
