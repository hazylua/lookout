import type { MediaTools } from "../media-tools/ui";

export type Health = {
  status: "ok" | "degraded" | "failed";
  database: "ok" | "failed";
  mediaTools: MediaTools;
};
