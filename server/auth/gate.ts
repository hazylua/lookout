import type { Database } from "bun:sqlite";

import { SESSION_ENDED_CLOSE_CODE, type SessionReport } from "../../shared/session";
import { done, readFields, refuse, reply } from "../shared/http";
import type { Socket, SocketHandler } from "../shared/sockets";
import {
  changePassword,
  hashToken,
  hasPassword,
  isSignedIn,
  type PasswordResult,
  signIn,
  signOut,
} from "./flows";
import { isFromThisSite, isLocalHost } from "./rules";

const COOKIE = "lookout_session";
const DESKTOP_COOKIE = "lookout_desktop";
const LONGEST_COOKIE_SECONDS = 400 * 24 * 60 * 60;
const SESSION_CHECK_MS = 60_000;

type Server = Bun.Server<SocketHandler>;
type RouteRequest<Path extends string> = Bun.BunRequest<Path>;
type Answer = Response | undefined | Promise<Response | undefined>;
type Handler<Path extends string> = (request: RouteRequest<Path>, server: Server) => Answer;

type CookieRequest = Request & { cookies: Bun.CookieMap };

export type Gate = ReturnType<typeof createGate>;

export function createGate(
  database: Database,
  { desktopKey, onFirstPassword }: { desktopKey: string | undefined; onFirstPassword: () => void },
) {
  const sockets = new Map<Socket, string>();
  let isProtected = hasPassword(database);

  function readState(request: CookieRequest): SessionReport["state"] {
    if (!isProtected) return "noPassword";
    if (isDesktop(request)) return "signedIn";
    const tokenHash = readToken(request);
    return tokenHash !== undefined && isSignedIn(database, tokenHash, Date.now())
      ? "signedIn"
      : "signedOut";
  }

  function isDesktop(request: CookieRequest): boolean {
    return matchesKey(request.cookies.get(DESKTOP_COOKIE));
  }

  function matchesKey(key: string | null | undefined): boolean {
    return desktopKey !== undefined && hashToken(key ?? "") === hashToken(desktopKey);
  }

  function readSession(request: CookieRequest): string | undefined {
    return isProtected && !isDesktop(request) ? readToken(request) : undefined;
  }

  function followSession(request: CookieRequest): () => boolean {
    const tokenHash = readSession(request);
    return () => tokenHash === undefined || isSignedIn(database, tokenHash, Date.now());
  }

  function isForeign(request: Request): boolean {
    const host = request.headers.get("host");
    if (!isProtected && !isLocalHost(host)) return true;
    return !isFromThisSite({ host, origin: request.headers.get("origin") });
  }

  function protect<Path extends string>(handler: Handler<Path>): Handler<Path> {
    return (request, server) => {
      if (isForeign(request)) return refuse(403, "refused");
      if (readState(request) === "signedOut") return refuse(401, "signedOut");
      return handler(request, server);
    };
  }

  function upgrade<Path extends string>(
    connect: (request: RouteRequest<Path>) => SocketHandler | undefined,
  ): Handler<Path> {
    return protect<Path>((request, server) => {
      const handler = connect(request);
      if (handler === undefined) return refuse(404, "missing");
      const tokenHash = readSession(request);
      const data: SocketHandler = {
        ...handler,
        open(socket) {
          if (tokenHash !== undefined) sockets.set(socket, tokenHash);
          handler.open?.(socket);
        },
        close(socket) {
          sockets.delete(socket);
          handler.close?.(socket);
        },
      };
      return server.upgrade(request, { data }) ? undefined : refuse(400, "refused");
    });
  }

  function closeSockets(isEnded: (tokenHash: string) => boolean) {
    for (const [socket, tokenHash] of sockets) {
      if (isEnded(tokenHash)) socket.close(SESSION_ENDED_CLOSE_CODE);
    }
  }

  const sessionCheck = setInterval(() => {
    const now = Date.now();
    closeSockets((tokenHash) => !isSignedIn(database, tokenHash, now));
  }, SESSION_CHECK_MS);

  function replaceSession(before: string | undefined, after: string) {
    for (const [socket, tokenHash] of sockets) {
      if (tokenHash === before) sockets.set(socket, after);
      else socket.close(SESSION_ENDED_CLOSE_CODE);
    }
  }

  const routes = {
    "/desktop/:key": {
      GET: (request: RouteRequest<"/desktop/:key">) => {
        const { key } = request.params;
        if (isForeign(request) || !matchesKey(key)) return refuse(404, "missing");
        request.cookies.set(DESKTOP_COOKIE, key, { httpOnly: true, sameSite: "strict", path: "/" });
        return new Response(null, { status: 303, headers: { location: "/" } });
      },
    },
    "/api/session": {
      GET: (request: RouteRequest<"/api/session">) =>
        isForeign(request)
          ? refuse(403, "refused")
          : reply({
              state: readState(request),
              isDesktop: isDesktop(request),
            } satisfies SessionReport),
      POST: async (request: RouteRequest<"/api/session">, server: Server) => {
        if (isForeign(request)) return refuse(403, "refused");
        const { password } = await readFields(request);
        const result = await signIn(database, {
          password: toText(password),
          ...from(request, server),
        });
        return result.ok ? handOver(request, result.token) : refusePassword(result);
      },
      DELETE: protect<"/api/session">((request) => {
        const tokenHash = readToken(request);
        if (tokenHash !== undefined) {
          signOut(database, tokenHash);
          closeSockets((other) => other === tokenHash);
        }
        request.cookies.delete(COOKIE);
        return done();
      }),
    },
    "/api/password": {
      POST: protect<"/api/password">(async (request, server) => {
        const { password, next } = await readFields(request);
        const result = await changePassword(database, {
          password: toText(password),
          next: toText(next),
          needsCurrent: !isDesktop(request),
          ...from(request, server),
        });
        if (!result.ok) return refusePassword(result);
        replaceSession(readSession(request), hashToken(result.token));
        if (!isProtected) onFirstPassword();
        isProtected = true;
        return handOver(request, result.token);
      }),
    },
  };

  return { protect, upgrade, followSession, routes, stop: () => clearInterval(sessionCheck) };
}

function toText(field: unknown): string {
  return typeof field === "string" ? field : "";
}

function from(request: Request, server: Server) {
  return { address: server.requestIP(request)?.address ?? "", now: Date.now() };
}

function handOver(request: CookieRequest, token: string): Response {
  request.cookies.set(COOKIE, token, {
    httpOnly: true,
    sameSite: "strict",
    path: "/",
    maxAge: LONGEST_COOKIE_SECONDS,
  });
  return done();
}

function refusePassword(result: Extract<PasswordResult, { ok: false }>): Response {
  if (result.code === "throttled") return refuse(429, "throttled", { retryAt: result.retryAt });
  return result.code === "passwordLength"
    ? refuse(422, "passwordLength")
    : refuse(401, "wrongPassword");
}

function readToken(request: CookieRequest): string | undefined {
  const token = request.cookies.get(COOKIE);
  return token ? hashToken(token) : undefined;
}
