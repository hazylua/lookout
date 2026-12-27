import type { Health } from "../../shared/health";
import { listUnusable, type MediaTools } from "../../shared/media-tools";

export function buildHealth(databaseAnswers: boolean, mediaTools: MediaTools): Health {
  const status = !databaseAnswers
    ? "failed"
    : listUnusable(mediaTools).length > 0
      ? "degraded"
      : "ok";
  return { status, database: databaseAnswers ? "ok" : "failed", mediaTools };
}
