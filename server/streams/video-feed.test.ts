import { expect, test } from "bun:test";

import type { Socket } from "../shared/sockets";
import { SegmentReader } from "./rules/mp4";
import { VideoFeed } from "./video-feed";

const RECORDING = new URL("rules/fixtures/keyframe-every-second.mp4", import.meta.url);
const segments = new SegmentReader().push(await Bun.file(RECORDING).bytes());
const [init, ...fragments] = segments.map(({ bytes }) => Buffer.from(bytes).toString("base64"));

function connect(buffered = 0) {
  const received: string[] = [];
  const socket = {
    send: (text: string) => received.push(text),
    sendBinary: (bytes: Uint8Array) => received.push(Buffer.from(bytes).toString("base64")),
    getBufferedAmount: () => buffered,
  };
  return { socket: socket as unknown as Socket, received };
}

function openFeed() {
  const script = `process.stdout.write(await Bun.file(${JSON.stringify(Bun.fileURLToPath(RECORDING))}).bytes()); setInterval(() => {}, 1000)`;
  return new VideoFeed(
    () => [process.execPath, "-e", script],
    (failure) => failure,
  );
}

async function until(condition: () => boolean) {
  for (let tries = 0; tries < 400 && !condition(); tries++) {
    // oxlint-disable-next-line no-await-in-loop -- polling
    await Bun.sleep(10);
  }
}

test("sends the video as it comes, and a later viewer all since the last keyframe", async () => {
  const feed = openFeed();
  const first = connect();
  feed.add(first.socket);
  await until(() => first.received.length === 9);
  const announcement = '{"type":"video","mime":"video/mp4; codecs=\\"avc1.64001f\\""}';
  expect(first.received).toEqual(['{"type":"waiting"}', announcement, init ?? "", ...fragments]);

  const second = connect();
  feed.add(second.socket);
  expect(second.received).toEqual([announcement, init ?? "", ...fragments.slice(3)]);
  await feed.stop();
});

test("skips video for a viewer whose connection can't keep up", async () => {
  const feed = openFeed();
  const [fast, slow] = [connect(), connect(100 * 1024 * 1024)];
  feed.add(fast.socket);
  feed.add(slow.socket);
  await until(() => fast.received.length === 9);
  expect(slow.received).toHaveLength(3);
  await feed.stop();
});
