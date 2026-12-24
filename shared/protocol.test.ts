import { expect, test } from "bun:test";

import { decodeFrame, encodeFrame, type LiveFrame } from "./protocol";

const FRAMES: readonly LiveFrame[] = [
  { type: "levels", stream: 1, levels: [] },
  {
    type: "levels",
    stream: 65_535,
    levels: [
      { zone: 1, level: 0 },
      { zone: 65_535, level: 1 },
      { zone: 300, level: 51 / 255 },
    ],
  },
  { type: "trigger", stream: 2, zone: 513, event: 4_294_967_295, time: 1_798_000_000_123 },
  { type: "status", stream: 7, state: "reconnecting" },
];

test.each(FRAMES)("a %p survives the trip", (frame) => {
  expect(decodeFrame(encodeFrame(frame).buffer)).toEqual(frame);
});

test("numbers are little-endian, at the places the plan gives", () => {
  const levels = encodeFrame({ type: "levels", stream: 258, levels: [{ zone: 772, level: 1 }] });
  expect([...levels]).toEqual([1, 2, 1, 1, 4, 3, 255]);
  const trigger = encodeFrame({ type: "trigger", stream: 1, zone: 2, event: 3, time: 0 });
  expect([...trigger]).toEqual([2, 1, 0, 2, 0, 3, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0]);
  expect([...encodeFrame({ type: "status", stream: 1, state: "live" })]).toEqual([3, 1, 0, 1]);
});

test("a level outside 0 to 1 is brought back in", () => {
  const frame = encodeFrame({
    type: "levels",
    stream: 1,
    levels: [
      { zone: 1, level: 1.2 },
      { zone: 2, level: -1 },
    ],
  });
  expect([frame[6], frame[9]]).toEqual([255, 0]);
});

const bytes = (...values: number[]) => new Uint8Array(values).buffer;

test("refuses unknown types, unknown states and wrong lengths", () => {
  expect(decodeFrame(bytes())).toBeUndefined();
  expect(decodeFrame(bytes(9, 1, 0, 0))).toBeUndefined();
  expect(decodeFrame(bytes(3, 1, 0, 4))).toBeUndefined();
  expect(decodeFrame(bytes(3, 1, 0, 1, 0))).toBeUndefined();
  expect(decodeFrame(bytes(2, 1, 0, 1, 0))).toBeUndefined();
  expect(decodeFrame(bytes(1, 1, 0, 2, 1, 0, 255))).toBeUndefined();
});
