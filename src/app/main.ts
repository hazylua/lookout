import { mkdirSync } from "node:fs";
import { networkInterfaces } from "node:os";
import { join } from "node:path";

import { detectMediaTools, listUnusable } from "../media-tools";
import { migrate, openDatabase } from "../shared/database";
import { listAddresses } from "./addresses";
import { readConfig } from "./config";
import { MIGRATIONS } from "./migrations";
import { startServer } from "./server";

const config = readConfig(process.env);

mkdirSync(config.dataDir, { recursive: true });
const database = openDatabase(join(config.dataDir, "lookout.db"));
migrate(database, MIGRATIONS);

const mediaTools = await detectMediaTools(config.toolPaths);
for (const tool of listUnusable(mediaTools)) {
  console.warn(`${tool.name} can't run: ${tool.state === "failed" ? tool.cause : "not found"}`);
}

const server = startServer({
  host: config.host,
  port: config.port,
  development: process.env.NODE_ENV !== "production",
  database,
  mediaTools,
});

const port = server.port ?? config.port;
console.log(`lookout\n  ${listAddresses(config.host, port, networkInterfaces()).join("\n  ")}`);

let stopping = false;
async function stop() {
  if (stopping) return;
  stopping = true;
  await server.stop(true);
  database.close();
  process.exit(0);
}

process.on("SIGINT", stop);
process.on("SIGTERM", stop);
