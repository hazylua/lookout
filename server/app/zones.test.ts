import { expect, test } from "bun:test";

import { migrate, openDatabase } from "../shared/database";
import { createZones } from "../zones";
import { MIGRATIONS } from "./migrations";

const SQUARE = [
  [0.1, 0.1],
  [0.5, 0.1],
  [0.5, 0.5],
  [0.1, 0.5],
];
const DOOR = { label: "Door", points: SQUARE, color: "teal" };

function open() {
  const database = openDatabase(":memory:");
  migrate(database, MIGRATIONS);
  database.run(
    `INSERT INTO streams (id, name, address, transport, codec, width, height, converted, created_at)
     VALUES (1, 'Porch', 'rtsp://cam/x', 'tcp', 'h264', 1920, 1080, 0, 0)`,
  );
  const changed: number[] = [];
  const zones = createZones({
    database,
    hasStream: (id) => id === 1,
    onChange: (stream) => void changed.push(stream),
  });
  return { database, zones, changed };
}

test("adds a zone with defaults and says its stream changed", () => {
  const { zones, changed } = open();
  const added = zones.add(1, DOOR);
  expect(added).toMatchObject({
    ok: true,
    zone: { ...DOOR, streamId: 1, sensitivity: 50, cooldown: 10, enabled: true, tags: [] },
  });
  expect(zones.list(1)).toHaveLength(1);
  expect(zones.list(2)).toEqual([]);
  expect(changed).toEqual([1]);
});

test("changes only what was sent, and keeps tags in order", () => {
  const { zones } = open();
  zones.add(1, { ...DOOR, tags: ["people", "Night"] });
  expect(zones.edit(1, { sensitivity: 80 })).toMatchObject({
    zone: { label: "Door", sensitivity: 80, tags: ["people", "Night"] },
  });
  expect(zones.edit(1, { tags: ["night", " cats ", "NIGHT"] })).toMatchObject({
    zone: { tags: ["night", "cats"] },
  });
  expect(zones.tags()).toEqual(["cats", "night"]);
});

test("forgets a tag no zone has", () => {
  const { zones, database } = open();
  zones.add(1, { ...DOOR, tags: ["people"] });
  zones.add(1, { ...DOOR, tags: ["people", "cats"] });
  zones.remove(2);
  expect(zones.tags()).toEqual(["people"]);
  database.run("DELETE FROM streams");
  expect(zones.list()).toEqual([]);
  expect(zones.tags()).toEqual([]);
});

test.each([
  [{ label: "  " }, "nameLength"],
  [{ label: "x".repeat(61) }, "nameLength"],
  [{ points: SQUARE.slice(0, 2) }, "zoneShape"],
  [{ points: [...SQUARE, [1.2, 0]] }, "zoneShape"],
  [{ points: [...SQUARE, [Number.NaN, 0]] }, "zoneShape"],
  [
    {
      points: [
        [0, 0],
        [0.5, 0.5],
        [1, 1],
      ],
    },
    "zoneShape",
  ],
  [{ points: "0,0" }, "zoneShape"],
  [{ color: "#ff0000" }, "zoneSettings"],
  [{ sensitivity: 101 }, "zoneSettings"],
  [{ cooldown: -1 }, "zoneSettings"],
  [{ cooldown: 1.5 }, "zoneSettings"],
  [{ enabled: 1 }, "zoneSettings"],
  [{ tags: [""] }, "zoneSettings"],
  [{ tags: Array.from({ length: 11 }, String) }, "zoneSettings"],
])("refuses %j", (change, code) => {
  const { zones } = open();
  expect(zones.add(1, { ...DOOR, ...change })).toEqual({ ok: false, code } as never);
  zones.add(1, DOOR);
  expect(zones.edit(1, change)).toEqual({ ok: false, code } as never);
});

test("knows a zone or stream that isn't there", () => {
  const { zones } = open();
  expect(zones.add(2, DOOR)).toEqual({ ok: false, code: "missing" });
  expect(zones.edit(9, {})).toEqual({ ok: false, code: "zoneMissing" });
  expect(zones.remove(9)).toBe(false);
});
