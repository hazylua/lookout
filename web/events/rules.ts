import type { EventFilter, EventFilterOptions, EventPage, ZoneEvent } from "../../shared/events";

export type EventList = { events: readonly ZoneEvent[]; hasMore: boolean };

export function mergeNewest(known: EventList | undefined, newest: EventPage): EventList {
  const oldest = newest.events.at(-1)?.id ?? 0;
  const hasGap = newest.hasMore && !known?.events.some((event) => event.id >= oldest);
  if (known === undefined || hasGap || !newest.hasMore) return newest;
  return {
    events: [...newest.events, ...known.events.filter((event) => event.id < oldest)],
    hasMore: known.hasMore,
  };
}

export function appendOlder(known: EventList, older: EventPage): EventList {
  const oldest = known.events.at(-1)?.id ?? Number.POSITIVE_INFINITY;
  return {
    events: [...known.events, ...older.events.filter((event) => event.id < oldest)],
    hasMore: older.hasMore,
  };
}

export type Day = { key: string; start: Date; events: readonly ZoneEvent[] };

export function groupByDay(events: readonly ZoneEvent[]): Day[] {
  const days = new Map<string, { start: Date; events: ZoneEvent[] }>();
  for (const event of events) {
    const start = startOfDay(new Date(event.time));
    const key = start.toDateString();
    const day = days.get(key);
    if (day === undefined) days.set(key, { start, events: [event] });
    else day.events.push(event);
  }
  return [...days].map(([key, day]) => ({ key, ...day }));
}

export function daysAgo(day: Date, now: Date): number {
  const hours = (startOfDay(now).getTime() - startOfDay(day).getTime()) / 3_600_000;
  return Math.round(hours / 24);
}

function startOfDay(time: Date): Date {
  return new Date(time.getFullYear(), time.getMonth(), time.getDate());
}

export function readFilter(query: string): EventFilter {
  const params = new URLSearchParams(query);
  const id = (name: string) => {
    const value = Number(params.get(name));
    return Number.isSafeInteger(value) && value > 0 ? value : undefined;
  };
  const stream = id("stream");
  const zone = id("zone");
  const tag = params.get("tag");
  return {
    ...(stream === undefined ? {} : { stream }),
    ...(zone === undefined ? {} : { zone }),
    ...(tag ? { tag } : {}),
  };
}

export function writeFilter({ stream, zone, tag }: EventFilter): string {
  const params = new URLSearchParams();
  if (stream !== undefined) params.set("stream", String(stream));
  if (zone !== undefined) params.set("zone", String(zone));
  if (tag !== undefined) params.set("tag", tag);
  return params.toString();
}

export function changeStream(
  filter: EventFilter,
  stream: number | undefined,
  { zones }: EventFilterOptions,
): EventFilter {
  const { stream: _, zone, ...rest } = filter;
  const keepsZone =
    zone !== undefined &&
    (stream === undefined || zones.some(({ id, streamId }) => id === zone && streamId === stream));
  return {
    ...rest,
    ...(stream === undefined ? {} : { stream }),
    ...(keepsZone ? { zone } : {}),
  };
}

const UNITS = ["KB", "MB", "GB"] as const;

export function formatBytes(bytes: number): string {
  let amount = bytes / 1024;
  let unit = 0;
  while (amount >= 1000 && unit < UNITS.length - 1) {
    amount /= 1024;
    unit += 1;
  }
  const digits = unit > 0 && amount < 10 ? 1 : 0;
  return `${amount.toFixed(digits)} ${UNITS[unit]}`;
}
