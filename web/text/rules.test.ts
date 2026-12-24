import { expect, test } from "bun:test";

import { fillIn, lookUp } from "./rules";

const messages = { streams: { title: "Streams", states: { live: "Live" } } };

test("finds a message by its path", () => {
  expect(lookUp(messages, "streams.title")).toBe("Streams");
  expect(lookUp(messages, "streams.states.live")).toBe("Live");
});

test("finds nothing for a group, a missing key or an inherited name", () => {
  expect(lookUp(messages, "streams.states")).toBeUndefined();
  expect(lookUp(messages, "streams.nope")).toBeUndefined();
  expect(lookUp(messages, "streams.title.length")).toBeUndefined();
  expect(lookUp(messages, "toString")).toBeUndefined();
});

test("fills in every value and leaves unknown placeholders", () => {
  expect(fillIn("{{name}}: {{code}}, {{name}}", { name: "ffmpeg", code: 1 })).toBe(
    "ffmpeg: 1, ffmpeg",
  );
  expect(fillIn("{{name}}", {})).toBe("{{name}}");
  expect(fillIn("{{name}}", { name: "$& {{name}}" })).toBe("$& {{name}}");
});
