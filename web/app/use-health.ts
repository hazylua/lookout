import { useEffect, useState } from "react";

import type { Health } from "../../shared/health";
import type { MediaTools } from "../../shared/media-tools";

type LoadedHealth =
  | { state: "loading" }
  | { state: "loaded"; mediaTools: MediaTools }
  | { state: "failed"; cause?: string };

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
    if (!response.ok) return { state: "failed", cause: `HTTP ${response.status}` };
    const { mediaTools } = (await response.json()) as Health;
    return { state: "loaded", mediaTools };
  } catch {
    return { state: "failed" };
  }
}
