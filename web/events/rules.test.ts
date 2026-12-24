import { expect, test } from "bun:test";

import type { EventFilterOptions, ZoneEvent } from "../../shared/events";
import {
  appendOlder,
  changeStream,
  daysAgo,
  formatBytes,
  groupByDay,
  mergeNewest,
  readFilter,
  writeFilter,
} from "./rules";

const makeEvent = (id: number, time = 0): ZoneEvent => ({
  id,
  streamId: 1,
  zoneId: 1,
  streamName: "Porch",
  zoneLabel: "Door",
  color: "teal",
  points: [],
  tags: [],
  time,
  hasSnapshot: false,
});
const page = (ids: number[], hasMore: boolean) => ({
  events: ids.map((id) => makeEvent(id)),
  hasMore,
});
const idsOf = ({ events }: { events: readonly ZoneEvent[] }) => events.map((event) => event.id);

test("puts new events above the ones already shown", () => {
  const merged = mergeNewest(page([5, 4, 3, 2], false), page([6, 5, 4], true));
  expect(idsOf(merged)).toEqual([6, 5, 4, 3, 2]);
  expect(merged.hasMore).toBe(false);
});

test("starts over when events between the old and the new ones are missing", () => {
  const merged = mergeNewest(page([3, 2], false), page([9, 8, 7], true));
  expect(idsOf(merged)).toEqual([9, 8, 7]);
  expect(merged.hasMore).toBe(true);
});

test("drops deleted events when one page holds everything", () => {
  expect(idsOf(mergeNewest(page([5, 4, 3], false), page([5], false)))).toEqual([5]);
});

test("adds an older page below, without repeating events", () => {
  const list = appendOlder(page([5, 4], true), page([4, 3, 2], false));
  expect(idsOf(list)).toEqual([5, 4, 3, 2]);
  expect(list.hasMore).toBe(false);
});

test("groups events by the local day", () => {
  const morning = new Date(2026, 11, 24, 9).getTime();
  const lateBefore = new Date(2026, 11, 23, 23, 59).getTime();
  const days = groupByDay([
    makeEvent(3, morning),
    makeEvent(2, lateBefore),
    makeEvent(1, lateBefore),
  ]);
  expect(days.map((day) => idsOf(day))).toEqual([[3], [2, 1]]);
  const now = new Date(2026, 11, 24, 0, 5);
  expect(days.map((day) => daysAgo(day.start, now))).toEqual([0, 1]);
});

test("reads a filter from an address and writes it back", () => {
  expect(readFilter("?stream=2&zone=x&tag=night%20cats")).toEqual({ stream: 2, tag: "night cats" });
  expect(writeFilter({ stream: 2, zone: 4, tag: "a&b" })).toBe("stream=2&zone=4&tag=a%26b");
  expect(writeFilter({})).toBe("");
});

test("forgets a zone that isn't on the chosen stream", () => {
  const options: EventFilterOptions = {
    streams: [],
    zones: [
      { id: 1, label: "Door", streamId: 1 },
      { id: 2, label: "Gate", streamId: 2 },
    ],
    tags: [],
  };
  expect(changeStream({ zone: 1, tag: "cats" }, 1, options)).toEqual({
    stream: 1,
    zone: 1,
    tag: "cats",
  });
  expect(changeStream({ zone: 1 }, 2, options)).toEqual({ stream: 2 });
  expect(changeStream({ stream: 1, zone: 1 }, undefined, options)).toEqual({ zone: 1 });
});

test.each([
  [0, "0 KB"],
  [36_000, "35 KB"],
  [3_500_000, "3.3 MB"],
  [48_000_000, "46 MB"],
  [5_000_000_000, "4.7 GB"],
])("writes %d bytes as %s", (bytes, text) => {
  expect(formatBytes(bytes)).toBe(text);
});
