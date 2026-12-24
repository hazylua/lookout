import { expect, test } from "bun:test";

import { detectMediaTools } from "./detect";

test("a program that isn't there is missing", async () => {
  const tools = await detectMediaTools({ ffmpeg: "/nowhere/ffmpeg", ffprobe: "/nowhere/ffprobe" });
  expect(tools).toEqual({
    ffmpeg: { state: "missing", configuredPath: "/nowhere/ffmpeg" },
    ffprobe: { state: "missing", configuredPath: "/nowhere/ffprobe" },
  });
});

test("another program in ffmpeg's place isn't taken for it", async () => {
  const { ffmpeg } = await detectMediaTools({ ffmpeg: process.execPath });
  expect(["exited", "unrecognized"]).toContain(ffmpeg.state);
});
