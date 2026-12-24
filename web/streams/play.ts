import type { StreamFailure, VideoMessage } from "../../shared/streams";
import { planPlayback, type TimeRange } from "./rules";

const RETRY_MS = 1500;
const SILENCE_MS = 8000;
const HIDDEN_MS = 5000;

export type Playback =
  | { state: "loading" }
  | { state: "playing" }
  | { state: "blocked" }
  | { state: "unsupported" }
  | { state: "waiting"; failure?: StreamFailure };

type Source = MediaSource & { readonly streaming?: boolean };
type SourceConstructor = { new (): Source; isTypeSupported(type: string): boolean };

function findMediaSource(): SourceConstructor | undefined {
  const scope = globalThis as { MediaSource?: unknown; ManagedMediaSource?: unknown };
  return (scope.MediaSource ?? scope.ManagedMediaSource) as SourceConstructor | undefined;
}

/** Plays a stream until the returned function is called. */
export function play(
  video: HTMLVideoElement,
  streamId: number,
  onPlayback: (playback: Playback) => void,
): () => void {
  const MediaSourceHere = findMediaSource();
  if (MediaSourceHere === undefined) {
    onPlayback({ state: "unsupported" });
    return () => {};
  }

  let socket: WebSocket | undefined;
  let retry: ReturnType<typeof setTimeout> | undefined;
  let hide: ReturnType<typeof setTimeout> | undefined;
  let picture: SourceBuffer | undefined;
  let source: Source | undefined;
  let waiting: ArrayBuffer[] = [];
  let lastDataAt = 0;
  let expectsData = false;

  function connect() {
    clearTimeout(retry);
    if (socket !== undefined) return;
    const opened = new WebSocket(`${location.origin.replace(/^http/, "ws")}/ws/video/${streamId}`);
    opened.binaryType = "arraybuffer";
    socket = opened;
    opened.addEventListener("message", ({ data }: MessageEvent<string | ArrayBuffer>) => {
      if (socket !== opened) return;
      lastDataAt = Date.now();
      if (typeof data === "string") receive(JSON.parse(data) as VideoMessage);
      else {
        waiting.push(data);
        append();
      }
    });
    opened.addEventListener("close", () => {
      if (socket !== opened) return;
      socket = undefined;
      expectsData = false;
      retry = setTimeout(connect, RETRY_MS);
    });
  }

  function disconnect() {
    clearTimeout(retry);
    const closed = socket;
    socket = undefined;
    expectsData = false;
    closed?.close();
  }

  function receive(message: VideoMessage) {
    if (message.type === "waiting") {
      expectsData = false;
      const { failure } = message;
      onPlayback(failure === undefined ? { state: "loading" } : { state: "waiting", failure });
      return;
    }
    if (MediaSourceHere?.isTypeSupported(message.mime) !== true) {
      stop();
      onPlayback({ state: "unsupported" });
      return;
    }
    expectsData = true;
    open(new MediaSourceHere(), message.mime);
  }

  function open(next: Source, mime: string) {
    source = next;
    picture = undefined;
    waiting = [];
    // ManagedMediaSource doesn't open while the video could play on another device.
    video.disableRemotePlayback = true;
    const address = URL.createObjectURL(next);
    next.addEventListener(
      "sourceopen",
      () => {
        URL.revokeObjectURL(address);
        if (source !== next) return;
        picture = next.addSourceBuffer(mime);
        picture.addEventListener("updateend", () => {
          follow();
          append();
        });
        append();
      },
      { once: true },
    );
    video.src = address;
    video.play().catch((error: unknown) => {
      if (error instanceof DOMException && error.name === "NotAllowedError") {
        onPlayback({ state: "blocked" });
      }
    });
  }

  function append() {
    if (picture === undefined || picture.updating || source?.readyState !== "open") return;
    const next = waiting.shift();
    if (next === undefined) return;
    try {
      picture.appendBuffer(next);
    } catch (error) {
      if (error instanceof DOMException && error.name === "QuotaExceededError") {
        waiting = [];
        const last = readRanges().at(-1);
        if (last !== undefined) picture.remove(0, last.end);
      } else restart();
    }
  }

  function readRanges(): TimeRange[] {
    const buffered = picture?.buffered;
    if (buffered === undefined) return [];
    return Array.from({ length: buffered.length }, (_, index) => ({
      start: buffered.start(index),
      end: buffered.end(index),
    }));
  }

  function follow() {
    if (picture === undefined || source?.readyState !== "open") return;
    const { rate, seekTo, removeBefore } = planPlayback(readRanges(), video.currentTime);
    if (video.playbackRate !== rate) video.playbackRate = rate;
    if (seekTo !== undefined) video.currentTime = seekTo;
    if (removeBefore !== undefined && !picture.updating) picture.remove(0, removeBefore);
  }

  function restart() {
    disconnect();
    retry = setTimeout(connect, RETRY_MS);
  }

  const onPlaying = () => onPlayback({ state: "playing" });
  const onError = () => {
    if (source !== undefined) restart();
  };
  const onVisibility = () => {
    clearTimeout(hide);
    if (document.hidden) hide = setTimeout(disconnect, HIDDEN_MS);
    else connect();
  };
  const watch = setInterval(() => {
    if (expectsData && Date.now() - lastDataAt > SILENCE_MS) restart();
  }, 1000);

  function stop() {
    clearInterval(watch);
    clearTimeout(hide);
    document.removeEventListener("visibilitychange", onVisibility);
    video.removeEventListener("playing", onPlaying);
    video.removeEventListener("error", onError);
    disconnect();
    source = undefined;
    picture = undefined;
    waiting = [];
    video.removeAttribute("src");
    video.load();
  }

  document.addEventListener("visibilitychange", onVisibility);
  video.addEventListener("playing", onPlaying);
  video.addEventListener("error", onError);
  onPlayback({ state: "loading" });
  if (!document.hidden) connect();
  return stop;
}
