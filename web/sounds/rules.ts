import type { Zone } from "../../shared/zones";

export function listUsedSounds(zones: readonly Zone[]): Set<number> {
  return new Set(
    zones
      .filter((zone) => zone.enabled)
      .map((zone) => zone.soundId)
      .filter((sound) => sound !== null),
  );
}
