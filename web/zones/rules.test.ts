import { expect, test } from "bun:test";

import { ZONE_COLOR_NAMES } from "../../shared/palette";
import type { Point } from "../../shared/zones";
import {
  addTags,
  drawRectangle,
  findEdgeMiddles,
  findHighestPoint,
  insertPoint,
  movePoint,
  moveShapeInsidePicture,
  pickColor,
  pickLabel,
  removePoint,
} from "./rules";

const SQUARE: Point[] = [
  [0.25, 0.25],
  [0.75, 0.25],
  [0.75, 0.75],
  [0.25, 0.75],
];

test("moves a shape and stops it at the picture's edge without bending it", () => {
  expect(moveShapeInsidePicture(SQUARE, [0.125, -0.125])[0]).toEqual([0.375, 0.125]);
  expect(moveShapeInsidePicture(SQUARE, [9, -9])).toEqual([
    [0.5, 0],
    [1, 0],
    [1, 0.5],
    [0.5, 0.5],
  ]);
});

test("moves, adds and removes a point", () => {
  expect(movePoint(SQUARE, 1, [1.5, -1])[1]).toEqual([1, 0]);
  expect(insertPoint(SQUARE, 1, [0.5, 0])).toHaveLength(5);
  expect(insertPoint(SQUARE, 1, [0.5, 0])[1]).toEqual([0.5, 0]);
  const triangle = removePoint(SQUARE, 0);
  expect(triangle).toHaveLength(3);
  expect(removePoint(triangle, 0)).toBe(triangle);
});

test("draws a rectangle from any corner to the opposite one", () => {
  expect(drawRectangle([0.75, 0.25], [0.25, 0.75])).toEqual(SQUARE);
  expect(drawRectangle([0.5, 0.5], [2, -1])[1]).toEqual([1, 0]);
});

test("finds the middles of the edges, the last one back to the start", () => {
  expect(findEdgeMiddles(SQUARE)).toEqual([
    [0.5, 0.25],
    [0.75, 0.5],
    [0.5, 0.75],
    [0.25, 0.5],
  ]);
});

test("names a zone at its highest point", () => {
  expect(findHighestPoint(SQUARE.toReversed())).toEqual([0.25, 0.25]);
});

const write = (number: number) => `Zone ${number}`;

test("picks the least used color and a free name", () => {
  const [first = "coral", second = "orange"] = ZONE_COLOR_NAMES;
  expect(pickColor([])).toBe(first);
  expect(pickColor([first])).toBe(second);
  expect(pickColor([...ZONE_COLOR_NAMES, first])).toBe(second);
  expect(pickLabel([], write)).toBe("Zone 1");
  expect(pickLabel(["Zone 2"], write)).toBe("Zone 3");
});

test("adds tags once, whatever their case", () => {
  expect(addTags(["people"], "People, cats,, cats ")).toEqual(["people", "cats"]);
  const tags = ["people"];
  expect(addTags(tags, " , ")).toBe(tags);
  expect(addTags([], "abcdefghijklmnopqrstuvwxyz0123456789")).toEqual([
    "abcdefghijklmnopqrstuvwxyz0123",
  ]);
});
