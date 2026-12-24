import { useEffect, useState } from "react";

import type { Health } from "../../shared/health";
import type { MediaTools } from "../../shared/media-tools";
import { describeError, type RequestError } from "../api";
import { t } from "../text";

type LoadedHealth =
  | { state: "loading" }
  | { state: "loaded"; mediaTools: MediaTools }
  | { state: "failed"; cause: string };

export function useHealth(): LoadedHealth {
  const [health, setHealth] = useState<LoadedHealth>({ state: "loading" });
  useEffect(() => {
    const request = new AbortController();
    void loadHealth(request.signal).then((loaded) => {
      if (!request.signal.aborted) setHealth(loaded);
    });
    return () => request.abort();
  }, []);
  return health;
}

async function loadHealth(signal: AbortSignal): Promise<LoadedHealth> {
  try {
    const response = await fetch("/health", { signal });
    const isReport = response.ok || response.status === 503;
    if (!isReport) return failed({ code: "http", status: response.status });
    const { database, mediaTools } = (await response.json()) as Health;
    return database === "ok"
      ? { state: "loaded", mediaTools }
      : { state: "failed", cause: t("app.databaseFailed") };
  } catch {
    return failed({ code: "offline" });
  }
}

function failed(error: RequestError): LoadedHealth {
  return { state: "failed", cause: describeError(error) };
}
