import type { Database } from "bun:sqlite";
import { mkdirSync } from "node:fs";
import { rm } from "node:fs/promises";
import { join } from "node:path";

import type { ApiErrorCode } from "../../shared/api";
import {
  MAX_STREAM_NAME_LENGTH,
  type RecorderCamera,
  type Stream,
  type StreamChanges,
  type StreamInput,
  type StreamState,
} from "../../shared/streams";
import { log } from "../shared/log";
import type { SocketHandler } from "../shared/sockets";
import { type Frame, type MjpegViewer, Monitor } from "./monitor";
import { probe, probeOver, type ProbeResult } from "./probe";
import { searchRecorder } from "./recorder";
import { guessSmallerStream, maskSecrets, parseAddress } from "./rules/address";
import type { Tool } from "./rules/commands";
import { findChannel, isSameCamera, pickChannel } from "./rules/recorder";
import { isFastEnoughToDetect, isSameVideo } from "./rules/video";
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
  onState: (streamId: number, state: StreamState) => void;
  onFrame: (frame: Frame) => void;
};

export type Refusal = { ok: false; code: ApiErrorCode; detail?: string };
export type StreamResult = { ok: true; stream: Stream } | Refusal;
export type RecorderResult = { ok: true; cameras: RecorderCamera[] } | Refusal;

export type Streams = ReturnType<typeof createStreams>;

export function createStreams({ database, dataDir, tools, onChange, ...listeners }: StreamsParts) {
  const thumbnailDir = join(dataDir, "thumbnails");
  mkdirSync(thumbnailDir, { recursive: true });
  const monitors = new Map<number, Monitor>();
  const parts = {
    ffmpeg: tools.ffmpeg,
    thumbnailDir,
    onChange,
    ...listeners,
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
    if (!result.ok) return refuseCheck(result, address);
    const { source, video } = result;
    const smaller = guessSmallerStream(address);
    const small =
      smaller === undefined
        ? undefined
        : await probeOver(tools.ffprobe, { ...source, address: smaller });
    const usesSmaller = small?.ok === true && isFastEnoughToDetect(small.video.fps, video.fps);
    return {
      ok: true as const,
      ...source,
      ...video,
      detectionAddress: usesSmaller ? small.source.address : null,
    };
  }

  return {
    start() {
      for (const stream of listStoredStreams(database)) open(stream);
    },

    async stop() {
      await Promise.all([...monitors.values()].map((monitor) => monitor.stop()));
    },

    has: (id: number) => monitors.has(id),

    nameOf: (id: number) => monitors.get(id)?.stored.name ?? "",

    list: (): Stream[] => [...monitors.values()].map((monitor) => monitor.describe()),

    async search(input: string): Promise<RecorderResult> {
      const parsed = parseAddress(input);
      if (!parsed.ok) return { ok: false, code: parsed.reason };
      const { address } = parsed;
      if (findChannel(address) === undefined) return { ok: false, code: "noChannel" };
      const first = await probe(tools.ffprobe, address);
      if (!first.ok) return refuseCheck(first, address);
      const cameras = await searchRecorder(first, (source) => probeOver(tools.ffprobe, source));
      const added = [...monitors.values()].map((monitor) => monitor.stored.address);
      const isAdded = (channel: number) =>
        added.some((other) => isSameCamera(other, pickChannel(address, channel)));
      return {
        ok: true,
        cameras: cameras.map((camera) => ({ ...camera, isAdded: isAdded(camera.channel) })),
      };
    },

    async add(input: StreamInput): Promise<StreamResult> {
      const name = readName(input.name);
      if (name === undefined) return { ok: false, code: "nameLength" };
      const parsed = parseAddress(input.address);
      if (!parsed.ok) return { ok: false, code: parsed.reason };
      const { channel } = input;
      const checked = await check(
        channel === undefined ? parsed.address : pickChannel(parsed.address, channel),
      );
      if (!checked.ok) return checked;
      const { ok: _, ...details } = checked;
      const monitor = open(insertStream(database, { name, muted: false, ...details }));
      onChange();
      return { ok: true, stream: monitor.describe() };
    },

    async edit(id: number, input: StreamChanges): Promise<StreamResult> {
      const monitor = monitors.get(id);
      if (monitor === undefined) return { ok: false, code: "missing" };
      const name = readName(input.name ?? monitor.stored.name);
      if (name === undefined) return { ok: false, code: "nameLength" };
      const { muted = monitor.stored.muted } = input;
      const parsed = parseAddress(input.address ?? monitor.stored.address, monitor.stored.address);
      if (!parsed.ok) return { ok: false, code: parsed.reason };

      if (parsed.address === monitor.stored.address) {
        monitor.relabel({ name, muted });
        updateStream(database, monitor.stored);
        onChange();
        return { ok: true, stream: monitor.describe() };
      }
      const checked = await check(parsed.address);
      if (!checked.ok) return checked;
      if (monitors.get(id) !== monitor) return { ok: false, code: "missing" };
      const { ok: _, ...details } = checked;
      const replacement = await replace(monitor, { id, name, muted, ...details });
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

    mjpeg(id: number, viewer: MjpegViewer): ReadableStream<Uint8Array> | undefined {
      return monitors.get(id)?.openMjpeg(viewer);
    },
  };
}

function refuseCheck({ failure }: ProbeResult & { ok: false }, address: string): Refusal {
  const { code, detail } = failure;
  log.info("stream.checkFailed", { code });
  return detail === undefined
    ? { ok: false, code }
    : { ok: false, code, detail: maskSecrets(detail, address) };
}

function readName(text: string): string | undefined {
  const name = text.trim();
  return name.length > 0 && name.length <= MAX_STREAM_NAME_LENGTH ? name : undefined;
}
