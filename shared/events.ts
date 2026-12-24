import type { ZoneColor } from "./palette";
import type { Point } from "./zones";

export type ZoneEvent = {
  id: number;
  streamId: number;
  zoneId: number;
  streamName: string;
  zoneLabel: string;
  color: ZoneColor;
  points: readonly Point[];
  tags: readonly string[];
  time: number;
  hasSnapshot: boolean;
};

export type EventPage = { events: readonly ZoneEvent[]; hasMore: boolean };

export type EventFilter = { stream?: number; zone?: number; tag?: string };

export type EventFilterOptions = {
  streams: readonly { id: number; name: string }[];
  zones: readonly { id: number; label: string; streamId: number }[];
  tags: readonly string[];
};

export type EventStorage = {
  keptDays: KeptDays;
  events: number;
  bytes: number;
  deletedByKeeping: readonly { days: KeptDays; events: number }[];
};

export const ALWAYS = "always";
export const KEPT_DAYS = [1, 7, 30, 90, 365, ALWAYS] as const;
export type KeptDays = (typeof KEPT_DAYS)[number];

export const DEFAULT_KEPT_DAYS: KeptDays = 30;
export const MOST_EVENTS = 20_000;
export const EVENTS_PER_PAGE = 60;
