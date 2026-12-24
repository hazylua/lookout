import type { MediaToolName } from "../../shared/media-tools";

export function readVersion(name: MediaToolName, output: string): string | undefined {
  const [first, word, version] = output.trimStart().split(/\s+/, 3);
  return first === name && word === "version" && version ? version : undefined;
}
