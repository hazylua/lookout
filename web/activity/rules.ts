import type { LiveFrame } from "../../shared/protocol";

const RISE_MS = 90;
const FLASH_MS = 450;
const SETTLED = 0.004;

export type Glow = { level: number; flash: number };
type Target = Glow & { target: number };

export class ZoneGlows {
  readonly #zones = new Map<number, Target>();

  receive(frame: LiveFrame) {
    if (frame.type === "levels") {
      const levels = new Map(frame.levels.map(({ zone, level }) => [zone, level]));
      for (const [zone, glow] of this.#zones) glow.target = levels.get(zone) ?? 0;
      for (const [zone, level] of levels) this.#find(zone).target = level;
    }
    if (frame.type === "trigger") {
      const glow = this.#find(frame.zone);
      glow.level = 1;
      glow.flash = 1;
    }
  }

  clear() {
    for (const glow of this.#zones.values()) glow.target = 0;
  }

  advance(elapsedMs: number): { glows: ReadonlyMap<number, Glow>; isSettled: boolean } {
    const step = 1 - Math.exp(-elapsedMs / RISE_MS);
    const fade = Math.exp(-elapsedMs / FLASH_MS);
    let isSettled = true;
    for (const glow of this.#zones.values()) {
      glow.level += (glow.target - glow.level) * step;
      glow.flash *= fade;
      if (glow.flash < SETTLED) glow.flash = 0;
      if (Math.abs(glow.target - glow.level) < SETTLED) glow.level = glow.target;
      else isSettled = false;
      if (glow.flash > 0) isSettled = false;
    }
    return { glows: this.#zones, isSettled };
  }

  #find(zone: number): Target {
    const known = this.#zones.get(zone);
    if (known !== undefined) return known;
    const added = { level: 0, flash: 0, target: 0 };
    this.#zones.set(zone, added);
    return added;
  }
}
