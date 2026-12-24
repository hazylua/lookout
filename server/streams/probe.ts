import type { StreamFailure } from "../../shared/streams";
import { probeCommand, type Tool } from "./rules/commands";
import { classifyFailure, isWorthTryingOverUdp } from "./rules/failures";
import { readProbe, type Source, type VideoInfo } from "./rules/video";

const TIMEOUT_MS = 8000;

export type ProbeResult =
  | { ok: true; source: Source; video: VideoInfo }
  | { ok: false; failure: StreamFailure };

export async function probe(ffprobe: Tool, address: string): Promise<ProbeResult> {
  const first = await probeOver(ffprobe, { address, transport: "tcp" });
  if (first.ok || !isWorthTryingOverUdp(first.failure)) return first;
  const second = await probeOver(ffprobe, { address, transport: "udp" });
  return second.ok ? second : first;
}

export async function probeOver(ffprobe: Tool, source: Source): Promise<ProbeResult> {
  let child;
  try {
    child = Bun.spawn(probeCommand(ffprobe, source), {
      stdin: "ignore",
      stdout: "pipe",
      stderr: "pipe",
      windowsHide: true,
    });
  } catch {
    return { ok: false, failure: { code: "toolMissing" } };
  }
  let timedOut = false;
  const timer = setTimeout(() => {
    timedOut = true;
    child.kill("SIGKILL");
  }, TIMEOUT_MS);
  const [output, messages, exitCode] = await Promise.all([
    new Response(child.stdout).text(),
    new Response(child.stderr).text(),
    child.exited,
  ]);
  clearTimeout(timer);
  if (timedOut) return { ok: false, failure: { code: "timedOut" } };
  if (exitCode !== 0) return { ok: false, failure: classifyFailure(messages) };
  const video = readProbe(output);
  return "code" in video ? { ok: false, failure: video } : { ok: true, source, video };
}
