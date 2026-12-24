import { expect, test } from "bun:test";

import { nameAfterFile, readFormat, readSoundName } from "./rules";

const bytes = (text: string) => Uint8Array.from(text, (letter) => letter.charCodeAt(0));

test.each([
  ["RIFF\x24\x00\x00\x00WAVEfmt ", "wav"],
  ["OggS\x00\x02", "ogg"],
  ["\x00\x00\x00\x20ftypM4A ", "m4a"],
  ["ID3\x04\x00", "mp3"],
  ["\xff\xfb\x90\x64", "mp3"],
  ["\xff\xf1\x50\x80", undefined],
  ["RIFF\x24\x00\x00\x00AVI LIST", undefined],
  ["<!doctype html>", undefined],
  ["", undefined],
] as const)("knows what %j is by its first bytes", (start, format) => {
  expect(readFormat(bytes(start))).toBe(format as never);
});

test("names a sound after its file, without the extension", () => {
  expect(nameAfterFile("Door bell.mp3")).toBe("Door bell");
  expect(nameAfterFile("v1.2 beep.wav")).toBe("v1.2 beep");
  expect(nameAfterFile("bell")).toBe("bell");
  expect(nameAfterFile(".mp3")).toBe(".mp3");
  expect(nameAfterFile(`${"a".repeat(100)}.ogg`)).toBe("a".repeat(80));
});

test("trims a name and refuses an empty or too long one", () => {
  expect(readSoundName("  Bell ")).toBe("Bell");
  expect(readSoundName("  ")).toBeUndefined();
  expect(readSoundName("a".repeat(81))).toBeUndefined();
  expect(readSoundName(3)).toBeUndefined();
});
