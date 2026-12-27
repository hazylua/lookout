import type { MediaToolPaths } from "../media-tools";

export type Config = {
  host: string;
  port: number;
  dataDir: string;
  toolPaths: MediaToolPaths;
  desktopKey: string | undefined;
};

type Variables = Readonly<Record<string, string | undefined>>;

export function readConfig(variables: Variables): Config {
  const read = (name: string) => variables[name]?.trim() || undefined;
  const ffmpeg = read("FFMPEG_PATH");
  const ffprobe = read("FFPROBE_PATH");
  return {
    host: read("HOST") ?? "0.0.0.0",
    port: parsePort(read("PORT") ?? "7878"),
    dataDir: read("DATA_DIR") ?? "data",
    toolPaths: {
      ...(ffmpeg === undefined ? {} : { ffmpeg }),
      ...(ffprobe === undefined ? {} : { ffprobe }),
    },
    desktopKey: read("DESKTOP_KEY"),
  };
}

function parsePort(text: string): number {
  const port = Number(text);
  if (!/^\d+$/.test(text) || port > 65_535) {
    throw new Error(`PORT must be a whole number from 0 to 65535, not "${text}"`);
  }
  return port;
}
