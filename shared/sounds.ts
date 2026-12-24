export type SoundUse = { zone: string; stream: string };

export type Sound = { id: number; name: string; usedBy: readonly SoundUse[] };

export const SOUND_LIMITS = { name: 80, bytes: 20 * 1024 * 1024 } as const;

export const NO_SOUND = "none";
