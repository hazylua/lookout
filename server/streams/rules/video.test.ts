import { describe, expect, test } from "bun:test";

import { FrameReader } from "./frames";
import {
  detectionFps,
  detectionSize,
  isFastEnoughToDetect,
  readProbe,
  timeoutOption,
} from "./video";

const H264 = {
  codec_name: "h264",
  pix_fmt: "yuv420p",
  width: 1920,
  height: 1080,
  sample_aspect_ratio: "1:1",
  avg_frame_rate: "25/1",
};

function probe(changes: Partial<Record<keyof typeof H264 | "r_frame_rate", unknown>> = {}) {
  return readProbe(JSON.stringify({ streams: [{ ...H264, ...changes }] }));
}

describe("readProbe", () => {
  test("reads a stream that browsers can play as it is", () => {
    expect(probe()).toEqual({
      codec: "h264",
      width: 1920,
      height: 1080,
      fps: 25,
      converted: false,
    });
  });

  test("marks what has to be converted", () => {
    expect(probe({ codec_name: "hevc" })).toMatchObject({ converted: true });
    expect(probe({ pix_fmt: "yuv420p10le" })).toMatchObject({ converted: true });
    expect(probe({ pix_fmt: "yuvj420p" })).toMatchObject({ converted: false });
  });

  test("uses the shape the picture is shown in", () => {
    const wide = probe({ width: 704, height: 480, sample_aspect_ratio: "40:33" });
    expect(wide).toMatchObject({ width: 853, height: 480 });
    expect(probe({ sample_aspect_ratio: "0:1" })).toMatchObject({ width: 1920 });
  });

  test("leaves out a frame rate the camera didn't give", () => {
    expect(probe({ avg_frame_rate: "0/0", r_frame_rate: "90000/1" })).toMatchObject({ fps: null });
    expect(probe({ avg_frame_rate: "0/0", r_frame_rate: "30000/1001" })).toMatchObject({
      fps: 29.97,
    });
  });

  test("reports a stream without a usable picture", () => {
    expect(readProbe('{"streams":[]}')).toEqual({ code: "noVideo" });
    expect(readProbe("")).toEqual({ code: "noVideo" });
    expect(probe({ codec_name: "none" })).toEqual({ code: "unsupportedCodec" });
    expect(probe({ width: 0, height: 0 })).toEqual({ code: "timedOut" });
  });
});

test.each([
  [1920, 1080, 640, 360],
  [1080, 1920, 360, 640],
  [853, 480, 640, 360],
  [352, 240, 352, 240],
  [2560, 1920, 640, 480],
])("detection reads %dx%d at %dx%d", (width, height, smallWidth, smallHeight) => {
  expect(detectionSize({ width, height })).toEqual({ width: smallWidth, height: smallHeight });
});

test("detection reads the small stream only when it's fast enough", () => {
  expect(isFastEnoughToDetect(15, 15)).toBe(true);
  expect(isFastEnoughToDetect(3, 10)).toBe(false);
  expect(isFastEnoughToDetect(5, 5)).toBe(true);
  expect(isFastEnoughToDetect(null, 15)).toBe(false);
});

test("detection never asks for more frames than the camera sends", () => {
  expect([null, 25, 15, 10, 0.5].map(detectionFps)).toEqual([15, 15, 15, 10, 1]);
});

test("names the timeout as each ffmpeg does", () => {
  expect(timeoutOption("4.4.2-0ubuntu0.22.04.1")).toBe("-stimeout");
  for (const version of ["6.1.1-3ubuntu5", "n7.1", "2026-12-01-git-abc", undefined]) {
    expect(timeoutOption(version)).toBe("-timeout");
  }
});

test("cuts chunks of any length into frames", () => {
  const frames: number[][] = [];
  const reader = new FrameReader({ width: 2, height: 2 }, (frame) => frames.push([...frame]));
  reader.push(Uint8Array.of(1, 2, 3, 4));
  reader.push(Uint8Array.of(5, 6, 7, 8, 9, 10, 11, 12, 13));
  expect(frames).toEqual([
    [1, 2, 3, 4, 5, 6],
    [7, 8, 9, 10, 11, 12],
  ]);
  reader.reset();
  reader.push(Uint8Array.of(1, 1, 1, 1, 1, 1));
  expect(frames.at(-1)).toEqual([1, 1, 1, 1, 1, 1]);
});
