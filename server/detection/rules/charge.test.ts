import { expect, test } from "bun:test";

import { charge, type Charge, NO_CHARGE, readSensitivity } from "./charge";

const FRAME_SECONDS = 0.1;

function run(
  start: Charge,
  { sensitivity = 50, strength = 1, cooldown = 10, seconds = 1, from = 0 },
) {
  const settings = readSensitivity(sensitivity);
  const levels: number[] = [];
  const triggeredAt: number[] = [];
  let state = start;
  for (let frame = 1; frame <= Math.round(seconds / FRAME_SECONDS); frame++) {
    const now = from + frame * FRAME_SECONDS * 1000;
    const share = settings.neededShare * strength;
    const next = charge(state, settings, { share, seconds: FRAME_SECONDS, now, cooldown });
    if (next.triggers) triggeredAt.push(now);
    levels.push(next.level);
    state = next;
  }
  return { state, levels, triggeredAt };
}

const firstTrigger = (options: Parameters<typeof run>[1]) =>
  run(NO_CHARGE, { ...options, seconds: 5 }).triggeredAt[0] ?? Infinity;

test("fills up while something moves, then triggers once", () => {
  const { levels, triggeredAt } = run(NO_CHARGE, { seconds: 3 });
  expect(levels.slice(0, 5)).toEqual(levels.slice(0, 5).toSorted((a, b) => a - b));
  expect(triggeredAt).toHaveLength(1);
  expect(Math.max(...levels)).toBe(1);
});

test("fills faster with more movement and with higher sensitivity", () => {
  expect(firstTrigger({ strength: 4 })).toBeLessThan(firstTrigger({ strength: 1 }));
  expect(firstTrigger({ sensitivity: 90 })).toBeLessThan(firstTrigger({ sensitivity: 20 }));
});

test("never fills with less movement than the zone needs", () => {
  expect(run(NO_CHARGE, { strength: 0.99, seconds: 60 }).state.level).toBe(0);
});

test("empties smoothly to exactly 0 once nothing moves", () => {
  const { levels } = run({ level: 0.8, quietUntil: 0 }, { strength: 0, seconds: 12 });
  expect(levels).toEqual(levels.toSorted((a, b) => b - a));
  expect(levels[0]).toBeGreaterThan(0.7);
  expect(levels.at(-1)).toBe(0);
});

test("stays quiet for the cooldown, then starts again from the bottom", () => {
  const { triggeredAt } = run(NO_CHARGE, { strength: 5, cooldown: 4, seconds: 11 });
  expect(triggeredAt).toHaveLength(3);
  const [first = 0, second = 0] = triggeredAt;
  expect(second - first).toBeGreaterThan(4000);
  expect(second - first).toBeLessThan(5000);
  const { levels } = run({ level: 1, quietUntil: 4000 }, { strength: 5, seconds: 3.9 });
  expect(levels.at(-1)).toBeLessThan(0.05);
});

test("a cooldown of 0 still leaves a second between alerts", () => {
  const { triggeredAt } = run(NO_CHARGE, {
    sensitivity: 100,
    strength: 5,
    cooldown: 0,
    seconds: 6,
  });
  expect(triggeredAt.length).toBeLessThanOrEqual(6);
});

test("higher sensitivity needs less difference, less area and less time", () => {
  const [low, medium, high] = [0, 50, 100].map(readSensitivity);
  for (const field of ["pixelThreshold", "neededShare", "chargeSeconds"] as const) {
    expect(low?.[field]).toBeGreaterThan(medium?.[field] ?? 0);
    expect(medium?.[field]).toBeGreaterThan(high?.[field] ?? 0);
  }
  expect([low?.isSmoothed, high?.isSmoothed]).toEqual([true, false]);
});
