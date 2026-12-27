import type { MediaToolName } from "../../shared/media-tools";

export function readVersion(name: MediaToolName, output: string): string | undefined {
  const [first, word, version] = output.trimStart().split(/\s+/, 3);
  return first === name && word === "version" && version ? version : undefined;
}

export function encodeJpegCommand(
  ffmpegPath: string,
  { width, height }: { width: number; height: number },
): string[] {
  return [
    ffmpegPath,
    ..."-hide_banner -nostats -loglevel error".split(" "),
    ...`-f rawvideo -pix_fmt yuv420p -s ${width}x${height} -i pipe:0`.split(" "),
    ..."-frames:v 1 -pix_fmt yuvj420p -c:v mjpeg -q:v 4 -f image2pipe pipe:1".split(" "),
  ];
}
