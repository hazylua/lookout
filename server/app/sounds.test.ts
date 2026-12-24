import { afterEach, expect, test } from "bun:test";
import { mkdtempSync, readdirSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

import type { SoundUse } from "../../shared/sounds";
import { migrate, openDatabase } from "../shared/database";
import { createSounds } from "../sounds";
import { MIGRATIONS } from "./migrations";

const BELL = new TextEncoder().encode("RIFF\0\0\0\0WAVEfmt ");
const PORCH: SoundUse = { zone: "Door", stream: "Porch" };

const folders: string[] = [];
afterEach(() => {
  for (const folder of folders.splice(0)) rmSync(folder, { recursive: true, force: true });
});

function open() {
  const dataDir = mkdtempSync(join(tmpdir(), "lookout-"));
  folders.push(dataDir);
  const database = openDatabase(":memory:");
  migrate(database, MIGRATIONS);
  const uses = new Map<number, SoundUse[]>();
  const replaced: [number, number | null][] = [];
  const sounds = createSounds({
    database,
    dataDir,
    listUses: (id) => uses.get(id) ?? [],
    replaceInZones: (id, replacement) => void replaced.push([id, replacement]),
    onChange: () => {},
  });
  return { sounds, uses, replaced, listFiles: () => readdirSync(join(dataDir, "sounds")) };
}

test("keeps an imported sound under its own name in a file of its own", async () => {
  const { sounds, listFiles } = open();
  expect(await sounds.add("../../Door bell.wav", BELL)).toMatchObject({
    ok: true,
    sound: { id: 1, name: "../../Door bell", usedBy: [] },
  });
  expect(listFiles()).toEqual([expect.stringMatching(/^[0-9a-f-]{36}\.wav$/)]);
  const stored = sounds.open(1);
  expect(stored?.contentType).toBe("audio/wav");
  expect(await stored?.file.bytes()).toEqual(BELL);
});

test("refuses a file that isn't a sound it knows", async () => {
  const { sounds, listFiles } = open();
  const page = new TextEncoder().encode("<!doctype html>");
  expect(await sounds.add("bell.mp3", page)).toEqual({ ok: false, code: "soundFormat" });
  expect(listFiles()).toEqual([]);
});

test("renames a sound", async () => {
  const { sounds } = open();
  await sounds.add("bell.wav", BELL);
  expect(sounds.rename(1, " Gate ")).toMatchObject({ ok: true, sound: { name: "Gate" } });
  expect(sounds.rename(1, "")).toEqual({ ok: false, code: "nameLength" });
  expect(sounds.rename(9, "Gate")).toEqual({ ok: false, code: "soundMissing" });
});

test("deletes a sound that no zone plays, with its file", async () => {
  const { sounds, listFiles } = open();
  await sounds.add("bell.wav", BELL);
  expect(await sounds.remove(1)).toBeUndefined();
  expect(sounds.list()).toEqual([]);
  expect(listFiles()).toEqual([]);
  expect(await sounds.remove(1)).toBe("soundMissing");
});

test("asks what zones play instead before it deletes a sound they use", async () => {
  const { sounds, uses, replaced } = open();
  await sounds.add("bell.wav", BELL);
  await sounds.add("gong.wav", BELL);
  uses.set(1, [PORCH]);
  expect(await sounds.remove(1)).toBe("soundInUse");
  expect(await sounds.remove(1, 1)).toBe("soundInUse");
  expect(await sounds.remove(1, 9)).toBe("soundMissing");
  expect(replaced).toEqual([]);
  expect(await sounds.remove(1, 2)).toBeUndefined();
  uses.set(2, [PORCH]);
  expect(await sounds.remove(2, null)).toBeUndefined();
  expect(replaced).toEqual([
    [1, 2],
    [2, null],
  ]);
});
