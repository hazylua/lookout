import type { ApiErrorCode } from "../../shared/api";
import { isZoneColor } from "../../shared/palette";
import {
  isZoneShape,
  type Point,
  ZONE_DEFAULTS,
  ZONE_LIMITS,
  type ZoneFields,
} from "../../shared/zones";

export type ReadZone<T> = { ok: true; fields: T } | { ok: false; code: ApiErrorCode };

type Fields = Readonly<Record<string, unknown>>;

export function readNewZone(fields: Fields): ReadZone<ZoneFields> {
  const read = readZoneChanges(fields);
  if (!read.ok) return read;
  const { label, points, color, ...rest } = read.fields;
  if (label === undefined) return { ok: false, code: "nameLength" };
  if (points === undefined) return { ok: false, code: "zoneShape" };
  if (color === undefined) return { ok: false, code: "zoneSettings" };
  return { ok: true, fields: { ...ZONE_DEFAULTS, ...rest, label, points, color } };
}

export function readZoneChanges(fields: Fields): ReadZone<Partial<ZoneFields>> {
  const changes: { -readonly [K in keyof ZoneFields]?: ZoneFields[K] } = {};
  if (fields["label"] !== undefined) {
    const label = readText(fields["label"], ZONE_LIMITS.label);
    if (label === undefined) return { ok: false, code: "nameLength" };
    changes.label = label;
  }
  if (fields["points"] !== undefined) {
    const points = readPoints(fields["points"]);
    if (points === undefined) return { ok: false, code: "zoneShape" };
    changes.points = points;
  }
  const { color, sensitivity, cooldown, enabled, tags, soundId } = fields;
  const refused = { ok: false, code: "zoneSettings" } as const;
  if (color !== undefined) {
    if (typeof color !== "string" || !isZoneColor(color)) return refused;
    changes.color = color;
  }
  if (sensitivity !== undefined) {
    if (!isWholeUpTo(sensitivity, ZONE_LIMITS.sensitivity)) return refused;
    changes.sensitivity = sensitivity;
  }
  if (cooldown !== undefined) {
    if (!isWholeUpTo(cooldown, ZONE_LIMITS.cooldown)) return refused;
    changes.cooldown = cooldown;
  }
  if (enabled !== undefined) {
    if (typeof enabled !== "boolean") return refused;
    changes.enabled = enabled;
  }
  if (soundId !== undefined) {
    if (soundId !== null && !isWholeUpTo(soundId, Number.MAX_SAFE_INTEGER)) return refused;
    changes.soundId = soundId;
  }
  if (tags !== undefined) {
    const read = readTags(tags);
    if (read === undefined) return refused;
    changes.tags = read;
  }
  return { ok: true, fields: changes };
}

function readText(value: unknown, longest: number): string | undefined {
  if (typeof value !== "string") return undefined;
  const text = value.trim();
  return text.length > 0 && text.length <= longest ? text : undefined;
}

function isWholeUpTo(value: unknown, most: number): value is number {
  return typeof value === "number" && Number.isInteger(value) && value >= 0 && value <= most;
}

function readPoints(value: unknown): Point[] | undefined {
  if (!Array.isArray(value)) return undefined;
  const points = value.map(readPoint).filter((point) => point !== undefined);
  return points.length === value.length && isZoneShape(points) ? points : undefined;
}

function readPoint(value: unknown): Point | undefined {
  if (!Array.isArray(value) || value.length !== 2) return undefined;
  const [x, y] = value.map((part) => (isShare(part) ? Math.round(part * 1e5) / 1e5 : undefined));
  return x === undefined || y === undefined ? undefined : [x, y];
}

function isShare(value: unknown): value is number {
  return typeof value === "number" && value >= 0 && value <= 1;
}

function readTags(value: unknown): string[] | undefined {
  if (!Array.isArray(value) || value.length > ZONE_LIMITS.tags) return undefined;
  const tags = value
    .map((tag) => readText(tag, ZONE_LIMITS.tag))
    .filter((tag) => tag !== undefined);
  if (tags.length !== value.length) return undefined;
  const seen = new Set<string>();
  return tags.filter((tag) => {
    const name = tag.toLowerCase();
    return !seen.has(name) && seen.add(name);
  });
}
