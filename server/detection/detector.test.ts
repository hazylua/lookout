import { expect, test } from "bun:test";

import type { Zone } from "../../shared/zones";
import { Detector } from "./detector";

const SIZE = { width: 160, height: 90 };
const FPS = 10;
const LEFT_HALF: Zone["points"] = [
  [0, 0],
  [0.5, 0],
  [0.5, 1],
  [0, 1],
];

type Scene = (x: number, y: number, seconds: number) => number;

function makeZone(changes: Partial<Zone> = {}): Zone {
  return {
    id: 1,
    streamId: 1,
    label: "Door",
    points: LEFT_HALF,
    color: "teal",
    sensitivity: 50,
    cooldown: 5,
    enabled: true,
    tags: [],
    soundId: null,
    ...changes,
  };
}

function watch(scene: Scene, seconds: number, zone = makeZone()) {
  const detector = new Detector(SIZE, [zone]);
  const luma = new Uint8Array(SIZE.width * SIZE.height);
  const levels: number[] = [];
  const triggeredAt: number[] = [];
  for (let frame = 0; frame < seconds * FPS; frame++) {
    const now = frame / FPS;
    for (let index = 0; index < luma.length; index++) {
      const value = scene(index % SIZE.width, Math.floor(index / SIZE.width), now);
      luma[index] = Math.min(255, Math.max(0, value));
    }
    const [reading] = detector.read(luma, 1_000_000 + now * 1000);
    levels.push(reading?.level ?? 0);
    if (reading?.triggers) triggeredAt.push(now);
  }
  return { highest: Math.max(0, ...levels), triggeredAt };
}

let seed = 1;
function noise(size: number): number {
  seed = (seed * 48_271) % 2_147_483_647;
  return ((seed / 2_147_483_647) * 2 - 1) * size;
}

const room: Scene = (x, y) => 90 + ((x * 7 + y * 3) % 40);
const noisyRoom: Scene = (x, y, seconds) => room(x, y, seconds) + noise(6);

const sunset: Scene = (x, y, seconds) => noisyRoom(x, y, seconds) - seconds * (0.4 + x / 200);
const adjusted: Scene = (x, y, seconds) => noisyRoom(x, y, seconds) + (seconds > 5 ? 30 : 0);
const night: Scene = (x, y, seconds) =>
  seconds > 5 ? 200 - 2 * room(x, y, seconds) + noise(6) : noisyRoom(x, y, seconds);
const parked: Scene = (x, y, seconds) =>
  seconds > 4 && x > 20 && x < 60 && y > 30 ? 200 : noisyRoom(x, y, seconds);

function withPerson(from: number, start: number, end: number): Scene {
  return (x, y, seconds) => {
    const left = start + ((end - start) * (seconds - from)) / 3;
    const isThere = seconds >= from && seconds <= from + 3 && x >= left && x < left + 10 && y > 40;
    return isThere ? 210 : noisyRoom(x, y, seconds);
  };
}

test("a still picture with camera noise never charges a zone", () => {
  expect(watch(noisyRoom, 30).highest).toBe(0);
});

test("someone walking through the zone triggers it once", () => {
  const { triggeredAt } = watch(withPerson(4, 0, 75), 12);
  expect(triggeredAt).toHaveLength(1);
  expect(triggeredAt[0]).toBeGreaterThan(4);
  expect(triggeredAt[0]).toBeLessThan(6);
});

test("someone outside the zone doesn't touch it", () => {
  expect(watch(withPerson(4, 85, 140), 12).highest).toBe(0);
});

test("a zone that's off has no level", () => {
  const zone = makeZone({ enabled: false });
  expect(watch(withPerson(4, 0, 75), 12, zone)).toEqual({ highest: 0, triggeredAt: [] });
});

test("light that changes slowly doesn't trigger, not even unevenly", () => {
  expect(watch(sunset, 60).triggeredAt).toEqual([]);
});

test("the camera adjusting its exposure doesn't trigger", () => {
  expect(watch(adjusted, 12).triggeredAt).toEqual([]);
});

test("switching to night mode doesn't trigger", () => {
  expect(watch(night, 12).triggeredAt).toEqual([]);
});

test("something left in the zone stops charging it after a while", () => {
  const { triggeredAt } = watch(parked, 60);
  expect(triggeredAt.length).toBeGreaterThan(0);
  expect(triggeredAt.at(-1)).toBeLessThan(25);
});

test("a change to the zone keeps its cooldown", () => {
  const detector = new Detector(SIZE, [makeZone()]);
  const flash = (value: number) => new Uint8Array(SIZE.width * SIZE.height).fill(value, 0, 7200);
  let triggers = 0;
  const show = (frames: number, from: number) => {
    for (let frame = 0; frame < frames; frame++) {
      const time = 1_000_000 + (from + frame) * 100;
      const isBright = from > 0 && frame % 2 === 0;
      if (detector.read(flash(isBright ? 120 : 0), time)[0]?.triggers) triggers++;
    }
  };
  show(20, 0);
  show(15, 20);
  expect(triggers).toBe(1);
  detector.watch([makeZone({ label: "Gate" })]);
  show(15, 35);
  expect(triggers).toBe(1);
});

test("a zone added to a stream without one starts from the picture of that moment", () => {
  const detector = new Detector(SIZE, []);
  const dark = new Uint8Array(SIZE.width * SIZE.height).fill(20);
  const lit = new Uint8Array(SIZE.width * SIZE.height).map((_, index) =>
    index % SIZE.width < SIZE.width / 2 ? 180 : 20,
  );
  expect(detector.read(dark, 0)).toEqual([]);
  detector.watch([makeZone({ sensitivity: 100 })]);
  for (let frame = 0; frame < 5 * FPS; frame++) {
    const [reading] = detector.read(lit, 60_000 + (frame * 1000) / FPS);
    expect(reading?.level).toBe(0);
  }
});
