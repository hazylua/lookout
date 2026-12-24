export type MeasuredZone = { zone: number; moving: number; needed: number };

export type LiveMessage =
  | { type: "changed"; what: "streams" | "sounds" | "events" }
  | { type: "changed"; what: "zones"; stream: number }
  | { type: "debug"; stream: number; zones: readonly MeasuredZone[] };

export type LiveRequest =
  | { type: "subscribe"; streams: readonly number[] }
  | { type: "debug"; on: boolean };
