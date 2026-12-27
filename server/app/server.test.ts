import { afterEach, expect, test } from "bun:test";

import type { MediaTools } from "../../shared/media-tools";
import { migrate, openDatabase } from "../shared/database";
import { MIGRATIONS } from "./migrations";
import { startServer } from "./server";

const FOUND: MediaTools = {
  ffmpeg: { state: "found", version: "7.1" },
  ffprobe: { state: "found", version: "7.1" },
};

const started: ReturnType<typeof startServer>[] = [];

function start(mediaTools: MediaTools) {
  const database = openDatabase(":memory:");
  migrate(database, MIGRATIONS);
  const server = startServer({
    host: "127.0.0.1",
    port: 0,
    development: false,
    database,
    mediaTools,
  });
  started.push(server);
  return { database, get: (path: string) => fetch(new URL(path, server.url)) };
}

afterEach(async () => {
  await Promise.all(started.splice(0).map((server) => server.stop(true)));
});

test("is healthy with a database and both tools", async () => {
  const response = await start(FOUND).get("/health");
  expect(response.status).toBe(200);
  expect(await response.json()).toEqual({ status: "ok", database: "ok", mediaTools: FOUND });
});

test("is degraded, and still serves, without ffmpeg", async () => {
  const response = await start({ ...FOUND, ffmpeg: { state: "missing" } }).get("/health");
  expect(response.status).toBe(200);
  expect(await response.json()).toMatchObject({
    status: "degraded",
    mediaTools: { ffmpeg: { state: "missing" } },
  });
});

test("answers 503 when the database doesn't", async () => {
  const { database, get } = start(FOUND);
  database.close();
  const response = await get("/health");
  expect(response.status).toBe(503);
  expect(await response.json()).toMatchObject({ status: "failed", database: "failed" });
});

test("serves the app on its pages and 404 elsewhere", async () => {
  const { get } = start(FOUND);
  for (const path of ["/", "/styles"]) {
    const response = await get(path);
    expect(response.status).toBe(200);
    expect(response.headers.get("content-type")).toStartWith("text/html");
  }
  expect((await get("/nowhere")).status).toBe(404);
});
