import { mkdirSync } from "node:fs";
import { networkInterfaces } from "node:os";
import { join } from "node:path";

import { listUnusable } from "../../shared/media-tools";
import { detectMediaTools } from "../media-tools";
import { migrate, openDatabase } from "../shared/database";
import { log } from "../shared/log";
import { listAddresses } from "./addresses";
import { readConfig } from "./config";
import { MIGRATIONS } from "./migrations";
import { startServer } from "./server";

const config = readConfig(process.env);

mkdirSync(config.dataDir, { recursive: true });
const database = openDatabase(join(config.dataDir, "lookout.sqlite"));
const applied = migrate(database, MIGRATIONS);
if (applied.length > 0) log.info("database.migrated", { migrations: applied });

const mediaTools = await detectMediaTools(config.toolPaths);
for (const tool of listUnusable(mediaTools)) log.warn("mediaTool.unusable", tool);

const server = startServer({
  host: config.host,
  port: config.port,
  development: process.env.NODE_ENV !== "production",
  database,
  mediaTools,
});

const port = server.port ?? config.port;
console.log(`lookout\n  ${listAddresses(config.host, port, networkInterfaces()).join("\n  ")}`);
log.info("server.started", { host: config.host, port });

let stopping = false;
async function stop() {
  if (stopping) return;
  stopping = true;
  log.info("server.stopping");
  await server.stop(true);
  database.close();
  process.exit(0);
}

process.on("SIGINT", stop);
process.on("SIGTERM", stop);
