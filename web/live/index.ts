import { useEffect, useSyncExternalStore } from "react";

import type { LiveMessage } from "../../shared/live";

const RETRY_MS = 2000;
const SHOWN_AS_LOST_AFTER_MS = 3000;

export type LiveEvent = LiveMessage | { type: "connected" } | { type: "disconnected" };

const listeners = new Set<(event: LiveEvent) => void>();
const lostListeners = new Set<() => void>();
let socket: WebSocket | undefined;
let retry: ReturnType<typeof setTimeout> | undefined;
let lostTimer: ReturnType<typeof setTimeout> | undefined;
let lost = false;

function emit(event: LiveEvent) {
  for (const listener of listeners) listener(event);
}

function setLost(value: boolean) {
  clearTimeout(lostTimer);
  lostTimer = undefined;
  if (lost === value) return;
  lost = value;
  for (const listener of lostListeners) listener();
}

function connect() {
  const opened = new WebSocket(`${location.origin.replace(/^http/, "ws")}/ws`);
  socket = opened;
  opened.addEventListener("open", () => {
    setLost(false);
    emit({ type: "connected" });
  });
  opened.addEventListener("message", ({ data }) => {
    if (typeof data === "string") emit(JSON.parse(data) as LiveMessage);
  });
  opened.addEventListener("close", () => {
    if (socket !== opened) return;
    lostTimer ??= setTimeout(() => setLost(true), SHOWN_AS_LOST_AFTER_MS);
    emit({ type: "disconnected" });
    retry = setTimeout(connect, RETRY_MS);
  });
}

function disconnect() {
  clearTimeout(retry);
  setLost(false);
  const closed = socket;
  socket = undefined;
  closed?.close();
}

export function useLive(listener: (event: LiveEvent) => void) {
  useEffect(() => {
    listeners.add(listener);
    if (listeners.size === 1) connect();
    else if (socket?.readyState === WebSocket.OPEN) listener({ type: "connected" });
    return () => {
      listeners.delete(listener);
      if (listeners.size === 0) disconnect();
    };
  }, [listener]);
}

export function useIsConnectionLost(): boolean {
  return useSyncExternalStore(
    (listener) => {
      lostListeners.add(listener);
      return () => void lostListeners.delete(listener);
    },
    () => lost,
  );
}
