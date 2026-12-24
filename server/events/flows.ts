import type { Database } from "bun:sqlite";
import { mkdirSync } from "node:fs";
import { readdir, rm } from "node:fs/promises";
import { join } from "node:path";

import {
  type EventFilter,
  type EventPage,
  EVENTS_PER_PAGE,
  type EventStorage,
  KEPT_DAYS,
  type KeptDays,
  MOST_EVENTS,
} from "../../shared/events";
import type { Zone } from "../../shared/zones";
import { log } from "../shared/log";
import { keptDaysOrDefault, oldestKeptTime, readSnapshotId } from "./rules";
import {
  countEventsBefore,
  deleteOldEvents,
  findKeptDays,
  insertEvent,
  listEventIds,
  listEvents,
  listFilterOptions,
  measureEvents,
  saveKeptDays,
  saveSnapshotSize,
} from "./store";

const CLEAN_UP_EVERY_MS = 60 * 60 * 1000;
const MOST_WAITING_SNAPSHOTS = 20;
const NOT_STORED = 0;

type Size = { width: number; height: number };
type Frame = { bytes: Uint8Array; size: Size; time: number };

type EventsParts = {
  database: Database;
  dataDir: string;
  encodePicture: (frame: Uint8Array, size: Size) => Promise<Uint8Array | undefined>;
  onChange: () => void;
};

export type Events = ReturnType<typeof createEvents>;

export function createEvents({ database, dataDir, encodePicture, onChange }: EventsParts) {
  const snapshotDir = join(dataDir, "snapshots");
  mkdirSync(snapshotDir, { recursive: true });
  let cleaner: ReturnType<typeof setInterval> | undefined;
  let lastSnapshot = Promise.resolve();
  let waitingSnapshots = 0;
  let cleaning = Promise.resolve();

  const pathOf = (id: number) => join(snapshotDir, `${id}.jpg`);
  const readKept = () => keptDaysOrDefault(findKeptDays(database));

  async function deletePicture(id: number) {
    try {
      await rm(pathOf(id), { force: true });
    } catch (error) {
      log.warn("event.snapshotNotDeleted", { id, cause: String(error) });
    }
  }

  async function saveSnapshot(id: number, bytes: Uint8Array, size: Size) {
    const picture = await encodePicture(bytes, size);
    if (picture === undefined) throw new Error("ffmpeg gave no picture");
    await Bun.write(pathOf(id), picture);
    if (saveSnapshotSize(database, id, picture.length)) onChange();
    else await deletePicture(id);
  }

  function queueSnapshot(id: number, { bytes, size }: Frame) {
    if (waitingSnapshots >= MOST_WAITING_SNAPSHOTS) {
      log.warn("event.snapshotSkipped", { id });
      return;
    }
    waitingSnapshots += 1;
    const copy = bytes.slice();
    lastSnapshot = lastSnapshot
      .then(() => saveSnapshot(id, copy, size))
      .catch((error: unknown) => {
        log.warn("event.snapshotFailed", { id, cause: String(error) });
      })
      .finally(() => {
        waitingSnapshots -= 1;
      });
  }

  async function cleanUp() {
    const before = oldestKeptTime(readKept(), Date.now());
    const deleted = deleteOldEvents(database, { before, most: MOST_EVENTS });
    if (deleted.length === 0) return;
    log.info("events.deleted", { count: deleted.length });
    onChange();
    for (const id of deleted) {
      // oxlint-disable-next-line no-await-in-loop -- one file at a time leaves the disk to the video
      await deletePicture(id);
    }
  }

  async function deleteStraySnapshots() {
    const files = await readdir(snapshotDir);
    const known = listEventIds(database);
    for (const file of files) {
      const id = readSnapshotId(file);
      // oxlint-disable-next-line no-await-in-loop -- one file at a time leaves the disk to the video
      if (id !== undefined && !known.has(id)) await deletePicture(id);
    }
  }

  function cleanInBackground(work: () => Promise<void>) {
    cleaning = cleaning.then(work).catch((error: unknown) => {
      log.warn("events.cleanUpFailed", { cause: String(error) });
    });
  }

  return {
    start() {
      cleanInBackground(deleteStraySnapshots);
      cleanInBackground(cleanUp);
      cleaner = setInterval(() => cleanInBackground(cleanUp), CLEAN_UP_EVERY_MS);
    },

    async stop() {
      clearInterval(cleaner);
      await Promise.all([lastSnapshot, cleaning]);
    },

    record(zone: Zone, streamName: string, frame: Frame): number {
      let id: number;
      try {
        id = insertEvent(database, {
          streamId: zone.streamId,
          zoneId: zone.id,
          streamName,
          zoneLabel: zone.label,
          color: zone.color,
          points: zone.points,
          tags: zone.tags,
          time: frame.time,
        });
      } catch (error) {
        log.error("event.notStored", { zone: zone.id, cause: String(error) });
        return NOT_STORED;
      }
      queueSnapshot(id, frame);
      onChange();
      return id;
    },

    list(filter: EventFilter & { before?: number }): EventPage {
      const found = listEvents(database, { ...filter, limit: EVENTS_PER_PAGE + 1 });
      return { events: found.slice(0, EVENTS_PER_PAGE), hasMore: found.length > EVENTS_PER_PAGE };
    },

    listFilterOptions: () => listFilterOptions(database),

    snapshot: (id: number): Bun.BunFile => Bun.file(pathOf(id)),

    measure(): EventStorage {
      const now = Date.now();
      return {
        ...measureEvents(database),
        keptDays: readKept(),
        deletedByKeeping: KEPT_DAYS.map((days) => ({
          days,
          events: countEventsBefore(database, oldestKeptTime(days, now)),
        })),
      };
    },

    async keepFor(days: KeptDays) {
      saveKeptDays(database, String(days));
      await cleanUp();
    },
  };
}
