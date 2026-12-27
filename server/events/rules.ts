import { ALWAYS, DEFAULT_KEPT_DAYS, KEPT_DAYS, type KeptDays } from "../../shared/events";

const DAY_MS = 24 * 60 * 60 * 1000;

export function readKeptDays(value: unknown): KeptDays | undefined {
  return KEPT_DAYS.find((days) => days === value || String(days) === value);
}

export function keptDaysOrDefault(stored: string | undefined): KeptDays {
  return readKeptDays(stored) ?? DEFAULT_KEPT_DAYS;
}

export function oldestKeptTime(days: KeptDays, now: number): number {
  return days === ALWAYS ? 0 : now - days * DAY_MS;
}

export function readSnapshotId(fileName: string): number | undefined {
  const id = /^(\d+)\.jpg$/.exec(fileName)?.[1];
  return id === undefined ? undefined : Number(id);
}
