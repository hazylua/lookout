import { expect, test } from "bun:test";

import { ZoneGlows } from "./rules";

const FRAME_MS = 16;

function levels(zone: number, level: number) {
  return { type: "levels", stream: 1, levels: [{ zone, level }] } as const;
}

function run(glows: ZoneGlows, ms: number) {
  let last = glows.advance(0);
  for (let at = 0; at < ms; at += FRAME_MS) last = glows.advance(FRAME_MS);
  return last;
}

test("eases towards the level it was sent, then settles", () => {
  const glows = new ZoneGlows();
  glows.receive(levels(3, 0.8));
  const soon = run(glows, 32);
  expect(soon.isSettled).toBe(false);
  const level = soon.glows.get(3)?.level ?? 0;
  expect(level).toBeGreaterThan(0.1);
  expect(level).toBeLessThan(0.6);
  const later = run(glows, 1000);
  expect(later.isSettled).toBe(true);
  expect(later.glows.get(3)?.level).toBe(0.8);
});

test("a trigger flashes at full strength at once and fades", () => {
  const glows = new ZoneGlows();
  glows.receive({ type: "trigger", stream: 1, zone: 3, event: 1, time: 0 });
  expect(glows.advance(0).glows.get(3)).toMatchObject({ level: 1, flash: 1 });
  const faded = run(glows, 4000);
  expect(faded.isSettled).toBe(true);
  expect(faded.glows.get(3)).toMatchObject({ level: 0, flash: 0 });
});

test("a zone missing from the levels, or a lost connection, goes dark", () => {
  const glows = new ZoneGlows();
  glows.receive(levels(3, 1));
  run(glows, 1000);
  glows.receive(levels(4, 0.5));
  expect(run(glows, 1500).glows.get(3)?.level).toBe(0);
  glows.clear();
  expect(run(glows, 1500).glows.get(4)?.level).toBe(0);
});
