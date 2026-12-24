import { ZONE_COLOR_NAMES, type ZoneColor } from "../../shared/palette";
import { type Point, ZONE_LIMITS } from "../../shared/zones";

export function clampPoint([x, y]: Point): Point {
  return [clamp(x, 0, 1), clamp(y, 0, 1)];
}

function clamp(value: number, least: number, most: number): number {
  return Math.min(most, Math.max(least, value));
}

export function moveShapeInsidePicture(points: readonly Point[], [dx, dy]: Point): Point[] {
  const xs = points.map(([x]) => x);
  const ys = points.map(([, y]) => y);
  const across = clamp(dx, -Math.min(...xs), 1 - Math.max(...xs));
  const down = clamp(dy, -Math.min(...ys), 1 - Math.max(...ys));
  return points.map(([x, y]) => [x + across, y + down]);
}

export function movePoint(points: readonly Point[], index: number, point: Point): Point[] {
  return points.with(index, clampPoint(point));
}

export function insertPoint(points: readonly Point[], index: number, point: Point): Point[] {
  return points.toSpliced(index, 0, clampPoint(point));
}

export function removePoint(points: readonly Point[], index: number): readonly Point[] {
  return points.length > 3 ? points.toSpliced(index, 1) : points;
}

export function drawRectangle([ax, ay]: Point, [bx, by]: Point): Point[] {
  const [left, right] = [Math.min(ax, bx), Math.max(ax, bx)];
  const [top, bottom] = [Math.min(ay, by), Math.max(ay, by)];
  return [
    [left, top],
    [right, top],
    [right, bottom],
    [left, bottom],
  ].map(([x = 0, y = 0]) => clampPoint([x, y]));
}

export function findEdgeMiddles(points: readonly Point[]): Point[] {
  return points.map(([x, y], index) => {
    const [nextX, nextY] = points[(index + 1) % points.length] ?? [x, y];
    return [(x + nextX) / 2, (y + nextY) / 2];
  });
}

export function findHighestPoint(points: readonly Point[]): Point {
  return points.toSorted(([ax, ay], [bx, by]) => ay - by || ax - bx)[0] ?? [0, 0];
}

export function pickColor(used: readonly ZoneColor[]): ZoneColor {
  const times = (color: ZoneColor) => used.filter((other) => other === color).length;
  return ZONE_COLOR_NAMES.toSorted((a, b) => times(a) - times(b))[0] ?? "coral";
}

export function pickLabel(used: readonly string[], write: (number: number) => string): string {
  let number = used.length + 1;
  while (used.includes(write(number))) number += 1;
  return write(number);
}

export function addTags(tags: readonly string[], text: string): readonly string[] {
  const names = new Set(tags.map((tag) => tag.toLowerCase()));
  const added = text
    .split(",")
    .map((tag) => tag.trim().slice(0, ZONE_LIMITS.tag))
    .filter((tag) => tag !== "" && !names.has(tag.toLowerCase()) && names.add(tag.toLowerCase()));
  return added.length === 0 ? tags : [...tags, ...added].slice(0, ZONE_LIMITS.tags);
}
