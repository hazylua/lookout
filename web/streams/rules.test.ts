import { expect, test } from "bun:test";

import { nameCodec, planPlayback, readStreamId } from "./rules";

test("leaves the player alone near the newest picture", () => {
  expect(planPlayback([{ start: 0, end: 5 }], 4.6)).toEqual({ rate: 1 });
  expect(planPlayback([], 0)).toEqual({ rate: 1 });
});

test("speeds up a little when it falls behind, and jumps after 1.5 seconds", () => {
  expect(planPlayback([{ start: 0, end: 5 }], 4)).toEqual({ rate: 1.1 });
  expect(planPlayback([{ start: 0, end: 5 }], 3.4)).toEqual({ rate: 1, seekTo: 4.7 });
});

test("jumps over a gap, and back when the camera's clock went back", () => {
  const gap = [
    { start: 0, end: 5 },
    { start: 5.8, end: 5.9 },
  ];
  expect(planPlayback(gap, 5)).toEqual({ rate: 1, seekTo: 5.8 });
  expect(planPlayback([{ start: 0, end: 5 }], 9)).toEqual({ rate: 1, seekTo: 4.7 });
});

test("keeps the last 10 seconds, counted from the newest picture", () => {
  expect(planPlayback([{ start: 0, end: 16 }], 15.8).removeBefore).toBe(6);
  expect(planPlayback([{ start: 0, end: 15 }], 14.8).removeBefore).toBeUndefined();
  expect(planPlayback([{ start: 0, end: 40 }], 1)).toMatchObject({
    removeBefore: 30,
    seekTo: 39.7,
  });
});

test("names codecs the way cameras do", () => {
  expect(["h264", "hevc", "vp9"].map(nameCodec)).toEqual(["H.264", "H.265", "VP9"]);
});

test("reads a stream's page", () => {
  expect(readStreamId("/streams/12")).toBe(12);
  expect(["/", "/streams/", "/streams/0", "/streams/1/x"].map(readStreamId)).toEqual([
    undefined,
    undefined,
    undefined,
    undefined,
  ]);
});
