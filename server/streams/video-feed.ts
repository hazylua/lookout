import type { StreamFailure, VideoMessage } from "../../shared/streams";
import type { Socket } from "../shared/sockets";
import { RecentVideo, SegmentReader } from "./rules/mp4";
import { Supervisor } from "./supervisor";

const LINGER_MS = 10_000;
const LONGEST_BACKLOG = 4 * 1024 * 1024;

type Viewer = { skipping: boolean };

/** One ffmpeg process whose video goes to everyone watching the stream. */
export class VideoFeed {
  readonly #viewers = new Map<Socket, Viewer>();
  readonly #supervisor: Supervisor;
  readonly #recent = new RecentVideo();
  #reader = new SegmentReader();
  #announcement: VideoMessage = { type: "waiting" };
  #linger: Timer | undefined;

  constructor(command: () => string[], redact: (failure: StreamFailure) => StreamFailure) {
    this.#supervisor = new Supervisor({
      command,
      onStart: () => {
        this.#reader = new SegmentReader();
      },
      onOutput: (chunk) => this.#publish(chunk),
      onState: (_, failure) => {
        if (failure !== undefined) {
          this.#recent.init = undefined;
          this.#announce({ type: "waiting", failure: redact(failure) });
        }
      },
    });
  }

  add(socket: Socket) {
    clearTimeout(this.#linger);
    this.#viewers.set(socket, { skipping: this.#recent.fragments.length === 0 });
    socket.send(JSON.stringify(this.#announcement));
    if (this.#recent.init !== undefined) {
      socket.sendBinary(this.#recent.init);
      for (const fragment of this.#recent.fragments) socket.sendBinary(fragment);
    }
    this.#supervisor.start();
  }

  remove(socket: Socket) {
    this.#viewers.delete(socket);
    if (this.#viewers.size > 0) return;
    clearTimeout(this.#linger);
    this.#linger = setTimeout(() => {
      if (this.#viewers.size === 0) void this.stop();
    }, LINGER_MS);
  }

  retryNow() {
    this.#supervisor.retryNow();
  }

  async stop() {
    clearTimeout(this.#linger);
    const stopped = this.#supervisor.stop();
    this.#recent.init = undefined;
    this.#announcement = { type: "waiting" };
    await stopped;
  }

  closeViewers() {
    for (const socket of this.#viewers.keys()) socket.close();
  }

  #announce(message: VideoMessage) {
    this.#announcement = message;
    const text = JSON.stringify(message);
    for (const socket of this.#viewers.keys()) socket.send(text);
  }

  #publish(chunk: Uint8Array) {
    for (const segment of this.#reader.push(chunk)) {
      this.#recent.push(segment);
      if (segment.kind === "init") {
        this.#announce({ type: "video", mime: `video/mp4; codecs="${segment.codec ?? "avc1"}"` });
        for (const [socket, viewer] of this.#viewers) {
          viewer.skipping = true;
          socket.sendBinary(segment.bytes);
        }
        continue;
      }
      for (const [socket, viewer] of this.#viewers) {
        if (socket.getBufferedAmount() > LONGEST_BACKLOG) viewer.skipping = true;
        else if (segment.startsAtKeyframe) viewer.skipping = false;
        if (!viewer.skipping) socket.sendBinary(segment.bytes);
      }
    }
  }
}
