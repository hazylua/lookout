import type { MediaTool, MediaToolName, MediaTools } from "../../shared/media-tools";
import { runBriefly } from "../shared/processes";
import { readVersion } from "./rules";

export type MediaToolPaths = Partial<Record<MediaToolName, string>>;

const TIMEOUT_MS = 10_000;

export async function detectMediaTools(paths: MediaToolPaths): Promise<MediaTools> {
  const [ffmpeg, ffprobe] = await Promise.all([
    detect("ffmpeg", paths.ffmpeg),
    detect("ffprobe", paths.ffprobe),
  ]);
  return { ffmpeg, ffprobe };
}

async function detect(name: MediaToolName, configuredPath?: string): Promise<MediaTool> {
  const program = Bun.which(configuredPath ?? name);
  if (program === null) {
    return configuredPath === undefined
      ? { state: "missing" }
      : { state: "missing", configuredPath };
  }
  try {
    const result = await runBriefly([program, "-version"], { withinMs: TIMEOUT_MS });
    if (result === undefined) return { state: "failed", cause: "ETIMEDOUT" };
    if (result.exitCode !== 0) return { state: "exited", code: result.exitCode };
    const version = readVersion(name, new TextDecoder().decode(result.output));
    return version === undefined
      ? { state: "unrecognized", path: program }
      : { state: "found", version };
  } catch (error) {
    return { state: "failed", cause: error instanceof Error ? error.message : String(error) };
  }
}
