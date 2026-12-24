import { type ReactNode, useId, useState } from "react";

import type { EventFilter, EventFilterOptions } from "../../shared/events";
import { describeError } from "../api";
import { replaceQuery, useQuery } from "../navigation";
import { Button, EmptyState, Field, Notice, Page, Section, Select } from "../self";
import { t } from "../text";
import { EventTiles } from "./EventTiles";
import { formatDay } from "./format";
import { changeStream, groupByDay, readFilter, writeFilter } from "./rules";
import { useEvents, useFilterOptions } from "./use-events";

export function EventsPage() {
  const filter = readFilter(useQuery());
  const query = writeFilter(filter);
  const options = useFilterOptions();
  const hasFilters = query !== "" || (options !== undefined && options.zones.length > 0);
  return (
    <Page
      title={t("events.title")}
      lead={
        hasFilters && options !== undefined ? (
          <EventFilters
            filter={filter}
            options={options}
            onChange={(next) => replaceQuery(writeFilter(next))}
          />
        ) : null
      }
    >
      <FoundEvents key={query} query={query} />
    </Page>
  );
}

function FoundEvents({ query }: { query: string }) {
  const { list, error, olderError, showOlder } = useEvents(query);
  const [isLoading, setLoading] = useState(false);
  async function load() {
    setLoading(true);
    await showOlder();
    setLoading(false);
  }
  return (
    <>
      {error === undefined ? null : (
        <Notice className="page-row" kind="failure" title={t("events.loadFailed")}>
          {describeError(error)}
        </Notice>
      )}
      {list?.events.length === 0 ? <NoEvents isFiltered={query !== ""} /> : null}
      {groupByDay(list?.events ?? []).map((day) => (
        <Section key={day.key} title={formatDay(day.start)} titleId={day.key}>
          <EventTiles events={day.events} place="log" />
        </Section>
      ))}
      {olderError === undefined ? null : (
        <Notice className="page-row" kind="failure" title={t("events.loadOlderFailed")}>
          {describeError(olderError)}
        </Notice>
      )}
      {list?.hasMore === true ? (
        <div className="page-row">
          <Button variant="secondary" aria-disabled={isLoading} onClick={() => void load()}>
            {t("events.showOlder")}
          </Button>
        </div>
      ) : null}
    </>
  );
}

function NoEvents({ isFiltered }: { isFiltered: boolean }) {
  return isFiltered ? (
    <EmptyState
      icon="bell"
      title={t("events.noMatch")}
      action={
        <Button variant="secondary" onClick={() => replaceQuery("")}>
          {t("events.clearFilters")}
        </Button>
      }
    />
  ) : (
    <EmptyState icon="bell" title={t("events.empty")} />
  );
}

type EventFiltersProps = {
  filter: EventFilter;
  options: EventFilterOptions;
  onChange: (filter: EventFilter) => void;
};

function EventFilters({ filter, options, onChange }: EventFiltersProps) {
  const { stream, zone, tag } = filter;
  const streams = options.streams.filter(({ id }) => stream === undefined || id === stream);
  const without = (name: keyof EventFilter): EventFilter =>
    Object.fromEntries(Object.entries(filter).filter(([key]) => key !== name));
  return (
    <div className="event-filters">
      <Filter
        label={t("events.stream")}
        value={stream}
        onPick={(value) => onChange(changeStream(filter, Number(value) || undefined, options))}
      >
        {options.streams.map(({ id, name }) => (
          <option key={id} value={id}>
            {name}
          </option>
        ))}
      </Filter>
      <Filter
        label={t("events.zone")}
        value={zone}
        onPick={(value) =>
          onChange(value === "" ? without("zone") : { ...filter, zone: Number(value) })
        }
      >
        {streams.map(({ id: streamId, name }) => (
          <optgroup key={streamId} label={name}>
            {options.zones
              .filter((other) => other.streamId === streamId)
              .map(({ id, label }) => (
                <option key={id} value={id}>
                  {label}
                </option>
              ))}
          </optgroup>
        ))}
      </Filter>
      {options.tags.length === 0 && tag === undefined ? null : (
        <Filter
          label={t("events.tag")}
          value={tag}
          onPick={(value) => onChange(value === "" ? without("tag") : { ...filter, tag: value })}
        >
          {options.tags.map((name) => (
            <option key={name} value={name}>
              {name}
            </option>
          ))}
        </Filter>
      )}
    </div>
  );
}

function Filter({
  label,
  value,
  onPick,
  children,
}: {
  label: string;
  value: string | number | undefined;
  onPick: (value: string) => void;
  children: ReactNode;
}) {
  const id = useId();
  return (
    <Field htmlFor={id} label={label}>
      <Select id={id} value={value ?? ""} onChange={(event) => onPick(event.currentTarget.value)}>
        <option value="">{t("events.all")}</option>
        {children}
      </Select>
    </Field>
  );
}
