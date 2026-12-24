import { useEffect, useEffectEvent } from "react";

import type { ZoneEvent } from "../../shared/events";
import { Button, ButtonLink, Dialog } from "../self";
import { t } from "../text";
import { EventPicture } from "./EventPicture";
import { formatDay, formatTime } from "./format";

export function EventDialog({
  events,
  id,
  onMove,
  onClose,
}: {
  events: readonly ZoneEvent[];
  id: number;
  onMove: (id: number) => void;
  onClose: () => void;
}) {
  const index = events.findIndex((event) => event.id === id);
  const event = events[index];
  const newer = events[index - 1];
  const older = events[index + 1];
  const onKey = useEffectEvent((key: string) => {
    const next = key === "ArrowLeft" ? newer : key === "ArrowRight" ? older : undefined;
    if (next !== undefined) onMove(next.id);
  });
  useEffect(() => {
    const listener = ({ key }: KeyboardEvent) => onKey(key);
    addEventListener("keydown", listener);
    return () => removeEventListener("keydown", listener);
  }, []);
  if (event === undefined) return null;
  const day = formatDay(new Date(event.time));
  return (
    <Dialog
      title={event.zoneLabel}
      size="wide"
      closeLabel={t("shared.close")}
      onClose={onClose}
      action={
        <ButtonLink
          variant="primary"
          held="dialog.primary"
          href={`/streams/${event.streamId}`}
          onClick={onClose}
        >
          {t("events.openStream")}
        </ButtonLink>
      }
    >
      <div className="event-details">
        <EventPicture event={event} />
        <div className="event-line">
          <span className="event-about">
            {[event.streamName, `${day}, ${formatTime(event.time)}`, ...event.tags].join(" · ")}
          </span>
          <Button
            variant="icon"
            icon="chevron-left"
            aria-label={t("events.newer")}
            aria-disabled={newer === undefined}
            onClick={() => newer && onMove(newer.id)}
          />
          <Button
            variant="icon"
            icon="chevron-right"
            aria-label={t("events.older")}
            aria-disabled={older === undefined}
            onClick={() => older && onMove(older.id)}
          />
        </div>
      </div>
    </Dialog>
  );
}
