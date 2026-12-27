import type { Database } from "bun:sqlite";

import type { MediaTools } from "../../shared/media-tools";
import { answersQueries } from "../shared/database";
import page from "../../web/app/index.html";
import { buildHealth } from "./health";

type ServerParts = {
  host: string;
  port: number;
  development: boolean;
  database: Database;
  mediaTools: MediaTools;
};

export function startServer({ host, port, development, database, mediaTools }: ServerParts) {
  return Bun.serve({
    hostname: host,
    port,
    development,
    routes: {
      "/": page,
      "/styles": page,
      "/health": {
        GET: () => {
          const health = buildHealth(answersQueries(database), mediaTools);
          return Response.json(health, {
            status: health.status === "failed" ? 503 : 200,
            headers: { "Cache-Control": "no-store" },
          });
        },
      },
    },
    fetch: () => new Response(null, { status: 404 }),
  });
}
