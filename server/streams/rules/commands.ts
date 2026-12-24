import { detectionFps, detectionSize, type Size, type Source, timeoutOption } from "./video";

export type Tool = { path: string; version?: string | undefined };

const LONGEST_CONVERTED_SIDE = 1920;
const LONGEST_MJPEG_SIDE = 1280;
export const MJPEG_BOUNDARY = "lookout";

/**
 * Joining an H.265 stream between keyframes gives gray pictures until the next one. A camera that
 * never marks a keyframe gets through after 250 pictures.
 */
const FROM_KEYFRAME = "select='if(key+gt(n,250),st(0,1),ld(0))'";
const QUIET = words("-nostdin -hide_banner -nostats -loglevel error");

export function probeCommand(ffprobe: Tool, { address, transport }: Source): string[] {
  const fields = "codec_name,pix_fmt,width,height,sample_aspect_ratio,avg_frame_rate,r_frame_rate";
  return [
    ffprobe.path,
    ...words(`-v error -rtsp_transport ${transport} -select_streams v:0 -of json`),
    ...words(`-show_entries stream=${fields}`),
    address,
  ];
}

export function detectorCommand(
  ffmpeg: Tool,
  source: Source,
  picture: Size & { fps: number | null },
): string[] {
  const { width, height } = detectionSize(picture);
  const scale = `scale=${width}:${height}:flags=fast_bilinear`;
  return [
    ffmpeg.path,
    ...QUIET,
    // Some cameras' clocks jump. Arrival time keeps the fps filter from filling the gap with copies.
    ...words("-threads 2 -use_wallclock_as_timestamps 1"),
    ...input(ffmpeg, source),
    ...words(`-vf ${FROM_KEYFRAME},fps=${detectionFps(picture.fps)},${scale},format=yuv420p`),
    ...words("-f rawvideo pipe:1"),
  ];
}

export function viewerCommand(ffmpeg: Tool, source: Source, converted: boolean): string[] {
  const convert = `libx264 -preset ultrafast -tune zerolatency -pix_fmt yuv420p -g 50 -vf ${FROM_KEYFRAME},${fitInside(LONGEST_CONVERTED_SIDE)}`;
  return [
    ffmpeg.path,
    ...QUIET,
    ...words("-fflags nobuffer -analyzeduration 1000000"),
    ...input(ffmpeg, source),
    ...words(`-c:v ${converted ? convert : "copy"}`),
    ...words("-f mp4 -movflags empty_moov+default_base_moof+frag_keyframe"),
    ...words("-frag_duration 200000 -flush_packets 1 pipe:1"),
  ];
}

export function mjpegCommand(ffmpeg: Tool, source: Source): string[] {
  return [
    ffmpeg.path,
    ...QUIET,
    ...input(ffmpeg, source),
    ...words(
      `-vf ${FROM_KEYFRAME},fps=10,${fitInside(LONGEST_MJPEG_SIDE)} -pix_fmt yuvj420p -c:v mjpeg -q:v 6`,
    ),
    ...words(`-f mpjpeg -boundary_tag ${MJPEG_BOUNDARY} -flush_packets 1 pipe:1`),
  ];
}

export function encodeJpegCommand(ffmpeg: Tool, { width, height }: Size): string[] {
  return [
    ffmpeg.path,
    ...words("-hide_banner -nostats -loglevel error"),
    ...words(`-f rawvideo -pix_fmt yuv420p -s ${width}x${height} -i pipe:0`),
    ...words("-frames:v 1 -pix_fmt yuvj420p -c:v mjpeg -q:v 4 -f image2pipe pipe:1"),
  ];
}

function input(ffmpeg: Tool, { address, transport }: Source): string[] {
  // The supervisor gives up sooner. This one ends an ffmpeg whose lookout has crashed.
  const timeout = `${timeoutOption(ffmpeg.version)} 30000000`;
  return [
    ...words(`-rtsp_transport ${transport} ${timeout} -i`),
    address,
    ...words("-map 0:v:0 -an"),
  ];
}

function fitInside(side: number): string {
  const scale = `min(1,${side}/max(iw,ih))`;
  return `scale='trunc(iw*${scale}/2)*2':'trunc(ih*${scale}/2)*2'`;
}

function words(text: string): string[] {
  return text.split(" ");
}
