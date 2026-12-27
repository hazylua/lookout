import { runBriefly } from "../shared/processes";
import { encodeJpegCommand } from "./rules";

const TIMEOUT_MS = 10_000;

export async function encodeJpeg(
  ffmpegPath: string,
  frame: Uint8Array,
  size: { width: number; height: number },
): Promise<Uint8Array | undefined> {
  const command = encodeJpegCommand(ffmpegPath, size);
  const result = await runBriefly(command, { withinMs: TIMEOUT_MS, input: frame });
  return result?.exitCode === 0 && result.output.length > 0 ? result.output : undefined;
}
