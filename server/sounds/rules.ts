import { SOUND_LIMITS } from "../../shared/sounds";

export type SoundFormat = "mp3" | "wav" | "ogg" | "m4a";

export const CONTENT_TYPES: Readonly<Record<SoundFormat, string>> = {
  mp3: "audio/mpeg",
  wav: "audio/wav",
  ogg: "audio/ogg",
  m4a: "audio/mp4",
};

export function readFormat(bytes: Uint8Array): SoundFormat | undefined {
  const text = (start: number, end: number) => String.fromCharCode(...bytes.subarray(start, end));
  if (text(0, 4) === "RIFF" && text(8, 12) === "WAVE") return "wav";
  if (text(0, 4) === "OggS") return "ogg";
  if (text(4, 8) === "ftyp") return "m4a";
  if (text(0, 3) === "ID3" || startsWithMp3Frame(bytes)) return "mp3";
  return undefined;
}

function startsWithMp3Frame([first = 0, second = 0]: Uint8Array): boolean {
  const isFrameSync = first === 0xff && (second & 0xe0) === 0xe0;
  const layer = (second >> 1) & 3;
  return isFrameSync && layer !== 0;
}

export function nameAfterFile(fileName: string): string {
  const whole = fileName.trim();
  const withoutExtension = whole.replace(/\.[a-z0-9]{1,5}$/i, "").trim();
  return (withoutExtension || whole).slice(0, SOUND_LIMITS.name);
}

export function readSoundName(value: unknown): string | undefined {
  if (typeof value !== "string") return undefined;
  const name = value.trim();
  return name.length > 0 && name.length <= SOUND_LIMITS.name ? name : undefined;
}
