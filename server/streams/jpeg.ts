import { runBriefly } from "../shared/processes";
import { encodeJpegCommand, type Tool } from "./rules/commands";
import type { Size } from "./rules/video";

const TIMEOUT_MS = 10_000;

export async function encodeJpeg(
  ffmpeg: Tool,
  frame: Uint8Array,
  size: Size,
): Promise<Uint8Array | undefined> {
  const command = encodeJpegCommand(ffmpeg, size);
  const result = await runBriefly(command, { withinMs: TIMEOUT_MS, input: frame });
  return result?.exitCode === 0 && result.output.length > 0 ? result.output : undefined;
}
