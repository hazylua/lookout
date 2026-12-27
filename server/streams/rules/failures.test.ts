import { expect, test } from "bun:test";

import { classifyFailure } from "./failures";
import { retryDelay } from "./retry";

test.each([
  ["rtsp://x: Server returned 401 Unauthorized (authorization failed)", "unauthorized"],
  ["[rtsp @ 0x1] method DESCRIBE failed: 404 Not Found", "notFound"],
  ["Connection to tcp://192.0.2.7:9?timeout=0 failed: Connection refused", "connectionRefused"],
  ["Failed to resolve hostname cam: Name or service not known", "unknownHost"],
  ["Connection to tcp://192.0.2.7:554 failed: Error number -138 occurred", "timedOut"],
  ["rtsp://x: Connection timed out", "timedOut"],
  ["rtsp://cam/Streaming/Channels/401: No route to host", "unreachable"],
  ["Stream map '0:v:0' matches no streams.", "noVideo"],
])("reads %p", (message, code) => {
  expect(classifyFailure(message)).toEqual({ code } as ReturnType<typeof classifyFailure>);
});

test("passes on the last line of a message it doesn't know", () => {
  expect(classifyFailure("first\n[mp4 @ 0x55] Something odd\n")).toEqual({
    code: "failed",
    detail: "Something odd",
  });
  expect(classifyFailure("")).toEqual({ code: "ended" });
});

test("waits longer after each failure, up to 30 seconds", () => {
  const delays = [1, 2, 3, 4, 5, 6, 60].map((failures) => retryDelay(failures, false) / 1000);
  expect(delays).toEqual([1, 2, 4, 8, 16, 30, 30]);
  expect(retryDelay(1, true)).toBe(300_000);
});
