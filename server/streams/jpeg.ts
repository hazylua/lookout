import { encodeJpegCommand, type Tool } from "./rules/commands";
import type { Size } from "./rules/video";

export async function encodeJpeg(
  ffmpeg: Tool,
  frame: Uint8Array,
  size: Size,
): Promise<Uint8Array | undefined> {
  const child = Bun.spawn(encodeJpegCommand(ffmpeg, size), {
    stdin: frame,
    stdout: "pipe",
    stderr: "ignore",
    timeout: 10_000,
    windowsHide: true,
  });
  const [picture, exitCode] = await Promise.all([new Response(child.stdout).bytes(), child.exited]);
  return exitCode === 0 && picture.length > 0 ? picture : undefined;
}
