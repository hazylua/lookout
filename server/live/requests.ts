import type { LiveRequest } from "../../shared/live";

const MOST_STREAMS = 256;

export function readRequest(message: string | Buffer): LiveRequest | undefined {
  if (typeof message !== "string") return undefined;
  let value: unknown;
  try {
    value = JSON.parse(message);
  } catch {
    return undefined;
  }
  if (typeof value !== "object" || value === null || !("type" in value)) return undefined;
  if (value.type === "debug" && "on" in value) return { type: "debug", on: value.on === true };
  if (value.type !== "subscribe" || !("streams" in value) || !Array.isArray(value.streams)) {
    return undefined;
  }
  const streams = value.streams.filter((id): id is number => Number.isSafeInteger(id));
  return { type: "subscribe", streams: streams.slice(0, MOST_STREAMS) };
}
