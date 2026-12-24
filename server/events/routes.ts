import type { EventFilter } from "../../shared/events";
import type { Gate } from "../auth";
import { readFields, refuse, reply } from "../shared/http";
import type { Events } from "./flows";
import { readKeptDays } from "./rules";

export function eventRoutes(events: Events, { protect }: Gate) {
  return {
    "/api/events": {
      GET: protect<"/api/events">((request) =>
        reply(events.list(readFilter(new URL(request.url).searchParams))),
      ),
    },
    "/api/events/filters": {
      GET: protect<"/api/events/filters">(() => reply(events.listFilterOptions())),
    },
    "/api/events/storage": {
      GET: protect<"/api/events/storage">(() => reply(events.measure())),
      PATCH: protect<"/api/events/storage">(async (request) => {
        const days = readKeptDays((await readFields(request))["keptDays"]);
        if (days === undefined) return refuse(422, "keptDays");
        await events.keepFor(days);
        return reply(events.measure());
      }),
    },
    "/api/events/:id/snapshot": {
      GET: protect<"/api/events/:id/snapshot">(async (request) => {
        const picture = events.snapshot(readNumber(request.params.id) ?? 0);
        return (await picture.exists())
          ? new Response(picture, {
              headers: { "Cache-Control": "private, max-age=31536000, immutable" },
            })
          : refuse(404, "eventMissing");
      }),
    },
  };
}

function readFilter(query: URLSearchParams): EventFilter & { before?: number } {
  const stream = readNumber(query.get("stream"));
  const zone = readNumber(query.get("zone"));
  const before = readNumber(query.get("before"));
  const tag = query.get("tag");
  return {
    ...(stream === undefined ? {} : { stream }),
    ...(zone === undefined ? {} : { zone }),
    ...(before === undefined ? {} : { before }),
    ...(tag ? { tag } : {}),
  };
}

function readNumber(text: string | null): number | undefined {
  return /^[1-9]\d{0,14}$/.test(text ?? "") ? Number(text) : undefined;
}
