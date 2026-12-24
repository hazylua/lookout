import { listUnusable, type MediaTools } from "../media-tools";
import type { Health } from "./wire";

export function buildHealth(databaseAnswers: boolean, mediaTools: MediaTools): Health {
  const status = !databaseAnswers
    ? "failed"
    : listUnusable(mediaTools).length > 0
      ? "degraded"
      : "ok";
  return { status, database: databaseAnswers ? "ok" : "failed", mediaTools };
}
