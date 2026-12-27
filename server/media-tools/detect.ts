import type { MediaTool, MediaToolName, MediaTools } from "../../shared/media-tools";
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
    const child = Bun.spawn([program, "-version"], {
      stdin: "ignore",
      stdout: "pipe",
      stderr: "ignore",
      timeout: TIMEOUT_MS,
      windowsHide: true,
    });
    const [output, exitCode] = await Promise.all([new Response(child.stdout).text(), child.exited]);
    if (child.signalCode !== null) return { state: "failed", cause: String(child.signalCode) };
    if (exitCode !== 0) return { state: "exited", code: exitCode };
    const version = readVersion(name, output);
    return version === undefined
      ? { state: "unrecognized", path: program }
      : { state: "found", version };
  } catch (error) {
    return { state: "failed", cause: error instanceof Error ? error.message : String(error) };
  }
}
