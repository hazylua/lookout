import { expect, test } from "bun:test";

import { TOOL_ICON } from "./tool-icon";

test("the sidebar's icon is the one in icon.svg", async () => {
  const svg = await Bun.file(new URL("./icon.svg", import.meta.url)).text();
  const paths = Array.from(svg.matchAll(/ d="([^"]+)"/g), ([, d]) => d);
  expect(paths).toEqual([TOOL_ICON.ground, TOOL_ICON.figure]);
});
