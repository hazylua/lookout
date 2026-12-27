import { expect, test } from "bun:test";
import type { NetworkInterfaceInfo } from "node:os";

import { listAddresses, listNetworkAddresses } from "./addresses";

const entry = (address: string, internal = false): NetworkInterfaceInfo => ({
  address,
  internal,
  family: "IPv4",
  netmask: "255.255.255.0",
  mac: "00:00:00:00:00:00",
  cidr: null,
});

test("lists this computer and each address a phone could open", () => {
  const interfaces = {
    loopback: [entry("127.0.0.1", true)],
    wifi: [entry("192.168.0.12")],
    unplugged: [entry("169.254.10.1")],
  };
  expect(listAddresses("0.0.0.0", 7878, interfaces)).toEqual([
    "http://localhost:7878",
    "http://192.168.0.12:7878",
  ]);
});

test("lists only the address it was told to use", () => {
  const interfaces = { wifi: [entry("192.168.0.12")] };
  expect(listAddresses("127.0.0.1", 80, interfaces)).toEqual(["http://127.0.0.1:80"]);
  expect(listAddresses("::1", 80, interfaces)).toEqual(["http://[::1]:80"]);
  expect(listAddresses("192.168.0.12", 80, interfaces)).toEqual(["http://192.168.0.12:80"]);
});

test("leaves this computer out of the addresses for other devices", () => {
  const interfaces = { loopback: [entry("127.0.0.1", true)], wifi: [entry("192.168.0.12")] };
  expect(listNetworkAddresses("0.0.0.0", 80, interfaces)).toEqual(["http://192.168.0.12:80"]);
  expect(listNetworkAddresses("192.168.0.12", 80, {})).toEqual(["http://192.168.0.12:80"]);
  for (const host of ["127.0.0.1", "localhost", "::1"]) {
    expect(listNetworkAddresses(host, 80, interfaces)).toEqual([]);
  }
});
