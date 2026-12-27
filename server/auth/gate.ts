import type { Database } from "bun:sqlite";

import { SESSION_ENDED_CLOSE_CODE, type SessionReport } from "../../shared/session";
import { done, readFields, refuse, reply } from "../shared/http";
import type { Socket, SocketHandler } from "../shared/sockets";
import { hashToken, isSignedIn, signIn, signOut } from "./flows";
import { isFromThisSite, isLocalHost } from "./rules";

const COOKIE = "lookout_session";
const LONGEST_COOKIE_SECONDS = 400 * 24 * 60 * 60;
const SESSION_CHECK_MS = 60_000;

type Server = Bun.Server<SocketHandler>;
type RouteRequest<Path extends string> = Bun.BunRequest<Path>;
type Answer = Response | undefined | Promise<Response | undefined>;
type Handler<Path extends string> = (request: RouteRequest<Path>, server: Server) => Answer;

type CookieRequest = Request & { cookies: Bun.CookieMap };

export type Gate = ReturnType<typeof createGate>;

export function createGate(database: Database, { hasPassword }: { hasPassword: boolean }) {
  const sockets = new Map<Socket, string>();

  function readState(request: CookieRequest): SessionReport["state"] {
    if (!hasPassword) return "noPassword";
    const tokenHash = readToken(request);
    return tokenHash !== undefined && isSignedIn(database, tokenHash, Date.now())
      ? "signedIn"
      : "signedOut";
  }

  function followSession(request: CookieRequest): () => boolean {
    const tokenHash = hasPassword ? readToken(request) : undefined;
    return () => tokenHash === undefined || isSignedIn(database, tokenHash, Date.now());
  }

  function isForeign(request: Request): boolean {
    const host = request.headers.get("host");
    if (!hasPassword && !isLocalHost(host)) return true;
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
      const tokenHash = hasPassword ? readToken(request) : undefined;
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

  const routes = {
    "/api/session": {
      GET: (request: RouteRequest<"/api/session">) =>
        isForeign(request)
          ? refuse(403, "refused")
          : reply({ state: readState(request) } satisfies SessionReport),
      POST: async (request: RouteRequest<"/api/session">, server: Server) => {
        if (isForeign(request)) return refuse(403, "refused");
        const { password } = await readFields(request);
        const result = await signIn(database, {
          password: typeof password === "string" ? password : "",
          address: server.requestIP(request)?.address ?? "",
          now: Date.now(),
        });
        if (!result.ok) {
          return result.code === "throttled"
            ? refuse(429, "throttled", { retryAt: result.retryAt })
            : refuse(401, "wrongPassword");
        }
        request.cookies.set(COOKIE, result.token, {
          httpOnly: true,
          sameSite: "strict",
          path: "/",
          maxAge: LONGEST_COOKIE_SECONDS,
        });
        return done();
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
  };

  return { protect, upgrade, followSession, routes, stop: () => clearInterval(sessionCheck) };
}

function readToken(request: CookieRequest): string | undefined {
  const token = request.cookies.get(COOKIE);
  return token ? hashToken(token) : undefined;
}
