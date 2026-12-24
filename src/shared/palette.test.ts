import { expect, test } from "bun:test";

import en from "./locales/en.json";
import { isZoneColor, ZONE_COLOR_NAMES, ZONE_COLORS } from "./palette";

test("every zone color is a different SELF series color", () => {
  expect(new Set(Object.values(ZONE_COLORS)).size).toBe(ZONE_COLOR_NAMES.length);
});

test("every zone color has a name to show", () => {
  expect(Object.keys(en.palette)).toEqual([...ZONE_COLOR_NAMES]);
});

test("accepts only the palette's colors", () => {
  expect(isZoneColor("teal")).toBe(true);
  expect(isZoneColor("red")).toBe(false);
  expect(isZoneColor("toString")).toBe(false);
});
