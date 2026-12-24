import type { Point } from "../../../shared/zones";

export type Grid = { width: number; height: number };

export function rasterize(points: readonly Point[], grid: Grid): Uint32Array {
  const inside: number[] = [];
  for (let row = 0; row < grid.height; row++) {
    const crossings = findCrossings(points, (row + 0.5) / grid.height);
    for (let pair = 0; pair + 1 < crossings.length; pair += 2) {
      const from = Math.ceil((crossings[pair] as number) * grid.width - 0.5);
      const to = Math.ceil((crossings[pair + 1] as number) * grid.width - 0.5);
      for (let column = Math.max(0, from); column < Math.min(grid.width, to); column++) {
        inside.push(row * grid.width + column);
      }
    }
  }
  return Uint32Array.from(inside.length > 0 ? inside : coverCorners(points, grid));
}

function findCrossings(points: readonly Point[], y: number): number[] {
  return points
    .flatMap(([ax, ay], index) => {
      const [bx, by] = points[(index + 1) % points.length] ?? [ax, ay];
      return ay <= y === by <= y ? [] : [ax + ((y - ay) / (by - ay)) * (bx - ax)];
    })
    .toSorted((a, b) => a - b);
}

function findCell(share: number, cells: number): number {
  return Math.min(cells - 1, Math.floor(share * cells));
}

function coverCorners(points: readonly Point[], { width, height }: Grid): Set<number> {
  return new Set(points.map(([x, y]) => findCell(y, height) * width + findCell(x, width)));
}
