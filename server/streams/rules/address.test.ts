import { describe, expect, test } from "bun:test";

import { guessSmallerStream, maskAddress, maskSecrets, parseAddress } from "./address";

const RECORDER = "rtsp://admin:hunter22@192.0.2.7:554/cam/realmonitor?channel=7&subtype=0";

describe("parseAddress", () => {
  test.each([
    ["rtsp://192.0.2.7/stream1", "rtsp://192.0.2.7/stream1"],
    ["  RTSP://cam.local:8554/a?b=c  ", "rtsp://cam.local:8554/a?b=c"],
    ["rtsps://[2001:db8::1]:322/live", "rtsps://[2001:db8::1]:322/live"],
    [RECORDER, RECORDER],
    ["rtsp://admin:a#b/c?d@192.0.2.7:554/x", "rtsp://admin:a%23b%2Fc%3Fd@192.0.2.7:554/x"],
    ["rtsp://admin:p@ss@192.0.2.7/x", "rtsp://admin:p%40ss@192.0.2.7/x"],
    ["rtsp://admin:a%23b@192.0.2.7/x", "rtsp://admin:a%23b@192.0.2.7/x"],
    ["rtsp://admin:100%@192.0.2.7/x", "rtsp://admin:100%25@192.0.2.7/x"],
    ["rtsp://192.0.2.7/user@home", "rtsp://192.0.2.7/user@home"],
  ])("takes %s", (text, address) => {
    expect(parseAddress(text)).toEqual({ ok: true, address });
  });

  test.each([
    "",
    "192.0.2.7/stream1",
    "http://192.0.2.7/stream1",
    "rtsp://",
    "rtsp:///stream1",
    "rtsp://cam:99999/x",
    "rtsp://cam /x",
    "rtsp://-i@/x",
  ])("refuses %p", (text) => {
    expect(parseAddress(text)).toEqual({ ok: false, reason: "address" });
  });

  test("puts the stored password back when only the rest was edited", () => {
    const edited = maskAddress(RECORDER).replace("channel=7", "channel=8");
    expect(parseAddress(edited, RECORDER)).toEqual({
      ok: true,
      address: RECORDER.replace("channel=7", "channel=8"),
    });
    expect(parseAddress(maskAddress(RECORDER), RECORDER)).toEqual({ ok: true, address: RECORDER });
  });

  test("never sends the stored password to another host", () => {
    const edited = maskAddress(RECORDER).replace("192.0.2.7", "198.51.100.9");
    expect(parseAddress(edited, RECORDER)).toEqual({ ok: false, reason: "addressMasked" });
    expect(parseAddress(maskAddress(RECORDER))).toEqual({ ok: false, reason: "addressMasked" });
  });
});

describe("masking", () => {
  test.each([
    [RECORDER, "rtsp://•••:•••@192.0.2.7:554/cam/realmonitor?channel=7&subtype=0"],
    ["rtsp://192.0.2.7/stream1", "rtsp://192.0.2.7/stream1"],
    ["rtsp://token@192.0.2.7/x", "rtsp://•••@192.0.2.7/x"],
    [
      "rtsp://192.0.2.7/user=admin_password=abcd_channel=1",
      "rtsp://192.0.2.7/user=•••_password=•••_channel=1",
    ],
    ["rtsp://192.0.2.7/x?pwd=abcd&n=1", "rtsp://192.0.2.7/x?pwd=•••&n=1"],
  ])("masks %s", (address, masked) => {
    expect(maskAddress(address)).toBe(masked);
  });

  test("masks an address and a password inside ffmpeg's messages", () => {
    const address = "rtsp://admin:a%23bcd@192.0.2.7/x";
    const message = `[in#0] Error opening ${address}: refused for a#bcd`;
    expect(maskSecrets(message, address)).toBe(
      "[in#0] Error opening rtsp://•••:•••@192.0.2.7/x: refused for •••",
    );
  });
});

test.each([
  [RECORDER, RECORDER.replace("subtype=0", "subtype=1")],
  ["rtsp://cam/Streaming/Channels/101", "rtsp://cam/Streaming/Channels/102"],
  ["rtsp://cam/h264/ch1/main/av_stream", "rtsp://cam/h264/ch1/sub/av_stream"],
  ["rtsp://cam/stream1", "rtsp://cam/stream2"],
  ["rtsp://cam/live", undefined],
  ["rtsp://cam/x?subtype=01", undefined],
])("the smaller stream of %s", (address, smaller) => {
  expect(guessSmallerStream(address)).toBe(smaller);
});
