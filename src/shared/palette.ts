export const ZONE_COLORS = {
  teal: "var(--color-series-1)",
  gold: "var(--color-series-2)",
  violet: "var(--color-series-3)",
  green: "var(--color-series-4)",
  pink: "var(--color-series-5)",
  blue: "var(--color-series-6)",
} as const;

export type ZoneColor = keyof typeof ZONE_COLORS;

export const ZONE_COLOR_NAMES = Object.keys(ZONE_COLORS) as readonly ZoneColor[];

export function isZoneColor(value: string): value is ZoneColor {
  return Object.hasOwn(ZONE_COLORS, value);
}
