export type Sensitivity = {
  pixelThreshold: number;
  neededShare: number;
  chargeSeconds: number;
  isSmoothed: boolean;
};

export type Charge = { level: number; quietUntil: number };

const DECAY_SECONDS = 1.2;
const FASTEST_AT = 5;
const SHORTEST_PAUSE_MS = 1000;
const LOWEST_SHOWN_LEVEL = 1 / 512;
const SMOOTHED_BELOW = 75;

export const NO_CHARGE: Charge = { level: 0, quietUntil: 0 };

export function readSensitivity(sensitivity: number): Sensitivity {
  const between = (least: number, most: number) => least * (most / least) ** (sensitivity / 100);
  return {
    pixelThreshold: between(40, 6),
    neededShare: between(0.2, 0.002),
    chargeSeconds: between(2.5, 0.5),
    isSmoothed: sensitivity < SMOOTHED_BELOW,
  };
}

type Movement = { share: number; seconds: number; now: number; cooldown: number };

export function charge(
  { level, quietUntil }: Charge,
  { neededShare, chargeSeconds }: Sensitivity,
  { share, seconds, now, cooldown }: Movement,
): Charge & { triggers: boolean } {
  const strength = share / neededShare;
  if (strength < 1 || now < quietUntil) {
    const decayed = level * Math.exp(-seconds / DECAY_SECONDS);
    return { level: decayed < LOWEST_SHOWN_LEVEL ? 0 : decayed, quietUntil, triggers: false };
  }
  const speed = Math.min(strength, FASTEST_AT) ** 0.7 / chargeSeconds;
  const charged = level + speed * seconds;
  if (charged < 1) return { level: charged, quietUntil, triggers: false };
  const pause = Math.max(SHORTEST_PAUSE_MS, cooldown * 1000);
  return { level: 1, quietUntil: now + pause, triggers: true };
}
