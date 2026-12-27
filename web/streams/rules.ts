export type TimeRange = { start: number; end: number };

export type PlaybackPlan = {
  rate: number;
  seekTo?: number;
  removeBefore?: number;
};

const JUMP_WHEN_SECONDS_BEHIND = 1.5;
const HURRY_WHEN_SECONDS_BEHIND = 0.8;
const HURRIED_RATE = 1.1;
const SECONDS_FROM_EDGE = 0.3;
const KEPT_SECONDS = 10;
const TRIM_AFTER_SECONDS = 15;

export function planPlayback(buffered: readonly TimeRange[], currentTime: number): PlaybackPlan {
  const first = buffered.at(0);
  const last = buffered.at(-1);
  if (first === undefined || last === undefined) return { rate: 1 };
  const behind = last.end - currentTime;
  const isAway = behind > JUMP_WHEN_SECONDS_BEHIND || behind < 0 || currentTime < last.start;
  return {
    rate: !isAway && behind > HURRY_WHEN_SECONDS_BEHIND ? HURRIED_RATE : 1,
    ...(isAway ? { seekTo: Math.max(last.start, last.end - SECONDS_FROM_EDGE) } : {}),
    ...(last.end - first.start > TRIM_AFTER_SECONDS
      ? { removeBefore: last.end - KEPT_SECONDS }
      : {}),
  };
}

const CODEC_NAMES: Readonly<Record<string, string>> = {
  h264: "H.264",
  hevc: "H.265",
  mpeg4: "MPEG-4",
  mjpeg: "MJPEG",
};

export function nameCodec(codec: string): string {
  return CODEC_NAMES[codec] ?? codec.toUpperCase();
}

export function readStreamId(path: string): number | undefined {
  const id = /^\/streams\/([1-9]\d*)$/.exec(path)?.[1];
  return id === undefined ? undefined : Number(id);
}

const FORM_ERRORS: ReadonlySet<string> = new Set([
  "offline",
  "http",
  "signedOut",
  "refused",
  "missing",
  "toolMissing",
]);

export function placeError({ code }: { code: string }): "name" | "address" | "form" {
  if (code === "nameLength") return "name";
  return FORM_ERRORS.has(code) ? "form" : "address";
}
