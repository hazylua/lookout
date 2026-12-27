import type { ServerWebSocket } from "bun";

export type SocketHandler = {
  open?(socket: Socket): void;
  message?(socket: Socket, message: string | Buffer): void;
  close?(socket: Socket): void;
};

export type Socket = ServerWebSocket<SocketHandler>;
