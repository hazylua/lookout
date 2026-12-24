import { createHash } from "node:crypto";

export type DigestRequest = {
  method: string;
  path: string;
  user: string;
  password: string;
  clientNonce: string;
};

export function answerDigestChallenge(
  challenge: string,
  { method, path, user, password, clientNonce }: DigestRequest,
): string | undefined {
  if (!/^digest /i.test(challenge)) return undefined;
  const read = (field: string) =>
    new RegExp(`[ ,]${field}=(?:"([^"]*)"|([^\\s,]+))`, "i").exec(challenge)?.slice(1).join("");
  const realm = read("realm");
  const nonce = read("nonce");
  const opaque = read("opaque");
  const supportsAuth = read("qop")?.split(/,\s*/).includes("auth") === true;
  if (realm === undefined || nonce === undefined || !/^(md5)?$/i.test(read("algorithm") ?? "")) {
    return undefined;
  }
  const login = md5(`${user}:${realm}:${password}`);
  const request = md5(`${method}:${path}`);
  const count = "00000001";
  const response = supportsAuth
    ? md5(`${login}:${nonce}:${count}:${clientNonce}:auth:${request}`)
    : md5(`${login}:${nonce}:${request}`);
  return [
    `Digest username="${user.replaceAll(/["\\]/g, "\\$&")}"`,
    `realm="${realm}"`,
    `nonce="${nonce}"`,
    `uri="${path}"`,
    `response="${response}"`,
    ...(supportsAuth ? ["qop=auth", `nc=${count}`, `cnonce="${clientNonce}"`] : []),
    ...(opaque === undefined ? [] : [`opaque="${opaque}"`]),
  ].join(", ");
}

function md5(text: string): string {
  return createHash("md5").update(text).digest("hex");
}
