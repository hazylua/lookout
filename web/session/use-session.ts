import { useCallback, useEffect, useState } from "react";

import type { SessionReport, SessionState } from "../../shared/session";
import { onSignedOut, send } from "../api";

export type Session = {
  state: SessionState | "loading" | "unreachable";
  refresh: () => Promise<void>;
};

export function useSession(): Session {
  const [state, setState] = useState<Session["state"]>("loading");
  const refresh = useCallback(async () => {
    const answer = await send<SessionReport>("GET", "/api/session");
    setState((before) => {
      if (answer.ok) return answer.data.state;
      return before === "loading" ? "unreachable" : before;
    });
  }, []);
  useEffect(() => {
    const load = async () => refresh();
    void load();
    return onSignedOut(() => setState("signedOut"));
  }, [refresh]);
  return { state, refresh };
}
