import type { Database } from "bun:sqlite";

import type { MediaTools } from "../../shared/media-tools";
import page from "../../web/app/index.html";
import { createGate } from "../auth";
import { createDetection } from "../detection";
import { createEvents, eventRoutes } from "../events";
import { createLive } from "../live";
import { encodeJpeg } from "../media-tools";
import { answersQueries } from "../shared/database";
import { reply } from "../shared/http";
import { log } from "../shared/log";
import type { SocketHandler } from "../shared/sockets";
import { createSounds, soundRoutes } from "../sounds";
import { createStreams, streamRoutes, type StreamTools } from "../streams";
import { createZones, zoneRoutes } from "../zones";
import { buildHealth } from "./health";

export type ServerParts = {
  host: string;
  port: number;
  development: boolean;
  database: Database;
  dataDir: string;
  mediaTools: MediaTools;
  toolPaths: { ffmpeg: string; ffprobe: string };
  hasPassword: boolean;
};

export function startServer(parts: ServerParts) {
  const { host, port, development, database, dataDir, mediaTools, hasPassword } = parts;
  const live = createLive();
  const gate = createGate(database, { hasPassword });
  const streams = createStreams({
    database,
    dataDir,
    tools: listStreamTools(parts),
    onChange: () => live.broadcast({ type: "changed", what: "streams" }),
    onState(stream, state) {
      live.broadcastFrame({ type: "status", stream, state });
      if (state !== "live") detection.forget(stream);
    },
    onFrame: (frame) => detection.onFrame(frame),
  });

  const zones = createZones({
    database,
    hasStream: streams.has,
    hasSound: (id) => sounds.has(id),
    onChange(stream) {
      detection.reloadZones(stream);
      live.broadcast({ type: "changed", what: "zones", stream });
    },
  });

  const sounds = createSounds({
    database,
    dataDir,
    listUses: (soundId) =>
      zones
        .list()
        .filter((zone) => zone.soundId === soundId)
        .map((zone) => ({ zone: zone.label, stream: streams.nameOf(zone.streamId) })),
    replaceInZones: zones.replaceSound,
    onChange: () => live.broadcast({ type: "changed", what: "sounds" }),
  });

  const events = createEvents({
    database,
    dataDir,
    encodePicture: (frame, size) => encodeJpeg(parts.toolPaths.ffmpeg, frame, size),
    onChange: () => live.broadcast({ type: "changed", what: "events" }),
  });

  const detection = createDetection({
    listZones: zones.list,
    onLevels: (stream, readings) =>
      live.sendLevels(
        stream,
        readings.map(({ zone, level }) => ({ zone: zone.id, level })),
      ),
    onMeasured: (stream, readings) =>
      live.sendMeasurements(stream, () =>
        readings.map(({ zone, movingShare, neededShare }) => ({
          zone: zone.id,
          moving: movingShare,
          needed: neededShare,
        })),
      ),
    onTrigger(zone, frame) {
      const event = events.record(zone, streams.nameOf(zone.streamId), frame);
      log.info("zone.triggered", { stream: zone.streamId, zone: zone.id });
      live.broadcastFrame({
        type: "trigger",
        stream: zone.streamId,
        zone: zone.id,
        event,
        time: frame.time,
      });
    },
  });

  const server = Bun.serve<SocketHandler>({
    hostname: hasPassword ? host : "127.0.0.1",
    port,
    development,
    routes: {
      "/": page,
      "/streams/:id": page,
      "/alerts": page,
      "/settings": page,
      "/styles": page,
      "/health": {
        GET: () => {
          const health = buildHealth(answersQueries(database), mediaTools);
          return reply(health, { status: health.status === "failed" ? 503 : 200 });
        },
      },
      ...gate.routes,
      ...streamRoutes(streams, gate),
      ...zoneRoutes(zones, gate),
      ...soundRoutes(sounds, gate),
      ...eventRoutes(events, gate),
      "/ws": { GET: gate.upgrade<"/ws">(() => live.connect()) },
    },
    fetch: () => new Response(null, { status: 404 }),
    websocket: {
      open: (socket) => socket.data.open?.(socket),
      message: (socket, message) => socket.data.message?.(socket, message),
      close: (socket) => socket.data.close?.(socket),
      maxPayloadLength: 64 * 1024,
      backpressureLimit: 64 * 1024 * 1024,
      perMessageDeflate: false,
    },
  });
  events.start();
  streams.start();

  return {
    port: server.port ?? port,
    async stop() {
      gate.stop();
      await Promise.all([streams.stop(), server.stop(true)]);
      await events.stop();
    },
  };
}

function listStreamTools({ mediaTools, toolPaths }: ServerParts): StreamTools {
  const { ffmpeg, ffprobe } = mediaTools;
  return {
    ffmpeg: {
      path: toolPaths.ffmpeg,
      version: ffmpeg.state === "found" ? ffmpeg.version : undefined,
    },
    ffprobe: {
      path: toolPaths.ffprobe,
      version: ffprobe.state === "found" ? ffprobe.version : undefined,
    },
  };
}
