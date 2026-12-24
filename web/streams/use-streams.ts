import { useCallback, useState } from "react";

import type { Stream } from "../../shared/streams";
import { type RequestError, send } from "../api";
import { type LiveEvent, useLive } from "../live";

export type LoadedStreams =
  | { state: "loading" }
  | { state: "failed"; error: RequestError }
  | { state: "loaded"; streams: readonly Stream[] };

export type StreamList = { loaded: LoadedStreams; reload: () => Promise<void> };

export function useStreams(): StreamList {
  const [loaded, setLoaded] = useState<LoadedStreams>({ state: "loading" });
  const reload = useCallback(async () => {
    const answer = await send<Stream[]>("GET", "/api/streams");
    if (answer.ok) setLoaded({ state: "loaded", streams: answer.data });
    else {
      setLoaded((before) =>
        before.state === "loaded" ? before : { state: "failed", error: answer.error },
      );
    }
  }, []);
  const onLive = useCallback(
    (event: LiveEvent) => {
      if (event.type !== "changed" || event.what === "streams") void reload();
    },
    [reload],
  );
  useLive(onLive);
  return { loaded, reload };
}
