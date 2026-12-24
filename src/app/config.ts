import { z } from "zod";

const optionalText = z
  .string()
  .trim()
  .optional()
  .transform((value) => value || undefined);

const environment = z.object({
  HOST: optionalText.pipe(z.string().default("0.0.0.0")),
  PORT: optionalText
    .transform((value) => (value === undefined ? 4870 : Number(value)))
    .pipe(z.number().int().min(0).max(65_535)),
  DATA_DIR: optionalText.pipe(z.string().default("data")),
  FFMPEG_PATH: optionalText,
  FFPROBE_PATH: optionalText,
});

export type Config = {
  host: string;
  port: number;
  dataDir: string;
  toolPaths: { ffmpeg?: string; ffprobe?: string };
};

export function readConfig(variables: Record<string, string | undefined>): Config {
  const values = environment.parse(variables);
  return {
    host: values.HOST,
    port: values.PORT,
    dataDir: values.DATA_DIR,
    toolPaths: {
      ...(values.FFMPEG_PATH === undefined ? {} : { ffmpeg: values.FFMPEG_PATH }),
      ...(values.FFPROBE_PATH === undefined ? {} : { ffprobe: values.FFPROBE_PATH }),
    },
  };
}
