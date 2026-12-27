import { useCallback, useEffect, useState } from "react";

import type { SessionReport, SessionState } from "../../shared/session";
import { onSignedOut, send } from "../api";

export type Session = {
  state: SessionState | "loading" | "unreachable";
  isDesktop: boolean;
  refresh: () => Promise<void>;
};

export function useSession(): Session {
  const [state, setState] = useState<Session["state"]>("loading");
  const [isDesktop, setDesktop] = useState(false);
  const refresh = useCallback(async () => {
    const answer = await send<SessionReport>("GET", "/api/session");
    if (answer.ok) {
      setState(answer.data.state);
      setDesktop(answer.data.isDesktop);
    } else {
      setState((before) => (before === "loading" ? "unreachable" : before));
    }
  }, []);
  useEffect(() => {
    const load = async () => refresh();
    void load();
    return onSignedOut(() => setState("signedOut"));
  }, [refresh]);
  return { state, isDesktop, refresh };
}
