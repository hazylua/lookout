import { type CSSProperties, useState } from "react";

import type { ZoneEvent } from "../../shared/events";
import { ZONE_COLORS } from "../../shared/palette";
import { EventDialog } from "./EventDialog";
import { EventPicture } from "./EventPicture";
import { formatDay, formatTime, isToday } from "./format";

type Place = "log" | "stream";

export function EventTiles({ events, place }: { events: readonly ZoneEvent[]; place: Place }) {
  const [openedId, setOpenedId] = useState<number>();
  return (
    <>
      <ul className="event-tiles">
        {events.map((event) => (
          <EventTile
            key={event.id}
            event={event}
            place={place}
            onOpen={() => setOpenedId(event.id)}
          />
        ))}
      </ul>
      {openedId === undefined ? null : (
        <EventDialog
          events={events}
          id={openedId}
          onMove={setOpenedId}
          onClose={() => setOpenedId(undefined)}
        />
      )}
    </>
  );
}

function EventTile({
  event,
  place,
  onOpen,
}: {
  event: ZoneEvent;
  place: Place;
  onOpen: () => void;
}) {
  const day = new Date(event.time);
  const where = place === "log" ? event.streamName : isToday(day) ? undefined : formatDay(day);
  const about = [...(where === undefined ? [] : [where]), ...event.tags].join(" · ");
  return (
    <li>
      <button type="button" className="event-tile" onClick={onOpen}>
        <EventPicture event={event} />
        <span className="event-facts">
          <span className="event-zone">
            <span
              className="zone-swatch"
              style={{ "--zone-color": ZONE_COLORS[event.color] } as CSSProperties}
            />
            <span className="event-name">{event.zoneLabel}</span>
          </span>
          <time className="event-time" dateTime={new Date(event.time).toISOString()}>
            {formatTime(event.time)}
          </time>
          {about === "" ? null : <span className="event-about">{about}</span>}
        </span>
      </button>
    </li>
  );
}
