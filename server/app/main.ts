import { mkdirSync } from "node:fs";
import { networkInterfaces } from "node:os";
import { join } from "node:path";

import { listUnusable } from "../../shared/media-tools";
import { hasPassword } from "../auth";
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

const protectedByPassword = hasPassword(database);
const server = startServer({
  host: config.host,
  port: config.port,
  development: process.env.NODE_ENV !== "production",
  database,
  dataDir: config.dataDir,
  mediaTools,
  toolPaths: { ffmpeg: "ffmpeg", ffprobe: "ffprobe", ...config.toolPaths },
  hasPassword: protectedByPassword,
});

const host = protectedByPassword ? config.host : "127.0.0.1";
console.log(`lookout\n  ${listAddresses(host, server.port, networkInterfaces()).join("\n  ")}`);
if (!protectedByPassword) {
  console.log("Only this computer can open it until you set a password: bun run password");
}
log.info("server.started", { host, port: server.port });

let stopping = false;
async function stop() {
  if (stopping) return;
  stopping = true;
  log.info("server.stopping");
  await server.stop();
  database.close();
  process.exit(0);
}

process.on("SIGINT", stop);
process.on("SIGTERM", stop);
