import { expect, test } from "bun:test";

import type { Point } from "../../../shared/zones";
import { type Grid, rasterize } from "./mask";

const GRID: Grid = { width: 8, height: 4 };

function draw(points: readonly Point[], grid = GRID): string[] {
  const inside = new Set(rasterize(points, grid));
  return Array.from({ length: grid.height }, (_, row) =>
    Array.from({ length: grid.width }, (_unused, column) =>
      inside.has(row * grid.width + column) ? "#" : ".",
    ).join(""),
  );
}

test("covers the pixels whose middle is inside", () => {
  const rectangle: Point[] = [
    [0.25, 0.25],
    [0.75, 0.25],
    [0.75, 0.75],
    [0.25, 0.75],
  ];
  expect(draw(rectangle)).toEqual(["........", "..####..", "..####..", "........"]);
  expect(draw(rectangle.toReversed())).toEqual(draw(rectangle));
});

test("covers the whole picture, edges included", () => {
  const all: Point[] = [
    [0, 0],
    [1, 0],
    [1, 1],
    [0, 1],
  ];
  expect(rasterize(all, GRID)).toHaveLength(32);
});

test("leaves the notch of a concave shape out", () => {
  const notched: Point[] = [
    [0, 0],
    [1, 0],
    [1, 1],
    [0.75, 1],
    [0.75, 0.5],
    [0.25, 0.5],
    [0.25, 1],
    [0, 1],
  ];
  expect(draw(notched)).toEqual(["########", "########", "##....##", "##....##"]);
});

test("where two parts of a shape overlap, the overlap is outside, as on screen", () => {
  const overlapping: Point[] = [
    [0, 0],
    [0.75, 0],
    [0.75, 1],
    [0.25, 1],
    [0.25, 0],
    [1, 0],
    [1, 1],
    [0, 1],
  ];
  expect(draw(overlapping)[0]).toBe("##....##");
});

test("a zone too thin for any middle still has pixels", () => {
  const thin: Point[] = [
    [0.1, 0.01],
    [0.9, 0.01],
    [0.9, 0.02],
  ];
  expect(rasterize(thin, GRID).length).toBeGreaterThan(0);
});
