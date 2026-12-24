export type StreamState = "connecting" | "live" | "reconnecting" | "error";

export type StreamFailureCode =
  | "unauthorized"
  | "connectionRefused"
  | "unknownHost"
  | "unreachable"
  | "notFound"
  | "timedOut"
  | "stalled"
  | "ended"
  | "noVideo"
  | "unsupportedCodec"
  | "toolMissing"
  | "failed";

export type StreamFailure = { code: StreamFailureCode; detail?: string };

export type Transport = "tcp" | "udp";

export type Stream = {
  id: number;
  name: string;
  address: string;
  transport: Transport;
  codec: string;
  width: number;
  height: number;
  fps: number | null;
  converted: boolean;
  state: StreamState;
  failure?: StreamFailure;
  thumbnailAt?: number;
};

export type StreamInput = { name: string; address: string };

export const MAX_STREAM_NAME_LENGTH = 80;

export type VideoMessage =
  | { type: "video"; mime: string }
  | { type: "waiting"; failure?: StreamFailure };
