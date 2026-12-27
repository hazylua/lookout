import type { NetworkInterfaceInfo } from "node:os";

type Interfaces = Record<string, NetworkInterfaceInfo[] | undefined>;

const LINK_LOCAL = "169.254.";

export function listAddresses(host: string, port: number, interfaces: Interfaces): string[] {
  if (host !== "0.0.0.0") return [`http://${host.includes(":") ? `[${host}]` : host}:${port}`];
  const network = Object.values(interfaces)
    .flatMap((entries) => entries ?? [])
    .filter(
      (entry) =>
        entry.family === "IPv4" && !entry.internal && !entry.address.startsWith(LINK_LOCAL),
    )
    .map((entry) => entry.address);
  return ["localhost", ...network].map((name) => `http://${name}:${port}`);
}
