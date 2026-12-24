const MASK = "•••";
const SCHEME = /^rtsps?:\/\//i;
const HOST = /^(\[[\da-f:.]+\]|[^\s:/?#@[\]]+)(:\d{1,5})?$/i;
const NAMED_SECRET =
  /((?:^|[?&/_;])(?:user(?:name)?|usr|pass(?:word|wd)?|pwd|pw|token)=)([^&/;_\s]*)/gi;

type AddressParts = { scheme: string; userInfo: string | undefined; host: string; path: string };

export type ParsedAddress =
  | { ok: true; address: string }
  | { ok: false; reason: "address" | "addressMasked" };

export function parseAddress(text: string, stored?: string): ParsedAddress {
  const parts = split(text.trim());
  if (parts === undefined) return { ok: false, reason: "address" };
  if (!text.includes(MASK)) return { ok: true, address: join(parts) };

  const before = stored === undefined ? undefined : split(stored);
  if (stored === undefined || before === undefined || before.host !== parts.host) {
    return { ok: false, reason: "addressMasked" };
  }
  if (text.trim() === maskAddress(stored)) return { ok: true, address: stored };
  const userInfo =
    parts.userInfo === maskUserInfo(before.userInfo) ? before.userInfo : parts.userInfo;
  const address = join({ ...parts, userInfo });
  return address.includes(MASK) || address.includes(encodeURIComponent(MASK))
    ? { ok: false, reason: "addressMasked" }
    : { ok: true, address };
}

export function maskAddress(address: string): string {
  const parts = split(address);
  if (parts === undefined) return address.replace(SCHEME, "").length > 0 ? MASK : address;
  const userInfo = maskUserInfo(parts.userInfo);
  const at = userInfo === undefined ? "" : `${userInfo}@`;
  return `${parts.scheme}${at}${parts.host}${maskNamedSecrets(parts.path)}`;
}

export function maskSecrets(ffmpegMessage: string, address: string): string {
  const secrets = listSecrets(address).toSorted((a, b) => b.length - a.length);
  let masked = ffmpegMessage.replaceAll(address, maskAddress(address));
  for (const secret of secrets) masked = masked.replaceAll(secret, MASK);
  return masked;
}

export function guessSmallerStream(address: string): string | undefined {
  const forms: readonly [RegExp, string][] = [
    [/([?&]subtype=)0(?=&|$)/i, "$11"],
    [/(\/channels\/\d+0)1(?=[/?]|$)/i, "$12"],
    [/(\/ch\d+\/)main(?=\/)/i, "$1sub"],
    [/(\/stream)1(?=[/?]|$)/i, "$12"],
  ];
  const form = forms.find(([pattern]) => pattern.test(address));
  return form === undefined ? undefined : address.replace(form[0], form[1]);
}

export function readLogin(address: string) {
  const { userInfo = "", host = "" } = split(address) ?? {};
  const [user = "", ...password] = userInfo.split(":");
  return {
    host: host.replace(/:\d+$/, ""),
    user: decode(user),
    password: decode(password.join(":")),
  };
}

function split(text: string): AddressParts | undefined {
  const scheme = SCHEME.exec(text)?.[0];
  if (scheme === undefined || /\s/.test(text)) return undefined;
  const rest = text.slice(scheme.length);
  const end = rest.search(/[/?#]/);
  const authority = end === -1 ? rest : rest.slice(0, end);
  let at = authority.lastIndexOf("@");
  const endsInsidePassword = at === -1 && !HOST.test(authority);
  if (endsInsidePassword) at = rest.lastIndexOf("@");
  const userInfo = at === -1 ? undefined : rest.slice(0, at);
  const afterUser = rest.slice(at + 1);
  const pathStart = afterUser.search(/[/?]/);
  const host = pathStart === -1 ? afterUser : afterUser.slice(0, pathStart);
  if (!HOST.test(host)) return undefined;
  const port = /:(\d+)$/.exec(host)?.[1];
  if (port !== undefined && (Number(port) === 0 || Number(port) > 65_535)) return undefined;
  const path = pathStart === -1 ? "" : afterUser.slice(pathStart);
  return { scheme: scheme.toLowerCase(), userInfo, host, path };
}

function join({ scheme, userInfo, host, path }: AddressParts): string {
  if (userInfo === undefined) return `${scheme}${host}${path}`;
  const colon = userInfo.indexOf(":");
  const user = colon === -1 ? userInfo : userInfo.slice(0, colon);
  const password = colon === -1 ? "" : `:${escape(userInfo.slice(colon + 1))}`;
  return `${scheme}${escape(user)}${password}@${host}${path}`;
}

function escape(text: string): string {
  return encodeURIComponent(decode(text));
}

function decode(text: string): string {
  try {
    return decodeURIComponent(text);
  } catch {
    return text;
  }
}

function maskUserInfo(userInfo: string | undefined): string | undefined {
  if (userInfo === undefined) return undefined;
  return userInfo.includes(":") ? `${MASK}:${MASK}` : MASK;
}

function maskNamedSecrets(path: string): string {
  return path.replaceAll(NAMED_SECRET, (_, name: string) => `${name}${MASK}`);
}

function listSecrets(address: string): string[] {
  const parts = split(address);
  if (parts === undefined) return [];
  const colon = parts.userInfo?.indexOf(":") ?? -1;
  const password = colon === -1 ? "" : (parts.userInfo?.slice(colon + 1) ?? "");
  const named = [...parts.path.matchAll(NAMED_SECRET)].map((match) => match[2] ?? "");
  return [password, decode(password), ...named].filter((secret) => secret.length >= 4);
}
