import type { StreamChanges, StreamInput } from "../../shared/streams";
import type { Gate } from "../auth";
import { done, readFields, readId, refuse, reply } from "../shared/http";
import type { Refusal, StreamResult, Streams } from "./flows";
import { MJPEG_BOUNDARY } from "./rules/commands";

const LONGEST_ADDRESS_CHECK_SECONDS = 60;
const LONGEST_RECORDER_SEARCH_SECONDS = 240;

export function streamRoutes(streams: Streams, { protect, upgrade, followSession }: Gate) {
  return {
    "/api/streams": {
      GET: protect<"/api/streams">(() => reply(streams.list())),
      POST: protect<"/api/streams">(async (request, server) => {
        server.timeout(request, LONGEST_ADDRESS_CHECK_SECONDS);
        const { name = "", address = "", channel } = readInput(await readFields(request));
        const input = { name, address, ...(channel === undefined ? {} : { channel }) };
        return answer(await streams.add(input), 201);
      }),
    },
    "/api/streams/:id": {
      PATCH: protect<"/api/streams/:id">(async (request, server) => {
        server.timeout(request, LONGEST_ADDRESS_CHECK_SECONDS);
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
        const pictures = streams.mjpeg(readId(request.params.id) ?? 0, {
          signal: request.signal,
          isAllowed: followSession(request),
        });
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
    "/api/recorder": {
      POST: protect<"/api/recorder">(async (request, server) => {
        server.timeout(request, LONGEST_RECORDER_SEARCH_SECONDS);
        const { address = "" } = readInput(await readFields(request));
        const result = await streams.search(address);
        return result.ok ? reply(result.cameras) : refuseResult(result);
      }),
    },
    "/ws/video/:id": {
      GET: upgrade<"/ws/video/:id">((request) => streams.watch(readId(request.params.id) ?? 0)),
    },
  };
}

function readInput(
  fields: Readonly<Record<string, unknown>>,
): StreamChanges & Partial<StreamInput> {
  const { name, address, channel, muted } = fields;
  return {
    ...(typeof name === "string" ? { name } : {}),
    ...(typeof address === "string" ? { address } : {}),
    ...(typeof muted === "boolean" ? { muted } : {}),
    ...(typeof channel === "number" && Number.isSafeInteger(channel) ? { channel } : {}),
  };
}

function answer(result: StreamResult, status: number): Response {
  return result.ok ? reply(result.stream, { status }) : refuseResult(result);
}

function refuseResult({ code, detail }: Refusal): Response {
  return refuse(code === "missing" ? 404 : 422, code, detail === undefined ? {} : { detail });
}
