import { join } from "node:path";

import type { Stream, StreamFailure, StreamState } from "../../shared/streams";
import { encodeJpeg } from "../media-tools";
import { log } from "../shared/log";
import { endWithDescendants } from "../shared/processes";
import type { Socket } from "../shared/sockets";
import { maskAddress, maskSecrets } from "./rules/address";
import { detectorCommand, mjpegCommand, type Tool, viewerCommand } from "./rules/commands";
import { FrameReader } from "./rules/frames";
import { detectionSize, type Size } from "./rules/video";
import type { StoredStream } from "./store";
import { Supervisor } from "./supervisor";
import { VideoFeed } from "./video-feed";

const THUMBNAIL_EVERY_MS = 30_000;
const CHECK_VIEWER_EVERY_MS = 60_000;

export type Frame = { streamId: number; size: Size; bytes: Uint8Array; time: number };

export type MjpegViewer = { signal: AbortSignal; isAllowed: () => boolean };

export type MonitorParts = {
  ffmpeg: Tool;
  thumbnailDir: string;
  onChange: () => void;
  onState: (streamId: number, state: StreamState) => void;
  onFrame: (frame: Frame) => void;
  onReconnected: (stream: StoredStream) => void;
};

export class Monitor {
  #stream: StoredStream;
  readonly #parts: MonitorParts;
  readonly #detector: Supervisor;
  readonly #feed: VideoFeed;
  #state: StreamState = "connecting";
  #failure: StreamFailure | undefined;
  #hasFailed = false;
  #thumbnailAt: number | undefined;
  #thumbnailDueAt = 0;
  readonly #mjpegEnds = new Set<() => void>();

  constructor(stream: StoredStream, parts: MonitorParts) {
    this.#stream = stream;
    this.#parts = parts;
    const size = detectionSize(stream);
    const frames = new FrameReader(size, (bytes) => {
      const time = Date.now();
      parts.onFrame({ streamId: stream.id, size, bytes, time });
      if (time >= this.#thumbnailDueAt) this.#saveThumbnail(bytes, size, time);
    });
    const { address, detectionAddress, transport, converted } = stream;
    const redact = (failure: StreamFailure) => redactFailure(failure, address);
    this.#detector = new Supervisor({
      command: () =>
        detectorCommand(parts.ffmpeg, { address: detectionAddress ?? address, transport }, stream),
      onStart: () => frames.reset(),
      onOutput: (chunk) => frames.push(chunk),
      onState: (state, failure) => this.#setState(state, failure && redact(failure)),
    });
    this.#feed = new VideoFeed(
      () => viewerCommand(parts.ffmpeg, { address, transport }, converted),
      redact,
    );
  }

  get stored(): StoredStream {
    return this.#stream;
  }

  get thumbnailPath(): string {
    return join(this.#parts.thumbnailDir, `${this.#stream.id}.jpg`);
  }

  start() {
    this.#detector.start();
  }

  retryNow() {
    this.#detector.retryNow();
    this.#feed.retryNow();
  }

  async stop() {
    this.#feed.closeViewers();
    for (const end of this.#mjpegEnds) end();
    await Promise.all([this.#detector.stop(), this.#feed.stop()]);
  }

  relabel(changes: Partial<Pick<StoredStream, "name" | "muted">>) {
    this.#stream = { ...this.#stream, ...changes };
  }

  addViewer(socket: Socket) {
    this.#feed.add(socket);
  }

  removeViewer(socket: Socket) {
    this.#feed.remove(socket);
  }

  openMjpeg({ signal, isAllowed }: MjpegViewer): ReadableStream<Uint8Array> {
    const child = Bun.spawn(mjpegCommand(this.#parts.ffmpeg, this.#stream), {
      stdin: "ignore",
      stdout: "pipe",
      stderr: "ignore",
      windowsHide: true,
    });
    const end = () => void endWithDescendants(child, 0);
    this.#mjpegEnds.add(end);
    const check = setInterval(() => {
      if (!isAllowed()) end();
    }, CHECK_VIEWER_EVERY_MS);
    void child.exited.then(() => {
      clearInterval(check);
      this.#mjpegEnds.delete(end);
    });
    signal.addEventListener("abort", end, { once: true });
    return child.stdout;
  }

  describe(): Stream {
    const { address, detectionAddress: _, ...shown } = this.#stream;
    return {
      ...shown,
      address: maskAddress(address),
      state: this.#state,
      ...(this.#failure === undefined ? {} : { failure: this.#failure }),
      ...(this.#thumbnailAt === undefined ? {} : { thumbnailAt: this.#thumbnailAt }),
    };
  }

  #setState(state: StreamState, failure: StreamFailure | undefined) {
    this.#state = state;
    this.#failure = failure;
    if (state === "live") {
      this.#thumbnailDueAt = 0;
      this.#feed.retryNow();
      if (this.#hasFailed) this.#parts.onReconnected(this.#stream);
      this.#hasFailed = false;
    } else if (failure !== undefined) this.#hasFailed = true;
    log.info("stream.state", { stream: this.#stream.id, state, ...failure });
    this.#parts.onState(this.#stream.id, state);
    this.#parts.onChange();
  }

  #saveThumbnail(frame: Uint8Array, size: Size, time: number) {
    this.#thumbnailDueAt = time + THUMBNAIL_EVERY_MS;
    void this.#writeThumbnail(frame.slice(), size, time).catch((error: unknown) => {
      log.warn("stream.thumbnailFailed", { stream: this.#stream.id, cause: String(error) });
    });
  }

  async #writeThumbnail(frame: Uint8Array, size: Size, time: number) {
    const picture = await encodeJpeg(this.#parts.ffmpeg.path, frame, size);
    if (picture === undefined) return;
    await Bun.write(this.thumbnailPath, picture);
    this.#thumbnailAt = time;
    this.#parts.onChange();
  }
}

function redactFailure(failure: StreamFailure, address: string): StreamFailure {
  return failure.detail === undefined
    ? failure
    : { ...failure, detail: maskSecrets(failure.detail, address) };
}
