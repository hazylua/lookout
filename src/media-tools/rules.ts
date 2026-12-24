import { MEDIA_TOOL_NAMES, type MediaTool, type MediaToolName, type MediaTools } from "./types";

export type UnusableTool = Exclude<MediaTool, { state: "found" }> & { name: MediaToolName };

export function readVersion(name: MediaToolName, output: string): string | undefined {
  const [first, word, version] = output.trimStart().split(/\s+/, 3);
  return first === name && word === "version" && version ? version : undefined;
}

export function listUnusable(tools: MediaTools): UnusableTool[] {
  return MEDIA_TOOL_NAMES.flatMap((name) => {
    const tool = tools[name];
    return tool.state === "found" ? [] : [{ name, ...tool }];
  });
}
