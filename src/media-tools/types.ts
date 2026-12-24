export const MEDIA_TOOL_NAMES = ["ffmpeg", "ffprobe"] as const;
export type MediaToolName = (typeof MEDIA_TOOL_NAMES)[number];

export type MediaTool =
  | { state: "found"; version: string }
  | { state: "missing"; configuredPath?: string }
  | { state: "exited"; code: number }
  | { state: "unrecognized"; path: string }
  | { state: "failed"; cause: string };

export type MediaTools = Record<MediaToolName, MediaTool>;
