import { useEffect, useEffectEvent, useState, useSyncExternalStore } from "react";

import type { LiveMessage, LiveRequest, MeasuredZone } from "../../shared/live";
import { decodeFrame, type LiveFrame } from "../../shared/protocol";

const RETRY_MS = 2000;
const SHOWN_AS_LOST_AFTER_MS = 3000;

export type LiveEvent = LiveMessage | LiveFrame | { type: "connected" } | { type: "disconnected" };

const listeners = new Set<(event: LiveEvent) => void>();
const lostListeners = new Set<() => void>();
const watchedStreams = new Map<symbol, number>();
const measuring = new Set<symbol>();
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
  opened.binaryType = "arraybuffer";
  socket = opened;
  opened.addEventListener("open", () => {
    setLost(false);
    requestStreams();
    if (measuring.size > 0) request({ type: "debug", on: true });
    emit({ type: "connected" });
  });
  opened.addEventListener("message", ({ data }: MessageEvent<string | ArrayBuffer>) => {
    const event = typeof data === "string" ? (JSON.parse(data) as LiveMessage) : decodeFrame(data);
    if (event !== undefined) emit(event);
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

function request(message: LiveRequest) {
  if (socket?.readyState === WebSocket.OPEN) socket.send(JSON.stringify(message));
}

function requestStreams() {
  request({ type: "subscribe", streams: [...new Set(watchedStreams.values())] });
}

export function watchStream(stream: number): () => void {
  const watch = Symbol("watch");
  watchedStreams.set(watch, stream);
  requestStreams();
  return () => {
    watchedStreams.delete(watch);
    requestStreams();
  };
}

export function useMeasurements(stream: number, isOn: boolean): ReadonlyMap<number, MeasuredZone> {
  const [measured, setMeasured] = useState<ReadonlyMap<number, MeasuredZone>>(new Map());
  useLive((event) => {
    if (event.type === "debug" && event.stream === stream) {
      setMeasured(new Map(event.zones.map((zone) => [zone.zone, zone])));
    }
  });
  useEffect(() => {
    if (!isOn) return;
    const measurement = Symbol("measurement");
    measuring.add(measurement);
    request({ type: "debug", on: true });
    return () => {
      measuring.delete(measurement);
      if (measuring.size === 0) request({ type: "debug", on: false });
      setMeasured(new Map());
    };
  }, [isOn]);
  return measured;
}

export function useLive(onEvent: (event: LiveEvent) => void) {
  const receive = useEffectEvent(onEvent);
  useEffect(() => {
    const listener = (event: LiveEvent) => receive(event);
    listeners.add(listener);
    if (listeners.size === 1) connect();
    else if (socket?.readyState === WebSocket.OPEN) listener({ type: "connected" });
    return () => {
      listeners.delete(listener);
      if (listeners.size === 0) disconnect();
    };
  }, []);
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
