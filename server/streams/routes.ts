import type { StreamInput } from "../../shared/streams";
import type { Gate } from "../auth";
import { done, readFields, readId, refuse, reply } from "../shared/http";
import type { StreamResult, Streams } from "./flows";
import { MJPEG_BOUNDARY } from "./rules/commands";

/** Checking an address can take 8 seconds over TCP and 8 more over UDP. */
const CHECK_SECONDS = 60;

export function streamRoutes(streams: Streams, { protect, upgrade }: Gate) {
  return {
    "/api/streams": {
      GET: protect<"/api/streams">(() => reply(streams.list())),
      POST: protect<"/api/streams">(async (request, server) => {
        server.timeout(request, CHECK_SECONDS);
        const { name = "", address = "" } = readInput(await readFields(request));
        return answer(await streams.add({ name, address }), 201);
      }),
    },
    "/api/streams/:id": {
      PATCH: protect<"/api/streams/:id">(async (request, server) => {
        server.timeout(request, CHECK_SECONDS);
        const id = readId(request.params.id);
        if (id === undefined) return refuse(404, "missing");
        return answer(await streams.edit(id, readInput(await readFields(request))), 200);
      }),
      DELETE: protect<"/api/streams/:id">(async (request) => {
        const id = readId(request.params.id);
        return id !== undefined && (await streams.remove(id)) ? done() : refuse(404, "missing");
      }),
    },
    "/api/streams/:id/retry": {
      POST: protect<"/api/streams/:id/retry">((request) => {
        const id = readId(request.params.id);
        return id !== undefined && streams.retry(id) ? done() : refuse(404, "missing");
      }),
    },
    "/api/streams/:id/thumbnail": {
      GET: protect<"/api/streams/:id/thumbnail">(async (request) => {
        const picture = streams.thumbnail(readId(request.params.id) ?? 0);
        return picture !== undefined && (await picture.exists())
          ? new Response(picture, { headers: { "Cache-Control": "private, max-age=86400" } })
          : refuse(404, "missing");
      }),
    },
    "/api/streams/:id/mjpeg": {
      GET: protect<"/api/streams/:id/mjpeg">((request, server) => {
        const pictures = streams.mjpeg(readId(request.params.id) ?? 0, request.signal);
        if (pictures === undefined) return refuse(404, "missing");
        server.timeout(request, 0);
        return new Response(pictures, {
          headers: {
            "Content-Type": `multipart/x-mixed-replace; boundary=${MJPEG_BOUNDARY}`,
            "Cache-Control": "no-store",
          },
        });
      }),
    },
    "/ws/video/:id": {
      GET: upgrade<"/ws/video/:id">((request) => streams.watch(readId(request.params.id) ?? 0)),
    },
  };
}

function readInput(fields: Readonly<Record<string, unknown>>): Partial<StreamInput> {
  const { name, address } = fields;
  return {
    ...(typeof name === "string" ? { name } : {}),
    ...(typeof address === "string" ? { address } : {}),
  };
}

function answer(result: StreamResult, status: number): Response {
  if (result.ok) return reply(result.stream, { status });
  const { code, detail } = result;
  return refuse(code === "missing" ? 404 : 422, code, detail === undefined ? {} : { detail });
}
