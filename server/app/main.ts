import { mkdirSync } from "node:fs";
import { networkInterfaces } from "node:os";
import { join } from "node:path";

import { listUnusable } from "../../shared/media-tools";
import { hasPassword } from "../auth";
import { detectMediaTools } from "../media-tools";
import { migrate, openDatabase } from "../shared/database";
import { log } from "../shared/log";
import { listAddresses, THIS_COMPUTER } from "./addresses";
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

if (await isPortAnswered()) endPortTaken();
const server = start();
const { host, port } = server;
console.log(`lookout\n  ${listAddresses(host, port, networkInterfaces()).join("\n  ")}`);
if (!hasPassword(database)) {
  console.log("Only this computer can open it until you set a password in Settings.");
}
log.info("server.started", { host, port });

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
if (config.desktopKey !== undefined) process.stdin.on("end", stop).resume();

function start() {
  try {
    return startServer({
      host: config.host,
      port: config.port,
      development: process.env.NODE_ENV !== "production",
      database,
      dataDir: config.dataDir,
      mediaTools,
      toolPaths: { ffmpeg: "ffmpeg", ffprobe: "ffprobe", ...config.toolPaths },
      desktopKey: config.desktopKey,
    });
  } catch (error) {
    if (!isPortTaken(error)) throw error;
    return endPortTaken();
  }
}

function endPortTaken(): never {
  log.error("server.portTaken", { port: config.port });
  process.exit(1);
}

async function isPortAnswered(): Promise<boolean> {
  try {
    const socket = await Bun.connect({
      hostname: THIS_COMPUTER,
      port: config.port,
      socket: { data() {} },
    });
    socket.end();
    return true;
  } catch {
    return false;
  }
}

function isPortTaken(error: unknown): boolean {
  return error instanceof Error && "code" in error && error.code === "EADDRINUSE";
}
