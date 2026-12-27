import type { Database } from "bun:sqlite";
import { mkdirSync } from "node:fs";
import { rm } from "node:fs/promises";
import { join } from "node:path";

import type { ApiErrorCode } from "../../shared/api";
import { MAX_STREAM_NAME_LENGTH, type Stream } from "../../shared/streams";
import { log } from "../shared/log";
import type { SocketHandler } from "../shared/sockets";
import { type Frame, Monitor } from "./monitor";
import { probe, probeOver } from "./probe";
import { guessSmallerStream, maskSecrets, parseAddress } from "./rules/address";
import type { Tool } from "./rules/commands";
import { isSameVideo } from "./rules/video";
import {
  deleteStream,
  insertStream,
  listStoredStreams,
  type StoredStream,
  updateStream,
} from "./store";

export type StreamTools = { ffmpeg: Tool; ffprobe: Tool };

export type StreamsParts = {
  database: Database;
  dataDir: string;
  tools: StreamTools;
  onChange: () => void;
  onFrame?: (frame: Frame) => void;
};

export type StreamResult =
  | { ok: true; stream: Stream }
  | { ok: false; code: ApiErrorCode; detail?: string };

export type Streams = ReturnType<typeof createStreams>;

export function createStreams({ database, dataDir, tools, onChange, onFrame }: StreamsParts) {
  const thumbnailDir = join(dataDir, "thumbnails");
  mkdirSync(thumbnailDir, { recursive: true });
  const monitors = new Map<number, Monitor>();
  const parts = {
    ffmpeg: tools.ffmpeg,
    thumbnailDir,
    onChange,
    onFrame: onFrame ?? (() => {}),
    onReconnected: (stream: StoredStream) => void refreshVideo(stream),
  };

  function open(stream: StoredStream): Monitor {
    const monitor = new Monitor(stream, parts);
    monitors.set(stream.id, monitor);
    monitor.start();
    return monitor;
  }

  async function replace(monitor: Monitor, stream: StoredStream): Promise<Monitor> {
    updateStream(database, stream);
    const replacement = open(stream);
    await monitor.stop();
    onChange();
    return replacement;
  }

  async function refreshVideo(before: StoredStream) {
    const result = await probeOver(tools.ffprobe, before);
    const monitor = monitors.get(before.id);
    if (!result.ok || monitor === undefined || monitor.stored.address !== before.address) return;
    const stream = { ...monitor.stored, ...result.video };
    if (!isSameVideo(stream, monitor.stored)) await replace(monitor, stream);
  }

  async function check(address: string) {
    const result = await probe(tools.ffprobe, address);
    if (!result.ok) {
      const { code, detail } = result.failure;
      log.info("stream.checkFailed", { code });
      return detail === undefined
        ? { ok: false as const, code }
        : { ok: false as const, code, detail: maskSecrets(detail, address) };
    }
    const { source, video } = result;
    const smaller = guessSmallerStream(address);
    const answers =
      smaller !== undefined && (await probeOver(tools.ffprobe, { ...source, address: smaller })).ok;
    return { ok: true as const, ...source, ...video, detectionAddress: answers ? smaller : null };
  }

  return {
    start() {
      for (const stream of listStoredStreams(database)) open(stream);
    },

    async stop() {
      await Promise.all([...monitors.values()].map((monitor) => monitor.stop()));
    },

    has: (id: number) => monitors.has(id),

    list: (): Stream[] => [...monitors.values()].map((monitor) => monitor.describe()),

    async add(input: { name: string; address: string }): Promise<StreamResult> {
      const name = readName(input.name);
      if (name === undefined) return { ok: false, code: "nameLength" };
      const parsed = parseAddress(input.address);
      if (!parsed.ok) return { ok: false, code: parsed.reason };
      const checked = await check(parsed.address);
      if (!checked.ok) return checked;
      const { ok: _, ...details } = checked;
      const monitor = open(insertStream(database, { name, ...details }));
      onChange();
      return { ok: true, stream: monitor.describe() };
    },

    async edit(id: number, input: { name?: string; address?: string }): Promise<StreamResult> {
      const monitor = monitors.get(id);
      if (monitor === undefined) return { ok: false, code: "missing" };
      const name = readName(input.name ?? monitor.stored.name);
      if (name === undefined) return { ok: false, code: "nameLength" };
      const parsed = parseAddress(input.address ?? monitor.stored.address, monitor.stored.address);
      if (!parsed.ok) return { ok: false, code: parsed.reason };

      if (parsed.address === monitor.stored.address) {
        monitor.rename(name);
        updateStream(database, monitor.stored);
        onChange();
        return { ok: true, stream: monitor.describe() };
      }
      const checked = await check(parsed.address);
      if (!checked.ok) return checked;
      if (monitors.get(id) !== monitor) return { ok: false, code: "missing" };
      const { ok: _, ...details } = checked;
      const replacement = await replace(monitor, { id, name, ...details });
      return { ok: true, stream: replacement.describe() };
    },

    async remove(id: number): Promise<boolean> {
      const monitor = monitors.get(id);
      if (monitor === undefined) return false;
      monitors.delete(id);
      deleteStream(database, id);
      onChange();
      await monitor.stop();
      await rm(monitor.thumbnailPath, { force: true });
      return true;
    },

    retry(id: number): boolean {
      monitors.get(id)?.retryNow();
      return monitors.has(id);
    },

    thumbnail(id: number): Bun.BunFile | undefined {
      const monitor = monitors.get(id);
      return monitor && Bun.file(monitor.thumbnailPath);
    },

    watch(id: number): SocketHandler | undefined {
      if (!monitors.has(id)) return undefined;
      return {
        open(socket) {
          const monitor = monitors.get(id);
          if (monitor === undefined) socket.close();
          else monitor.addViewer(socket);
        },
        close: (socket) => monitors.get(id)?.removeViewer(socket),
      };
    },

    mjpeg(id: number, signal: AbortSignal): ReadableStream<Uint8Array> | undefined {
      return monitors.get(id)?.openMjpeg(signal);
    },
  };
}

function readName(text: string): string | undefined {
  const name = text.trim();
  return name.length > 0 && name.length <= MAX_STREAM_NAME_LENGTH ? name : undefined;
}
