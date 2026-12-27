import { useCallback, useEffect, useState, useSyncExternalStore } from "react";

import type { Sound } from "../../shared/sounds";
import type { Zone } from "../../shared/zones";
import { type RequestError, send } from "../api";
import { useLive } from "../live";
import { listUsedSounds } from "./rules";
import { speaker } from "./speaker";

export type LoadedSounds =
  | { state: "loading" }
  | { state: "failed"; error: RequestError }
  | { state: "loaded"; sounds: readonly Sound[] };

export function useSpeaker() {
  return useSyncExternalStore(speaker.subscribe, speaker.read);
}

export function useSounds(): { loaded: LoadedSounds; reload: () => Promise<void> } {
  const [loaded, setLoaded] = useState<LoadedSounds>({ state: "loading" });
  const reload = useCallback(async () => {
    const answer = await send<Sound[]>("GET", "/api/sounds");
    if (answer.ok) setLoaded({ state: "loaded", sounds: answer.data });
    else {
      setLoaded((before) =>
        before.state === "loaded" ? before : { state: "failed", error: answer.error },
      );
    }
  }, []);
  useLive((event) => {
    if (event.type === "connected" || (event.type === "changed" && event.what !== "events")) {
      void reload();
    }
  });
  return { loaded, reload };
}

export function useZoneSounds(mutedStreams: ReadonlySet<number>): { areSoundsUsed: boolean } {
  const [zones, setZones] = useState<readonly Zone[]>([]);
  useEffect(() => speaker.start(), []);

  async function load() {
    const answer = await send<Zone[]>("GET", "/api/zones");
    if (!answer.ok) return;
    setZones(answer.data);
    speaker.prepare(listUsedSounds(answer.data));
  }

  useLive((event) => {
    if (event.type === "connected") void load();
    if (event.type === "changed" && (event.what === "zones" || event.what === "streams")) {
      void load();
    }
    if (event.type !== "trigger" || mutedStreams.has(event.stream)) return;
    const sound = zones.find((zone) => zone.id === event.zone)?.soundId;
    if (typeof sound !== "number") return;
    speaker.playForZone(sound, event.zone).catch((error: unknown) => {
      console.error("sound.notPlayed", sound, error);
    });
  });
  return { areSoundsUsed: listUsedSounds(zones).size > 0 };
}
