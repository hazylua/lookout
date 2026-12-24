import { useCallback, useEffect, useRef, useState } from "react";

import type { Zone, ZoneFields } from "../../shared/zones";
import { type RequestError, send } from "../api";
import { type LiveEvent, useLive } from "../live";

const SAVE_AFTER_MS = 400;

type Changes = Partial<ZoneFields>;

export type ZoneList = {
  zones: readonly Zone[];
  error: RequestError | undefined;
  add: (fields: ZoneFields) => Promise<Zone | undefined>;
  change: (id: number, changes: Changes) => void;
  remove: (id: number) => Promise<boolean>;
};

export function useZones(streamId: number): ZoneList {
  const [stored, setStored] = useState<readonly Zone[]>([]);
  const [unsaved, setUnsaved] = useState<ReadonlyMap<number, Changes>>(new Map());
  const [error, setError] = useState<RequestError>();
  const timers = useRef(new Map<number, ReturnType<typeof setTimeout>>());
  const latest = useRef(new Map<number, Changes>());

  const showUnsaved = useCallback(() => setUnsaved(new Map(latest.current)), []);

  const load = useCallback(async () => {
    const answer = await send<Zone[]>("GET", `/api/streams/${streamId}/zones`);
    if (answer.ok) setStored(answer.data);
    else setError(answer.error);
  }, [streamId]);

  const onLive = useCallback(
    (event: LiveEvent) => {
      if (event.type === "connected") void load();
      if (event.type === "changed" && event.what === "zones" && event.stream === streamId) {
        void load();
      }
    },
    [load, streamId],
  );
  useLive(onLive);

  const save = useCallback(
    async (id: number) => {
      timers.current.delete(id);
      const changes = latest.current.get(id);
      if (changes === undefined) return;
      const answer = await send<Zone>("PATCH", `/api/zones/${id}`, changes);
      if (answer.ok) {
        setStored((zones) => zones.map((zone) => (zone.id === id ? answer.data : zone)));
      }
      setError(answer.ok ? undefined : answer.error);
      if (latest.current.get(id) === changes) latest.current.delete(id);
      showUnsaved();
    },
    [showUnsaved],
  );

  const change = useCallback(
    (id: number, changes: Changes) => {
      latest.current.set(id, { ...latest.current.get(id), ...changes });
      showUnsaved();
      clearTimeout(timers.current.get(id));
      timers.current.set(
        id,
        setTimeout(() => void save(id), SAVE_AFTER_MS),
      );
    },
    [save, showUnsaved],
  );

  const forget = useCallback((id: number) => {
    clearTimeout(timers.current.get(id));
    timers.current.delete(id);
    latest.current.delete(id);
  }, []);

  useEffect(() => {
    const pending = timers.current;
    return () => {
      for (const [id, timer] of pending) {
        clearTimeout(timer);
        void save(id);
      }
    };
  }, [save]);

  const add = useCallback(
    async (fields: ZoneFields) => {
      const answer = await send<Zone>("POST", `/api/streams/${streamId}/zones`, fields);
      if (!answer.ok) {
        setError(answer.error);
        return undefined;
      }
      setError(undefined);
      setStored((zones) => [...zones.filter((zone) => zone.id !== answer.data.id), answer.data]);
      return answer.data;
    },
    [streamId],
  );

  const remove = useCallback(
    async (id: number) => {
      forget(id);
      const answer = await send("DELETE", `/api/zones/${id}`);
      setError(answer.ok ? undefined : answer.error);
      if (answer.ok) setStored((zones) => zones.filter((zone) => zone.id !== id));
      return answer.ok;
    },
    [forget],
  );

  return {
    zones: stored.map((zone) => ({ ...zone, ...unsaved.get(zone.id) })),
    error,
    add,
    change,
    remove,
  };
}
