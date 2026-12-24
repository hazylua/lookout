import { expect, test } from "bun:test";

import { listUnusable } from "./media-tools";

test("lists only the tools that can't be used", () => {
  const found = { state: "found", version: "7.1" } as const;
  expect(listUnusable({ ffmpeg: found, ffprobe: found })).toEqual([]);
  expect(listUnusable({ ffmpeg: found, ffprobe: { state: "missing" } })).toEqual([
    { name: "ffprobe", state: "missing" },
  ]);
});
