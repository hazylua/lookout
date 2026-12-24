import { afterEach, expect, test } from "bun:test";
import { existsSync, mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { EVENTS_PER_PAGE, MOST_EVENTS } from "../../shared/events";
import type { Zone } from "../../shared/zones";
import { createEvents } from "../events";
import { migrate, openDatabase } from "../shared/database";
import { MIGRATIONS } from "./migrations";

const DAY = 24 * 60 * 60 * 1000;
const DOOR: Zone = {
  id: 1,
  streamId: 1,
  label: "Door",
  points: [
    [0, 0],
    [1, 0],
    [1, 1],
  ],
  color: "teal",
  sensitivity: 50,
  cooldown: 10,
  enabled: true,
  tags: ["people", "Night"],
  soundId: null,
};
const GATE: Zone = { ...DOOR, id: 2, streamId: 2, label: "Gate", tags: ["cars"] };
const SIZE = { width: 4, height: 2 };

const folders: string[] = [];
afterEach(() => {
  for (const folder of folders.splice(0)) rmSync(folder, { recursive: true, force: true });
});

function open({ encodes = true } = {}) {
  const dataDir = mkdtempSync(join(tmpdir(), "lookout-"));
  folders.push(dataDir);
  const database = openDatabase(":memory:");
  migrate(database, MIGRATIONS);
  let changes = 0;
  const events = createEvents({
    database,
    dataDir,
    encodePicture: async (frame) => (encodes ? frame : undefined),
    onChange: () => {
      changes += 1;
    },
  });
  const record = (zone: Zone, time = Date.now()) =>
    events.record(zone, zone.streamId === 1 ? "Porch" : "Yard", {
      bytes: new Uint8Array(12).fill(zone.id),
      size: SIZE,
      time,
    });
  const pathOf = (id: number) => join(dataDir, "snapshots", `${id}.jpg`);
  return { database, events, record, pathOf, countChanges: () => changes };
}

test("stores an event with the picture that triggered it", async () => {
  const { events, record, countChanges } = open();
  expect(record(DOOR, 5000)).toBe(1);
  expect(events.list({}).events).toMatchObject([
    { id: 1, streamName: "Porch", zoneLabel: "Door", time: 5000, hasSnapshot: false },
  ]);
  await events.stop();
  expect(events.list({}).events).toMatchObject([
    { points: DOOR.points, color: "teal", tags: ["people", "Night"], hasSnapshot: true },
  ]);
  expect(await events.snapshot(1).bytes()).toEqual(new Uint8Array(12).fill(1));
  expect(countChanges()).toBe(2);
});

test("keeps the event when its picture can't be saved", async () => {
  const { events, record } = open({ encodes: false });
  record(DOOR);
  await events.stop();
  expect(events.list({}).events).toMatchObject([{ hasSnapshot: false }]);
});

test("filters by stream, zone and tag, newest first", () => {
  const { events, record } = open();
  record(DOOR);
  record(GATE);
  record({ ...DOOR, id: 3, label: "Path", tags: [] });
  const find = (filter: Parameters<typeof events.list>[0]) =>
    events.list(filter).events.map((event) => event.zoneLabel);
  expect(find({})).toEqual(["Path", "Gate", "Door"]);
  expect(find({ stream: 1 })).toEqual(["Path", "Door"]);
  expect(find({ zone: 1 })).toEqual(["Door"]);
  expect(find({ tag: "night" })).toEqual(["Door"]);
  expect(find({ stream: 2, tag: "night" })).toEqual([]);
});

test("offers every stream, zone and tag in the log under its latest name", () => {
  const { events, record } = open();
  record(DOOR);
  record({ ...DOOR, label: "Front door", tags: ["night"] });
  record(GATE);
  expect(events.listFilterOptions()).toEqual({
    streams: [
      { id: 1, name: "Porch" },
      { id: 2, name: "Yard" },
    ],
    zones: [
      { id: 1, label: "Front door", streamId: 1 },
      { id: 2, label: "Gate", streamId: 2 },
    ],
    tags: ["cars", expect.stringMatching(/^night$/i), "people"],
  });
});

test("gives one page at a time", () => {
  const { events, record } = open();
  for (let count = 0; count < EVENTS_PER_PAGE + 5; count++) record(DOOR);
  const first = events.list({});
  expect([first.events.length, first.hasMore]).toEqual([EVENTS_PER_PAGE, true]);
  const second = events.list({ before: first.events.at(-1)?.id ?? 0 });
  expect([second.events.length, second.hasMore]).toEqual([5, false]);
});

test("deletes events and their pictures when they're older than what's kept", async () => {
  const { events, record, pathOf } = open();
  const now = Date.now();
  record(DOOR, now - 40 * DAY);
  record(DOOR, now - 5 * DAY);
  record(DOOR, now);
  await events.stop();
  expect(events.measure()).toMatchObject({ keptDays: 30, events: 3, bytes: 36 });
  expect(events.measure().deletedByKeeping).toEqual([
    { days: 1, events: 2 },
    { days: 7, events: 1 },
    { days: 30, events: 1 },
    { days: 90, events: 0 },
    { days: 365, events: 0 },
    { days: "always", events: 0 },
  ]);
  await events.keepFor("always");
  expect(events.measure()).toMatchObject({ keptDays: "always", events: 3 });
  await events.keepFor(7);
  expect(events.list({}).events.map((event) => event.id)).toEqual([3, 2]);
  expect([1, 2, 3].map((id) => existsSync(pathOf(id)))).toEqual([false, true, true]);
});

test("never keeps more than the newest events that fit", async () => {
  const { database, events, record } = open();
  record(DOOR);
  database.run(
    `INSERT INTO events (stream_id, zone_id, stream_name, zone_label, color, points, tags, triggered_at)
     WITH RECURSIVE numbers (n) AS (SELECT 1 UNION ALL SELECT n + 1 FROM numbers WHERE n < ${MOST_EVENTS})
     SELECT 1, 1, 'Porch', 'Door', 'teal', '[]', '[]', unixepoch() * 1000 FROM numbers`,
  );
  await events.keepFor("always");
  expect(events.measure().events).toBe(MOST_EVENTS);
  expect(events.list({ before: 2 }).events).toEqual([]);
});

test("removes pictures that belong to no event when it starts", async () => {
  const { events, record, pathOf } = open();
  record(DOOR);
  await events.stop();
  await Bun.write(pathOf(99), "left over");
  events.start();
  for (let wait = 0; wait < 50 && existsSync(pathOf(99)); wait++) await Bun.sleep(10);
  expect([existsSync(pathOf(1)), existsSync(pathOf(99))]).toEqual([true, false]);
  await events.stop();
});
