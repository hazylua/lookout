import { expect, test } from "bun:test";

import {
  isFromThisSite,
  isLocalHost,
  SESSION_LIFETIME_MS,
  shouldExtendSession,
  signInBlockedUntil,
} from "./rules";

const MINUTE = 60_000;
const NOW = 1_800_000_000_000;

function failures(count: number, address: (index: number) => string) {
  return Array.from({ length: count }, (_, index) => ({
    address: address(index),
    attemptedAt: NOW - (count - index) * 1000,
  }));
}

test("blocks an address after 5 failures until the first is 15 minutes old", () => {
  const four = failures(4, () => "a");
  expect(signInBlockedUntil(four, "a", NOW)).toBeUndefined();
  const five = failures(5, () => "a");
  expect(signInBlockedUntil(five, "a", NOW)).toBe(NOW - 5000 + 15 * MINUTE);
  expect(signInBlockedUntil(five, "b", NOW)).toBeUndefined();
  expect(signInBlockedUntil(five, "a", NOW + 15 * MINUTE)).toBeUndefined();
});

test("blocks everyone after 30 failures in an hour", () => {
  const spread = failures(30, String);
  expect(signInBlockedUntil(spread, "new", NOW)).toBe(NOW - 30_000 + 60 * MINUTE);
});

test("extends a session in the second half of its life", () => {
  expect(shouldExtendSession(NOW + SESSION_LIFETIME_MS, NOW)).toBe(false);
  expect(shouldExtendSession(NOW + SESSION_LIFETIME_MS / 2 - 1, NOW)).toBe(true);
});

test("tells its own page's requests from another site's", () => {
  const host = "192.0.2.5:7878";
  expect(isFromThisSite({ host, origin: null })).toBe(true);
  expect(isFromThisSite({ host, origin: "http://192.0.2.5:7878" })).toBe(true);
  expect(isFromThisSite({ host, origin: "http://192.0.2.5:3000" })).toBe(false);
  expect(isFromThisSite({ host, origin: "https://example.com" })).toBe(false);
  expect(isFromThisSite({ host, origin: "null" })).toBe(false);
});

test("knows the names of its own computer", () => {
  for (const host of ["localhost:7878", "127.0.0.1", "[::1]:7878"]) {
    expect(isLocalHost(host)).toBe(true);
  }
  for (const host of ["example.com", "localhost.example.com", "192.0.2.5:7878", null]) {
    expect(isLocalHost(host)).toBe(false);
  }
});
