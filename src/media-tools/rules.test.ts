import { expect, test } from "bun:test";

import { listUnusable, readVersion } from "./rules";

test("reads release, distribution and Windows build versions", () => {
  expect(readVersion("ffmpeg", "ffmpeg version 7.1 Copyright (c) 2000-2024")).toBe("7.1");
  expect(readVersion("ffprobe", "ffprobe version 6.1.1-3ubuntu5 Copyright (c) 2007")).toBe(
    "6.1.1-3ubuntu5",
  );
  expect(readVersion("ffmpeg", "ffmpeg version 8.0-full_build-www.gyan.dev Copyright")).toBe(
    "8.0-full_build-www.gyan.dev",
  );
});

test("reads no version from another program's output", () => {
  expect(readVersion("ffmpeg", "")).toBeUndefined();
  expect(readVersion("ffmpeg", "ffmpeg version")).toBeUndefined();
  expect(readVersion("ffmpeg", "ffprobe version 7.1")).toBeUndefined();
  expect(readVersion("ffmpeg", "usage: ffmpeg [options]")).toBeUndefined();
});

test("lists only the tools that can't be used", () => {
  const found = { state: "found", version: "7.1" } as const;
  expect(listUnusable({ ffmpeg: found, ffprobe: found })).toEqual([]);
  expect(listUnusable({ ffmpeg: found, ffprobe: { state: "missing" } })).toEqual([
    { name: "ffprobe", state: "missing" },
  ]);
});
