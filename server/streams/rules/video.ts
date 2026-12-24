import type { StreamFailure, Transport } from "../../../shared/streams";

export type VideoInfo = {
  codec: string;
  width: number;
  height: number;
  fps: number | null;
  converted: boolean;
};

export type Source = { address: string; transport: Transport };
export type Size = { width: number; height: number };

const DETECTION_SIDE = 640;
const DETECTION_FPS = 15;
const SLOWEST_DETECTION_FPS = 8;
const COPIED_FORMATS = new Set(["yuv420p", "yuvj420p"]);

type ProbedStream = {
  codec_name?: string;
  pix_fmt?: string;
  width?: number;
  height?: number;
  sample_aspect_ratio?: string;
  avg_frame_rate?: string;
  r_frame_rate?: string;
};

export function readProbe(output: string): VideoInfo | StreamFailure {
  const video = parseStreams(output)[0];
  if (video === undefined) return { code: "noVideo" };
  const { codec_name: codec, width = 0, height = 0 } = video;
  if (codec === undefined || codec === "none" || codec === "unknown") {
    return { code: "unsupportedCodec" };
  }
  if (width <= 0 || height <= 0) return { code: "timedOut" };
  return {
    codec,
    width: Math.round(width * (readRatio(video.sample_aspect_ratio, ":") ?? 1)),
    height,
    fps: readFps(video.avg_frame_rate) ?? readFps(video.r_frame_rate),
    converted: !(codec === "h264" && COPIED_FORMATS.has(video.pix_fmt ?? "")),
  };
}

function parseStreams(output: string): ProbedStream[] {
  try {
    const { streams } = JSON.parse(output) as { streams?: ProbedStream[] };
    return streams ?? [];
  } catch {
    return [];
  }
}

function readRatio(text: string | undefined, separator: string): number | null {
  const [over = Number.NaN, under = Number.NaN] = (text ?? "").split(separator).map(Number);
  const ratio = over / under;
  return Number.isFinite(ratio) && ratio > 0 ? ratio : null;
}

function readFps(text: string | undefined): number | null {
  const fps = readRatio(text, "/");
  return fps === null || fps > 240 ? null : Math.round(fps * 100) / 100;
}

export function isSameVideo(a: VideoInfo, b: VideoInfo): boolean {
  return (
    a.codec === b.codec &&
    a.width === b.width &&
    a.height === b.height &&
    a.converted === b.converted
  );
}

export function detectionSize({ width, height }: Size): Size {
  const scale = Math.min(1, DETECTION_SIDE / Math.max(width, height));
  const even = (side: number) => Math.max(2, Math.round((side * scale) / 2) * 2);
  return { width: even(width), height: even(height) };
}

export function isFastEnoughToDetect(fps: number | null, full: number | null): boolean {
  return fps !== null && fps >= Math.min(SLOWEST_DETECTION_FPS, full ?? SLOWEST_DETECTION_FPS);
}

export function detectionFps(fps: number | null): number {
  return fps === null ? DETECTION_FPS : Math.min(DETECTION_FPS, Math.max(1, Math.round(fps)));
}

/** In ffmpeg 4, `-timeout` waits for a caller: https://github.com/FFmpeg/FFmpeg/blob/n4.4/doc/protocols.texi#L1167 */
export function timeoutOption(ffmpegVersion: string | undefined): "-timeout" | "-stimeout" {
  const major = /^n?(\d+)\./.exec(ffmpegVersion ?? "")?.[1];
  return major !== undefined && Number(major) < 5 ? "-stimeout" : "-timeout";
}
