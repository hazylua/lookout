import { type CSSProperties, useState } from "react";

import type { ZoneEvent } from "../../shared/events";
import { ZONE_COLORS } from "../../shared/palette";
import { Icon } from "../self";

export function EventPicture({ event }: { event: ZoneEvent }) {
  const [ratio, setRatio] = useState<number>();
  return (
    <div
      className="event-picture"
      data-mode="dark"
      style={{ "--zone-color": ZONE_COLORS[event.color] } as CSSProperties}
    >
      {event.hasSnapshot ? (
        <div className="event-frame" style={{ "--ratio": ratio } as CSSProperties}>
          <img
            src={`/api/events/${event.id}/snapshot`}
            alt=""
            loading="lazy"
            onLoad={({ currentTarget: { naturalWidth, naturalHeight } }) =>
              setRatio(naturalWidth / naturalHeight)
            }
          />
          <svg viewBox="0 0 1 1" preserveAspectRatio="none" aria-hidden="true">
            <polygon points={event.points.map((point) => point.join(",")).join(" ")} />
          </svg>
        </div>
      ) : (
        <Icon scope="empty-state" name="icon" glyph="bell" />
      )}
    </div>
  );
}
