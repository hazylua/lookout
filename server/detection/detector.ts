import type { Zone } from "../../shared/zones";
import { Background } from "./rules/background";
import { charge, type Charge, NO_CHARGE, readSensitivity, type Sensitivity } from "./rules/charge";
import { type Grid, rasterize } from "./rules/mask";

const LONGEST_STEP_SECONDS = 0.5;

type WatchedZone = { zone: Zone; pixels: Uint32Array; sensitivity: Sensitivity; charge: Charge };

export type Reading = {
  zone: Zone;
  level: number;
  movingShare: number;
  neededShare: number;
  triggers: boolean;
};

export class Detector {
  readonly #background: Background;
  #zones: WatchedZone[] = [];
  #lastTime: number | undefined;

  constructor(
    readonly size: Grid,
    zones: readonly Zone[],
  ) {
    this.#background = new Background(size);
    this.watch(zones);
  }

  watch(zones: readonly Zone[]) {
    const charges = new Map(this.#zones.map(({ zone, charge: kept }) => [zone.id, kept]));
    this.#zones = zones
      .filter((zone) => zone.enabled)
      .map((zone) => ({
        zone,
        pixels: rasterize(zone.points, this.#background.grid),
        sensitivity: readSensitivity(zone.sensitivity),
        charge: charges.get(zone.id) ?? NO_CHARGE,
      }));
  }

  read(luma: Uint8Array, time: number): Reading[] {
    const seconds = Math.min(LONGEST_STEP_SECONDS, (time - (this.#lastTime ?? time)) / 1000);
    this.#lastTime = time;
    if (this.#zones.length === 0) return [];
    const differences = this.#background.compare(luma, time);
    return this.#zones.map((watched) => {
      const { zone, pixels, sensitivity } = watched;
      const { pixelThreshold, neededShare, isSmoothed } = sensitivity;
      const movingShare =
        differences === undefined
          ? 0
          : countAbove(
              isSmoothed ? differences.smooth() : differences.sharp,
              pixels,
              pixelThreshold,
            ) / pixels.length;
      const { triggers, ...next } = charge(watched.charge, sensitivity, {
        share: movingShare,
        seconds: Math.max(0, seconds),
        now: time,
        cooldown: zone.cooldown,
      });
      watched.charge = next;
      return { zone, level: next.level, movingShare, neededShare, triggers };
    });
  }
}

function countAbove(differences: Float32Array, pixels: Uint32Array, threshold: number): number {
  let count = 0;
  for (const pixel of pixels) {
    const difference = differences[pixel] as number;
    if (difference > threshold || difference < -threshold) count++;
  }
  return count;
}
