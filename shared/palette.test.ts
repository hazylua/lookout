import { expect, test } from "bun:test";

import en from "../web/text/locales/en.json";
import { isZoneColor, ZONE_COLOR_NAMES, ZONE_COLORS } from "./palette";

test("has 12 different colors", () => {
  expect(ZONE_COLOR_NAMES).toHaveLength(12);
  expect(new Set(Object.values(ZONE_COLORS)).size).toBe(12);
});

test("every zone color has a name to show", () => {
  expect(Object.keys(en.palette)).toEqual([...ZONE_COLOR_NAMES]);
});

test("accepts only the palette's colors", () => {
  expect(isZoneColor("teal")).toBe(true);
  expect(isZoneColor("red")).toBe(false);
  expect(isZoneColor("toString")).toBe(false);
});
