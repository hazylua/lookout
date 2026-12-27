import { expect, test } from "bun:test";

import { type Mp4Segment, VideoSinceKeyframe, SegmentReader } from "./mp4";

const RECORDING = await Bun.file(
  new URL("fixtures/keyframe-every-second.mp4", import.meta.url),
).bytes();

function read(chunkLength: number): Mp4Segment[] {
  const reader = new SegmentReader();
  const segments: Mp4Segment[] = [];
  for (let at = 0; at < RECORDING.length; at += chunkLength) {
    segments.push(...reader.push(RECORDING.subarray(at, at + chunkLength)));
  }
  return segments;
}

function fragment(startsAtKeyframe: boolean): Mp4Segment {
  return { kind: "fragment", bytes: new Uint8Array(4), startsAtKeyframe };
}

test("splits ffmpeg's output into the init segment and fragments", () => {
  const [init, ...fragments] = read(RECORDING.length);
  expect(init).toMatchObject({ kind: "init", codec: "avc1.64001f" });
  expect(fragments.map((part) => part.kind === "fragment" && part.startsAtKeyframe)).toEqual([
    true,
    false,
    false,
    true,
    false,
    false,
  ]);
});

test("gives the same segments however the bytes arrive", () => {
  const whole = read(RECORDING.length);
  for (const length of [1, 7, 100]) expect(read(length)).toEqual(whole);
});

test("refuses output that isn't MP4", () => {
  expect(() => new SegmentReader().push(new Uint8Array(16))).toThrow();
});

test("keeps what a new viewer needs: the init segment and all since the last keyframe", () => {
  const [init, ...fragments] = read(RECORDING.length);
  const recent = new VideoSinceKeyframe();
  for (const segment of read(RECORDING.length)) recent.push(segment);
  expect(recent.init).toEqual(init?.bytes);
  expect(recent.fragments).toEqual(fragments.slice(3).map(({ bytes }) => bytes));
});

test("drops a run without keyframes instead of growing", () => {
  const recent = new VideoSinceKeyframe(10);
  recent.push(fragment(true));
  recent.push(fragment(false));
  expect(recent.fragments).toHaveLength(2);
  recent.push(fragment(false));
  recent.push(fragment(false));
  expect(recent.fragments).toHaveLength(0);
  recent.push(fragment(true));
  expect(recent.fragments).toHaveLength(1);
});
