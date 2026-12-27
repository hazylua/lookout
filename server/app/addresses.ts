import type { NetworkInterfaceInfo } from "node:os";

type Interfaces = Record<string, NetworkInterfaceInfo[] | undefined>;

export const THIS_COMPUTER = "127.0.0.1";

const EVERY_NETWORK = "0.0.0.0";
const LINK_LOCAL = "169.254.";

export function listAddresses(host: string, port: number, interfaces: Interfaces): string[] {
  const network = listNetworkAddresses(host, port, interfaces);
  if (host === EVERY_NETWORK) return [`http://localhost:${port}`, ...network];
  return network.length > 0 ? network : [toAddress(host, port)];
}

export function listNetworkAddresses(host: string, port: number, interfaces: Interfaces): string[] {
  if (host !== EVERY_NETWORK) {
    return /^(localhost|127\..*|::1)$/i.test(host) ? [] : [toAddress(host, port)];
  }
  return Object.values(interfaces)
    .flatMap((entries) => entries ?? [])
    .filter(
      (entry) =>
        entry.family === "IPv4" && !entry.internal && !entry.address.startsWith(LINK_LOCAL),
    )
    .map((entry) => toAddress(entry.address, port));
}

function toAddress(host: string, port: number): string {
  return `http://${host.includes(":") ? `[${host}]` : host}:${port}`;
}
