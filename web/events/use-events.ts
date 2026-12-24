import { useCallback, useEffect, useRef, useState } from "react";

import type { EventFilterOptions, EventPage } from "../../shared/events";
import { type RequestError, send } from "../api";
import { useLive } from "../live";
import { appendOlder, type EventList, mergeNewest } from "./rules";

const RELOAD_AT_MOST_EVERY_MS = 700;

export type LoadedEvents = {
  list: EventList | undefined;
  error: RequestError | undefined;
  olderError: RequestError | undefined;
  showOlder: () => Promise<void>;
};

export function useEvents(query: string): LoadedEvents {
  const [list, setList] = useState<EventList>();
  const [error, setError] = useState<RequestError>();
  const [olderError, setOlderError] = useState<RequestError>();

  const loadNewest = useCallback(async () => {
    const answer = await send<EventPage>("GET", `/api/events?${query}`);
    setError(answer.ok ? undefined : answer.error);
    if (answer.ok) setList((known) => mergeNewest(known, answer.data));
  }, [query]);
  useReloadOnEvents(loadNewest);

  async function showOlder() {
    const oldest = list?.events.at(-1)?.id;
    if (oldest === undefined) return;
    const answer = await send<EventPage>("GET", `/api/events?${query}&before=${oldest}`);
    setOlderError(answer.ok ? undefined : answer.error);
    if (answer.ok) setList((known) => known && appendOlder(known, answer.data));
  }

  return { list, error, olderError, showOlder };
}

export function useFilterOptions(): EventFilterOptions | undefined {
  const [options, setOptions] = useState<EventFilterOptions>();
  const load = useCallback(async () => {
    const answer = await send<EventFilterOptions>("GET", "/api/events/filters");
    if (answer.ok) setOptions(answer.data);
  }, []);
  useReloadOnEvents(load);
  return options;
}

function useReloadOnEvents(load: () => Promise<void>) {
  const waiting = useRef<ReturnType<typeof setTimeout>>(undefined);
  useEffect(() => () => clearTimeout(waiting.current), []);
  useLive((event) => {
    if (event.type === "connected") void load();
    if (event.type !== "changed" || event.what !== "events") return;
    waiting.current ??= setTimeout(() => {
      waiting.current = undefined;
      void load();
    }, RELOAD_AT_MOST_EVERY_MS);
  });
}
