import type { Database } from "bun:sqlite";
import { mkdirSync } from "node:fs";
import { rm } from "node:fs/promises";
import { join } from "node:path";

import type { ApiErrorCode } from "../../shared/api";
import { type Sound, SOUND_LIMITS, type SoundUse } from "../../shared/sounds";
import { log } from "../shared/log";
import { CONTENT_TYPES, nameAfterFile, readFormat, readSoundName } from "./rules";
import {
  deleteSound,
  findSound,
  insertSound,
  listSounds,
  renameSound,
  type StoredSound,
} from "./store";

export type SoundResult = { ok: true; sound: Sound } | { ok: false; code: ApiErrorCode };
export type SoundFile = { file: Bun.BunFile; contentType: string };

type SoundsParts = {
  database: Database;
  dataDir: string;
  listUses: (soundId: number) => readonly SoundUse[];
  replaceInZones: (soundId: number, replacement: number | null) => void;
  onChange: () => void;
};

export type Sounds = ReturnType<typeof createSounds>;

export function createSounds({
  database,
  dataDir,
  listUses,
  replaceInZones,
  onChange,
}: SoundsParts) {
  const soundDir = join(dataDir, "sounds");
  mkdirSync(soundDir, { recursive: true });

  const describe = ({ id, name }: StoredSound): Sound => ({ id, name, usedBy: listUses(id) });

  function saved(id: number): SoundResult {
    const sound = findSound(database, id);
    if (sound === undefined) return { ok: false, code: "soundMissing" };
    onChange();
    return { ok: true, sound: describe(sound) };
  }

  return {
    has: (id: number) => findSound(database, id) !== undefined,

    list: () => listSounds(database).map(describe),

    async add(fileName: string, bytes: Uint8Array): Promise<SoundResult> {
      if (bytes.length > SOUND_LIMITS.bytes) return { ok: false, code: "soundSize" };
      const format = readFormat(bytes);
      if (format === undefined) return { ok: false, code: "soundFormat" };
      const name = nameAfterFile(fileName);
      if (name === "") return { ok: false, code: "nameLength" };
      const file = `${crypto.randomUUID()}.${format}`;
      await Bun.write(join(soundDir, file), bytes);
      return saved(insertSound(database, { name, file, format }));
    },

    rename(id: number, input: unknown): SoundResult {
      const name = readSoundName(input);
      if (name === undefined) return { ok: false, code: "nameLength" };
      renameSound(database, id, name);
      return saved(id);
    },

    async remove(id: number, replacement?: number | null): Promise<ApiErrorCode | undefined> {
      const sound = findSound(database, id);
      if (sound === undefined) return "soundMissing";
      if (replacement === undefined && listUses(id).length > 0) return "soundInUse";
      if (replacement === id) return "soundInUse";
      if (typeof replacement === "number" && findSound(database, replacement) === undefined) {
        return "soundMissing";
      }
      database.transaction(() => {
        replaceInZones(id, replacement ?? null);
        deleteSound(database, id);
      })();
      onChange();
      await rm(join(soundDir, sound.file), { force: true }).catch((error: unknown) => {
        log.warn("sound.fileNotDeleted", { file: sound.file, cause: String(error) });
      });
      return undefined;
    },

    open(id: number): SoundFile | undefined {
      const sound = findSound(database, id);
      return (
        sound && {
          file: Bun.file(join(soundDir, sound.file)),
          contentType: CONTENT_TYPES[sound.format],
        }
      );
    },
  };
}
