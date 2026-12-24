import type { StreamFailure } from "../../shared/streams";
import { runBriefly } from "../shared/processes";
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
  let result;
  try {
    result = await runBriefly(probeCommand(ffprobe, source), { withinMs: TIMEOUT_MS });
  } catch {
    return { ok: false, failure: { code: "toolMissing" } };
  }
  if (result === undefined) return { ok: false, failure: { code: "timedOut" } };
  if (result.exitCode !== 0) return { ok: false, failure: classifyFailure(result.messages) };
  const video = readProbe(new TextDecoder().decode(result.output));
  return "code" in video ? { ok: false, failure: video } : { ok: true, source, video };
}
