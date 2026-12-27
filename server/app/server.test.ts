import { afterEach, expect, test } from "bun:test";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

import type { MediaTools } from "../../shared/media-tools";
import { setPassword } from "../auth";
import { migrate, openDatabase } from "../shared/database";
import { MIGRATIONS } from "./migrations";
import { startServer } from "./server";

const FOUND: MediaTools = {
  ffmpeg: { state: "found", version: "7.1" },
  ffprobe: { state: "found", version: "7.1" },
};
const PASSWORD = "correct horse battery";

const cleanups: (() => Promise<void>)[] = [];
afterEach(async () => {
  await Promise.all(cleanups.splice(0).map((cleanUp) => cleanUp()));
});

async function start({
  mediaTools = FOUND,
  password = "",
  host = "127.0.0.1",
  desktopKey = "",
} = {}) {
  const dataDir = mkdtempSync(join(tmpdir(), "lookout-"));
  const database = openDatabase(":memory:");
  migrate(database, MIGRATIONS);
  if (password !== "") await setPassword(database, password);
  const server = startServer({
    host,
    port: 0,
    development: false,
    database,
    dataDir,
    mediaTools,
    toolPaths: { ffmpeg: "no-such-ffmpeg", ffprobe: "no-such-ffprobe" },
    desktopKey: desktopKey || undefined,
  });
  cleanups.push(async () => {
    await server.stop();
    rmSync(dataDir, { recursive: true, force: true });
  });
  const address = `http://127.0.0.1:${server.port}`;
  const send = (path: string, init?: RequestInit) => fetch(address + path, init);
  const signIn = (text: string) =>
    send("/api/session", { method: "POST", body: JSON.stringify({ password: text }) });
  return { database, address, send, signIn };
}

function failure(code: string) {
  return [422, { error: { code } }];
}

function readCookie(response: Response): string {
  return response.headers.get("set-cookie")?.split(";")[0] ?? "";
}

async function openSocket(address: string, cookie: string): Promise<{ code: Promise<number> }> {
  const headers = { cookie };
  const socket = new WebSocket(`${address.replace("http", "ws")}/ws`, { headers } as never);
  const code = new Promise<number>((resolve) => {
    socket.addEventListener("close", (event) => resolve(event.code));
  });
  await new Promise((resolve) => socket.addEventListener("open", resolve));
  return { code };
}

async function doesAnswer(address: string): Promise<boolean> {
  return fetch(`${address}/health`).then(
    () => true,
    () => false,
  );
}

test("is healthy with a database and both tools", async () => {
  const response = await (await start()).send("/health");
  expect(response.status).toBe(200);
  expect(await response.json()).toEqual({ status: "ok", database: "ok", mediaTools: FOUND });
});

test("is degraded, and still serves, without ffmpeg", async () => {
  const mediaTools: MediaTools = { ...FOUND, ffmpeg: { state: "missing" } };
  const response = await (await start({ mediaTools })).send("/health");
  expect(response.status).toBe(200);
  expect(await response.json()).toMatchObject({
    status: "degraded",
    mediaTools: { ffmpeg: { state: "missing" } },
  });
});

test("answers 503 when the database doesn't", async () => {
  const { database, send } = await start();
  database.close();
  const response = await send("/health");
  expect(response.status).toBe(503);
  expect(await response.json()).toMatchObject({ status: "failed", database: "failed" });
});

test("serves the app on its pages and 404 elsewhere", async () => {
  const { send } = await start();
  for (const path of ["/", "/streams/1", "/alerts", "/settings", "/styles"]) {
    // oxlint-disable-next-line no-await-in-loop -- one page at a time
    const response = await send(path);
    expect(response.status).toBe(200);
    expect(response.headers.get("content-type")).toStartWith("text/html");
  }
  expect((await send("/nowhere")).status).toBe(404);
});

test("asks for the password everywhere but the page, the sign-in and health", async () => {
  const { send, address } = await start({ password: PASSWORD });
  const closed: [string, string][] = [
    ["GET", "/api/streams"],
    ["POST", "/api/streams"],
    ["PATCH", "/api/streams/1"],
    ["DELETE", "/api/streams/1"],
    ["POST", "/api/streams/1/retry"],
    ["GET", "/api/streams/1/thumbnail"],
    ["GET", "/api/streams/1/mjpeg"],
    ["GET", "/api/zones"],
    ["GET", "/api/sounds"],
    ["POST", "/api/sounds"],
    ["GET", "/api/sounds/1/file"],
    ["GET", "/api/events"],
    ["PATCH", "/api/events/storage"],
    ["GET", "/api/events/1/snapshot"],
    ["GET", "/ws"],
    ["GET", "/ws/video/1"],
    ["DELETE", "/api/session"],
  ];
  const answers = await Promise.all(closed.map(([method, path]) => send(path, { method })));
  expect(answers.map((answer) => answer.status)).toEqual(closed.map(() => 401));
  expect(await (await send("/api/session")).json()).toEqual({
    state: "signedOut",
    isDesktop: false,
  });
  expect((await fetch(`${address}/health`)).status).toBe(200);
});

test("signs in with the password and out again", async () => {
  const { send, signIn } = await start({ password: PASSWORD });
  expect((await signIn("wrong")).status).toBe(401);

  const signedIn = await signIn(PASSWORD);
  expect(signedIn.status).toBe(204);
  expect(signedIn.headers.get("set-cookie")).toMatch(/HttpOnly/i);
  expect(signedIn.headers.get("set-cookie")).toMatch(/SameSite=Strict/i);
  const headers = { cookie: readCookie(signedIn) };
  expect((await send("/api/streams", { headers })).status).toBe(200);
  expect(await (await send("/api/session", { headers })).json()).toEqual({
    state: "signedIn",
    isDesktop: false,
  });

  expect((await send("/api/session", { method: "DELETE", headers })).status).toBe(204);
  expect((await send("/api/streams", { headers })).status).toBe(401);
});

test("a new password ends every session", async () => {
  const { database, send, signIn } = await start({ password: PASSWORD });
  const headers = { cookie: readCookie(await signIn(PASSWORD)) };
  await setPassword(database, "another long password");
  expect((await send("/api/streams", { headers })).status).toBe(401);
});

test("sets the first password, and asks for it from then on", async () => {
  const { send } = await start();
  const set = (next: string) =>
    send("/api/password", { method: "POST", body: JSON.stringify({ next }) });
  const short = await set("too short");
  expect([short.status, await short.json()]).toEqual(failure("passwordLength"));
  expect(await (await send("/api/session")).json()).toEqual({
    state: "noPassword",
    isDesktop: false,
  });

  const saved = await set(PASSWORD);
  expect(saved.status).toBe(204);
  const headers = { cookie: readCookie(saved) };
  expect(await (await send("/api/session", { headers })).json()).toEqual({
    state: "signedIn",
    isDesktop: false,
  });
  expect(await (await send("/api/session")).json()).toEqual({
    state: "signedOut",
    isDesktop: false,
  });
});

test("answers on the network once there's a password", async () => {
  const { send, address } = await start({ host: "0.0.0.0" });
  const other = address.replace("127.0.0.1", "127.0.0.2");
  expect(await doesAnswer(other)).toBe(false);
  await send("/api/password", { method: "POST", body: JSON.stringify({ next: PASSWORD }) });
  expect(await doesAnswer(other)).toBe(true);
  await Bun.sleep(1200);
  expect(await doesAnswer(address)).toBe(true);
});

test("changes the password for whoever knows it, and signs the others out", async () => {
  const { send, signIn, address } = await start({ password: PASSWORD });
  const [here, elsewhere] = [
    readCookie(await signIn(PASSWORD)),
    readCookie(await signIn(PASSWORD)),
  ];
  const closed = await openSocket(address, elsewhere);
  const change = (password: string) =>
    send("/api/password", {
      method: "POST",
      headers: { cookie: here },
      body: JSON.stringify({ password, next: "another long password" }),
    });
  expect((await change("wrong")).status).toBe(401);
  const changed = await change(PASSWORD);
  expect(changed.status).toBe(204);
  expect(await closed.code).toBe(4001);
  const read = async (cookie: string) =>
    (await send("/api/streams", { headers: { cookie } })).status;
  expect(await read(readCookie(changed))).toBe(200);
  expect(await read(elsewhere)).toBe(401);
  expect((await signIn("another long password")).status).toBe(204);
});

test("lets the desktop app in without the password, and change it", async () => {
  const { send } = await start({ password: PASSWORD, desktopKey: "desktop-key" });
  const open = (key: string) => send(`/desktop/${key}`, { redirect: "manual" });
  expect((await open("another-key")).status).toBe(404);
  const opened = await open("desktop-key");
  expect([opened.status, opened.headers.get("location")]).toEqual([303, "/"]);

  const headers = { cookie: readCookie(opened) };
  const session = await send("/api/session", { headers });
  expect(await session.json()).toEqual({ state: "signedIn", isDesktop: true });
  const change = (init: RequestInit) =>
    send("/api/password", {
      method: "POST",
      body: JSON.stringify({ next: "another long password" }),
      ...init,
    });
  expect((await change({})).status).toBe(401);
  expect((await change({ headers })).status).toBe(204);
});

test("has no way in for the desktop app when it didn't start the server", async () => {
  const { send } = await start({ password: PASSWORD });
  expect((await send("/desktop/undefined", { redirect: "manual" })).status).toBe(404);
  const headers = { cookie: "lookout_desktop=undefined" };
  expect((await send("/api/streams", { headers })).status).toBe(401);
});

test("counts wrong passwords sent at the same time", async () => {
  const { signIn } = await start({ password: PASSWORD });
  const answers = await Promise.all(Array.from({ length: 12 }, () => signIn("wrong")));
  const statuses = answers.map((answer) => answer.status).toSorted();
  expect(statuses).toEqual([...Array(5).fill(401), ...Array(7).fill(429)]);
  expect((await signIn(PASSWORD)).status).toBe(429);
});

test("without a password, refuses requests for another name and from other sites", async () => {
  const { send, address } = await start();
  expect((await send("/api/streams")).status).toBe(200);
  const renamed = await send("/api/streams", { headers: { host: "evil.example" } });
  expect(renamed.status).toBe(403);
  const foreign = await send("/api/streams", {
    method: "POST",
    headers: { origin: "https://evil.example" },
  });
  expect(foreign.status).toBe(403);
  expect((await send("/api/streams", { headers: { origin: address } })).status).toBe(200);
});

test("a signed-out browser loses its open connection", async () => {
  const { address, send, signIn } = await start({ password: PASSWORD });
  const cookie = readCookie(await signIn(PASSWORD));
  const closed = await openSocket(address, cookie);
  await send("/api/session", { method: "DELETE", headers: { cookie } });
  expect(await closed.code).toBe(4001);
});

test("says why a stream can't be added", async () => {
  const { send } = await start();
  const add = async (body: unknown) => {
    const response = await send("/api/streams", { method: "POST", body: JSON.stringify(body) });
    return [response.status, await response.json()];
  };
  expect(await add({ name: " ", address: "rtsp://cam/x" })).toEqual(failure("nameLength"));
  expect(await add({ name: "Door", address: "http://cam/x" })).toEqual(failure("address"));
  expect(await add({ name: "Door", address: "rtsp://cam/x" })).toEqual(failure("toolMissing"));
  expect(await add("not an object")).toEqual(failure("nameLength"));
  expect(await (await send("/api/streams")).json()).toEqual([]);
});
