import type { StreamFailure, StreamFailureCode } from "../../../shared/streams";

const SIGNS: readonly [RegExp, StreamFailureCode][] = [
  [/401 unauthorized|403 forbidden|authorization failed/i, "unauthorized"],
  [/404 not found/i, "notFound"],
  [/connection refused/i, "connectionRefused"],
  [/failed to resolve|name or service not known/i, "unknownHost"],
  [/timed out|error number -138/i, "timedOut"],
  [
    /no route to host|network is unreachable|host is (down|unreachable)|connection to \S+ failed/i,
    "unreachable",
  ],
  [/matches no streams|does not contain any stream/i, "noVideo"],
  [/decoder .*not found|unknown codec|could not find codec parameters/i, "unsupportedCodec"],
];

const PERMANENT: ReadonlySet<StreamFailureCode> = new Set([
  "unauthorized",
  "noVideo",
  "unsupportedCodec",
  "toolMissing",
]);

const SAME_OVER_UDP: ReadonlySet<StreamFailureCode> = new Set([
  "unauthorized",
  "notFound",
  "connectionRefused",
  "unknownHost",
  "unreachable",
  "toolMissing",
]);

export function classifyFailure(messages: string): StreamFailure {
  const code = SIGNS.find(([sign]) => sign.test(messages))?.[1];
  if (code !== undefined) return { code };
  const detail = messages
    .trim()
    .split(/[\r\n]+/)
    .at(-1)
    ?.replace(/^\[[^\]]+\]\s*/, "")
    .slice(0, 200);
  return detail ? { code: "failed", detail } : { code: "ended" };
}

export function isPermanent({ code }: StreamFailure): boolean {
  return PERMANENT.has(code);
}

export function isWorthTryingOverUdp({ code }: StreamFailure): boolean {
  return !SAME_OVER_UDP.has(code);
}
