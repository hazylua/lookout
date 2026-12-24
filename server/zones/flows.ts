import type { Database } from "bun:sqlite";

import type { ApiErrorCode } from "../../shared/api";
import { type Zone, ZONE_LIMITS } from "../../shared/zones";
import { readNewZone, readZoneChanges } from "./rules";
import {
  countZones,
  deleteZone,
  findZone,
  insertZone,
  listTags,
  listZones,
  updateZone,
} from "./store";

export type ZoneResult = { ok: true; zone: Zone } | { ok: false; code: ApiErrorCode };

type ZonesParts = {
  database: Database;
  hasStream: (id: number) => boolean;
  onChange: (streamId: number) => void;
};

export type Zones = ReturnType<typeof createZones>;

export function createZones({ database, hasStream, onChange }: ZonesParts) {
  function saved(id: number): ZoneResult {
    const zone = findZone(database, id);
    if (zone === undefined) return { ok: false, code: "zoneMissing" };
    onChange(zone.streamId);
    return { ok: true, zone };
  }

  return {
    list: (streamId?: number) => listZones(database, streamId),
    tags: () => listTags(database),

    add(streamId: number, input: Readonly<Record<string, unknown>>): ZoneResult {
      if (!hasStream(streamId)) return { ok: false, code: "missing" };
      const read = readNewZone(input);
      if (!read.ok) return read;
      if (countZones(database, streamId) >= ZONE_LIMITS.perStream) {
        return { ok: false, code: "zoneCount" };
      }
      return saved(insertZone(database, streamId, read.fields));
    },

    edit(id: number, input: Readonly<Record<string, unknown>>): ZoneResult {
      const zone = findZone(database, id);
      if (zone === undefined) return { ok: false, code: "zoneMissing" };
      const read = readZoneChanges(input);
      if (!read.ok) return read;
      updateZone(database, id, { ...zone, ...read.fields });
      return saved(id);
    },

    remove(id: number): boolean {
      const zone = findZone(database, id);
      if (zone === undefined) return false;
      deleteZone(database, id);
      onChange(zone.streamId);
      return true;
    },
  };
}
