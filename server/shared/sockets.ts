import type { ServerWebSocket } from "bun";

/** Carried by each WebSocket, so the subject that opened it handles it. */
export type SocketHandler = {
  open?(socket: Socket): void;
  message?(socket: Socket, message: string | Buffer): void;
  close?(socket: Socket): void;
};

export type Socket = ServerWebSocket<SocketHandler>;
