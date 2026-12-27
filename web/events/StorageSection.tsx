import { useCallback, useEffect, useId, useState } from "react";

import {
  ALWAYS,
  type EventStorage,
  KEPT_DAYS,
  type KeptDays,
  MOST_EVENTS,
} from "../../shared/events";
import { type Answer, describeError, type RequestError, send } from "../api";
import { Button, Dialog, Field, Notice, Section, Select } from "../self";
import { t } from "../text";
import { formatBytes } from "./rules";

const PATH = "/api/events/storage";

type Asked = { days: KeptDays; events: number };

export function StorageSection() {
  const id = useId();
  const [storage, setStorage] = useState<EventStorage>();
  const [error, setError] = useState<RequestError>();
  const [asked, setAsked] = useState<Asked>();

  const show = useCallback((answer: Answer<EventStorage>) => {
    if (answer.ok) setStorage(answer.data);
    setError(answer.ok ? undefined : answer.error);
  }, []);

  useEffect(() => {
    void send<EventStorage>("GET", PATH).then(show);
  }, [show]);

  async function keepFor(days: KeptDays) {
    show(await send<EventStorage>("PATCH", PATH, { keptDays: days }));
    setAsked(undefined);
  }

  async function choose(days: KeptDays) {
    const answer = await send<EventStorage>("GET", PATH);
    show(answer);
    if (!answer.ok) return;
    const events = answer.data.deletedByKeeping.find((other) => other.days === days)?.events ?? 0;
    if (events === 0) await keepFor(days);
    else setAsked({ days, events });
  }

  return (
    <Section title={t("events.title")} titleId="alerts">
      {error === undefined ? null : <Notice kind="failure">{describeError(error)}</Notice>}
      {storage === undefined ? null : (
        <Field
          htmlFor={`${id}days`}
          label={t("events.keep")}
          description={t("events.most", { most: MOST_EVENTS.toLocaleString("en") })}
          descriptionId={`${id}most`}
        >
          <div className="event-storage">
            <Select
              id={`${id}days`}
              width="hug"
              value={storage.keptDays}
              aria-describedby={`${id}most`}
              onChange={(event) => {
                const { value } = event.currentTarget;
                void choose(KEPT_DAYS.find((days) => String(days) === value) ?? ALWAYS);
              }}
            >
              {KEPT_DAYS.map((days) => (
                <option key={days} value={days}>
                  {describeDays(days)}
                </option>
              ))}
            </Select>
            <span className="event-about">{describeStored(storage)}</span>
          </div>
        </Field>
      )}
      {asked === undefined ? null : (
        <Dialog
          title={t("events.deleteTitle")}
          onClose={() => setAsked(undefined)}
          action={
            <Button variant="danger" held="dialog.primary" onClick={() => void keepFor(asked.days)}>
              {describeDeleted("events.delete", asked)}
            </Button>
          }
        >
          {describeDeleted("events.deleteBody", asked)}
        </Dialog>
      )}
    </Section>
  );
}

function describeDays(days: KeptDays): string {
  if (days === ALWAYS) return t("events.forever");
  if (days === 365) return t("events.year");
  return days === 1 ? t("events.day") : t("events.days", { count: days });
}

function describeDeleted(key: "events.delete" | "events.deleteBody", { days, events }: Asked) {
  const values = { count: events.toLocaleString("en"), age: describeDays(days) };
  return t(events === 1 ? `${key}One` : key, values);
}

function describeStored({ events, bytes }: EventStorage): string {
  if (events === 0) return t("events.empty");
  const values = { count: events.toLocaleString("en"), size: formatBytes(bytes) };
  return t(events === 1 ? "events.storedOne" : "events.stored", values);
}
