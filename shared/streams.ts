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
  muted: boolean;
  state: StreamState;
  failure?: StreamFailure;
  thumbnailAt?: number;
};

export type StreamInput = { name: string; address: string; channel?: number };
export type StreamChanges = { name?: string; address?: string; muted?: boolean };

export type RecorderCamera = {
  channel: number;
  name: string;
  codec: string;
  width: number;
  height: number;
  fps: number | null;
  hasPicture: boolean;
  isAdded: boolean;
};

export const MAX_STREAM_NAME_LENGTH = 80;

export type VideoMessage =
  | { type: "video"; mime: string }
  | { type: "waiting"; failure?: StreamFailure };
