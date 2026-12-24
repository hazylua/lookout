import type { Gate } from "../auth";
import { done, readFields, readId, refuse, reply } from "../shared/http";
import type { ZoneResult, Zones } from "./flows";

export function zoneRoutes(zones: Zones, { protect }: Gate) {
  return {
    "/api/streams/:id/zones": {
      GET: protect<"/api/streams/:id/zones">((request) =>
        reply(zones.list(readId(request.params.id) ?? 0)),
      ),
      POST: protect<"/api/streams/:id/zones">(async (request) =>
        answer(zones.add(readId(request.params.id) ?? 0, await readFields(request)), 201),
      ),
    },
    "/api/zones": { GET: protect<"/api/zones">(() => reply(zones.list())) },
    "/api/zones/:id": {
      PATCH: protect<"/api/zones/:id">(async (request) =>
        answer(zones.edit(readId(request.params.id) ?? 0, await readFields(request)), 200),
      ),
      DELETE: protect<"/api/zones/:id">((request) =>
        zones.remove(readId(request.params.id) ?? 0) ? done() : refuse(404, "zoneMissing"),
      ),
    },
    "/api/tags": { GET: protect<"/api/tags">(() => reply(zones.tags())) },
  };
}

function answer(result: ZoneResult, status: number): Response {
  if (result.ok) return reply(result.zone, { status });
  const isMissing = result.code === "missing" || result.code === "zoneMissing";
  return refuse(isMissing ? 404 : 422, result.code);
}
