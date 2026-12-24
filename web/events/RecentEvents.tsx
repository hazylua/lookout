import { ButtonLink, Section } from "../self";
import { t } from "../text";
import { EventTiles } from "./EventTiles";
import { useEvents } from "./use-events";
import { writeFilter } from "./rules";

const SHOWN = 6;

export function RecentEvents({ stream }: { stream: number }) {
  const query = writeFilter({ stream });
  const { list } = useEvents(query);
  if (list === undefined || list.events.length === 0) return null;
  return (
    <Section
      title={t("events.title")}
      titleId="recent"
      className="recent-events"
      actions={
        <ButtonLink variant="secondary" size="sm" href={`/alerts?${query}`}>
          {t("events.showAll")}
        </ButtonLink>
      }
    >
      <EventTiles events={list.events.slice(0, SHOWN)} place="stream" />
    </Section>
  );
}
