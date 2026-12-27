import { afterEach, expect, test } from "bun:test";

import type { ProbeResult } from "./probe";
import { searchRecorder } from "./recorder";
import { answerDigestChallenge } from "./rules/digest";

const ADDRESS = "rtsp://admin:a%2Fb@127.0.0.1:554/cam/realmonitor?channel=2&subtype=0";
const VIDEO = { codec: "h264", width: 1280, height: 720, fps: 15, converted: false };
const NOTHING_LISTENS = 1;

const servers: Bun.Server<undefined>[] = [];
afterEach(() => {
  for (const server of servers.splice(0)) void server.stop(true);
});

function serve(answer: (request: Request) => Response): number {
  const server = Bun.serve({ hostname: "127.0.0.1", port: 0, fetch: answer });
  servers.push(server);
  return server.port ?? 0;
}

function found(address: string): ProbeResult & { ok: true } {
  return { ok: true, source: { address, transport: "tcp" }, video: VIDEO };
}

function answerOn(...channels: number[]) {
  const asked: number[] = [];
  const probe = async ({ address }: { address: string }): Promise<ProbeResult> => {
    const channel = Number(/channel=(\d+)/.exec(address)?.[1]);
    asked.push(channel);
    return channels.includes(channel)
      ? found(address)
      : { ok: false, failure: { code: "notFound" } };
  };
  return { asked, probe };
}

function startRecorder() {
  const nonce = "abc";
  return serve((request) => {
    const { pathname, search } = new URL(request.url);
    const authorization = request.headers.get("authorization") ?? "";
    const challenge = `Digest realm="Login to 1", qop="auth", nonce="${nonce}", opaque="x"`;
    const expected = answerDigestChallenge(challenge, {
      method: "GET",
      path: pathname + search,
      user: "admin",
      password: "a/b",
      clientNonce: /cnonce="([^"]*)"/.exec(authorization)?.[1] ?? "",
    });
    if (authorization !== expected) {
      return new Response("", { status: 401, headers: { "WWW-Authenticate": challenge } });
    }
    return new Response(
      search.includes("ChannelTitle")
        ? ["Gate", "Garden", "Empty", "Spare", "Garage"]
            .map((name, index) => `table.ChannelTitle[${index}].Name=${name}\r\n`)
            .join("")
        : "channels[0]=2\r\n",
    );
  });
}

test("lists the channels that answer, with the recorder's names and lost pictures", async () => {
  const { asked, probe } = answerOn(1, 2, 3, 5);
  const cameras = await searchRecorder(found(ADDRESS), probe, startRecorder());
  expect(cameras.map(({ channel, name, hasPicture }) => [channel, name, hasPicture])).toEqual([
    [1, "Gate", true],
    [2, "Garden", true],
    [3, "Empty", false],
    [5, "Garage", true],
  ]);
  expect(asked).toEqual([1, 3, 4, 5]);
});

test("follows the recorder to its secure port, and never to another host", async () => {
  const { probe } = answerOn(1);
  const port = startRecorder();
  const names = async (host: string) => {
    const redirect = serve(() => Response.redirect(`http://${host}:${port}/`, 302));
    const cameras = await searchRecorder(found(ADDRESS), probe, redirect);
    return cameras.map(({ name }) => name);
  };
  expect(await names("127.0.0.1")).toEqual(["Gate", "Garden"]);
  expect(await names("localhost")).toEqual(["", ""]);
});

test("without names, looks until four channels in a row don't answer", async () => {
  const { asked, probe } = answerOn(1, 2, 6);
  const cameras = await searchRecorder(found(ADDRESS), probe, NOTHING_LISTENS);
  expect(cameras.map(({ channel, name }) => [channel, name])).toEqual([
    [1, ""],
    [2, ""],
    [6, ""],
  ]);
  expect(Math.max(...asked)).toBe(10);
});
