import type { LiveMessage, MeasuredZone } from "../../shared/live";
import { encodeFrame, type LiveFrame, type ZoneLevel } from "../../shared/protocol";
import type { Socket, SocketHandler } from "../shared/sockets";
import { readRequest } from "./requests";

const LONGEST_BACKLOG = 64 * 1024;

type Client = { streams: ReadonlySet<number>; wantsDebug: boolean };

export type Live = ReturnType<typeof createLive>;

export function createLive() {
  const clients = new Map<Socket, Client>();

  function listWatching(stream: number): [Socket, Client][] {
    return [...clients].filter(
      ([socket, client]) =>
        client.streams.has(stream) && socket.getBufferedAmount() < LONGEST_BACKLOG,
    );
  }

  return {
    connect(): SocketHandler {
      return {
        open: (socket) => void clients.set(socket, { streams: new Set(), wantsDebug: false }),
        close: (socket) => void clients.delete(socket),
        message(socket, message) {
          const client = clients.get(socket);
          const request = readRequest(message);
          if (client === undefined || request === undefined) return;
          if (request.type === "debug") client.wantsDebug = request.on;
          else client.streams = new Set(request.streams);
        },
      };
    },

    broadcast(message: LiveMessage) {
      const text = JSON.stringify(message);
      for (const socket of clients.keys()) socket.send(text);
    },

    broadcastFrame(frame: LiveFrame) {
      const bytes = encodeFrame(frame);
      for (const socket of clients.keys()) socket.sendBinary(bytes);
    },

    sendLevels(stream: number, levels: readonly ZoneLevel[]) {
      const watching = listWatching(stream);
      if (watching.length === 0) return;
      const bytes = encodeFrame({ type: "levels", stream, levels });
      for (const [socket] of watching) socket.sendBinary(bytes);
    },

    sendMeasurements(stream: number, measure: () => readonly MeasuredZone[]) {
      const watching = listWatching(stream).filter(([, client]) => client.wantsDebug);
      if (watching.length === 0) return;
      const text = JSON.stringify({
        type: "debug",
        stream,
        zones: measure(),
      } satisfies LiveMessage);
      for (const [socket] of watching) socket.send(text);
    },
  };
}
