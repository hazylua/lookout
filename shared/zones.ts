import type { ZoneColor } from "./palette";

export type Point = readonly [xFrom0To1: number, yFrom0To1: number];

export type Zone = {
  id: number;
  streamId: number;
  label: string;
  points: readonly Point[];
  color: ZoneColor;
  sensitivity: number;
  cooldown: number;
  enabled: boolean;
  tags: readonly string[];
  soundId: number | null;
};

export type ZoneFields = Omit<Zone, "id" | "streamId">;

export const ZONE_LIMITS = {
  perStream: 255,
  label: 60,
  points: 64,
  tags: 10,
  tag: 30,
  cooldown: 3600,
  sensitivity: 100,
} as const;

export const ZONE_DEFAULTS = {
  sensitivity: 50,
  cooldown: 10,
  enabled: true,
  tags: [],
  soundId: null,
} as const;

const SMALLEST_AREA = 0.0002;

export function isZoneShape(points: readonly Point[]): boolean {
  return (
    points.length >= 3 && points.length <= ZONE_LIMITS.points && polygonArea(points) > SMALLEST_AREA
  );
}

function polygonArea(points: readonly Point[]): number {
  const twice = points.reduce((sum, [x, y], index) => {
    const [nextX, nextY] = points[(index + 1) % points.length] ?? [x, y];
    return sum + x * nextY - nextX * y;
  }, 0);
  return Math.abs(twice) / 2;
}
