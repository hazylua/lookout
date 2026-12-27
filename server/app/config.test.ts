import { expect, test } from "bun:test";

import { readConfig } from "./config";

const DEFAULTS = {
  host: "0.0.0.0",
  port: 7878,
  dataDir: "data",
  toolPaths: {},
  desktopKey: undefined,
};

test("has a default for every setting", () => {
  expect(readConfig({})).toEqual(DEFAULTS);
});

test("an empty variable counts as not set", () => {
  expect(readConfig({ HOST: "", PORT: " ", DATA_DIR: "", FFMPEG_PATH: "" })).toEqual(DEFAULTS);
});

test("reads every setting", () => {
  expect(
    readConfig({
      HOST: "127.0.0.1",
      PORT: "8080",
      DATA_DIR: "/srv/lookout",
      FFMPEG_PATH: "/opt/ffmpeg",
      FFPROBE_PATH: "/opt/ffprobe",
      DESKTOP_KEY: "key",
    }),
  ).toEqual({
    host: "127.0.0.1",
    port: 8080,
    dataDir: "/srv/lookout",
    toolPaths: { ffmpeg: "/opt/ffmpeg", ffprobe: "/opt/ffprobe" },
    desktopKey: "key",
  });
});

test("rejects a port that isn't one", () => {
  expect(() => readConfig({ PORT: "http" })).toThrow();
  expect(() => readConfig({ PORT: "70000" })).toThrow();
  expect(() => readConfig({ PORT: "-1" })).toThrow();
  expect(() => readConfig({ PORT: "80.5" })).toThrow();
});
