export const ZONE_COLORS = {
  coral: "#e67a73",
  orange: "#ea975c",
  gold: "#cfa545",
  lime: "#c0c661",
  green: "#83b05b",
  mint: "#71cda7",
  teal: "#63afb6",
  blue: "#76a5d0",
  indigo: "#7c8bde",
  violet: "#a07fce",
  orchid: "#cf86d3",
  pink: "#e171a2",
} as const;

export type ZoneColor = keyof typeof ZONE_COLORS;

export const ZONE_COLOR_NAMES = Object.keys(ZONE_COLORS) as readonly ZoneColor[];

export function isZoneColor(value: string): value is ZoneColor {
  return Object.hasOwn(ZONE_COLORS, value);
}
