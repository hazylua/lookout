import type { StreamState } from "./streams";

export type ZoneLevel = { zone: number; level: number };

export type LiveFrame =
  | { type: "levels"; stream: number; levels: readonly ZoneLevel[] }
  | { type: "trigger"; stream: number; zone: number; event: number; time: number }
  | { type: "status"; stream: number; state: StreamState };

const LEVELS = 1;
const TRIGGER = 2;
const STATUS = 3;
const LEVELS_HEAD_BYTES = 4;
const LEVEL_BYTES = 3;
const TRIGGER_BYTES = 17;
const STATUS_BYTES = 4;
const LITTLE_ENDIAN = true;
const STATES: readonly StreamState[] = ["connecting", "live", "reconnecting", "error"];

export const MOST_LEVELS = 255;

export function toLevelByte(level: number): number {
  return Math.round(Math.min(1, Math.max(0, level)) * 255);
}

export function encodeFrame(frame: LiveFrame): Uint8Array<ArrayBuffer> {
  if (frame.type === "levels") return encodeLevels(frame.stream, frame.levels);
  const view = new DataView(
    new ArrayBuffer(frame.type === "trigger" ? TRIGGER_BYTES : STATUS_BYTES),
  );
  view.setUint16(1, frame.stream, LITTLE_ENDIAN);
  if (frame.type === "trigger") {
    view.setUint8(0, TRIGGER);
    view.setUint16(3, frame.zone, LITTLE_ENDIAN);
    view.setUint32(5, frame.event, LITTLE_ENDIAN);
    view.setFloat64(9, frame.time, LITTLE_ENDIAN);
  } else {
    view.setUint8(0, STATUS);
    view.setUint8(3, STATES.indexOf(frame.state));
  }
  return new Uint8Array(view.buffer);
}

function encodeLevels(stream: number, levels: readonly ZoneLevel[]): Uint8Array<ArrayBuffer> {
  if (levels.length > MOST_LEVELS) throw new RangeError("A frame holds at most 255 levels");
  const view = new DataView(new ArrayBuffer(LEVELS_HEAD_BYTES + levels.length * LEVEL_BYTES));
  view.setUint8(0, LEVELS);
  view.setUint16(1, stream, LITTLE_ENDIAN);
  view.setUint8(3, levels.length);
  levels.forEach(({ zone, level }, index) => {
    const at = LEVELS_HEAD_BYTES + index * LEVEL_BYTES;
    view.setUint16(at, zone, LITTLE_ENDIAN);
    view.setUint8(at + 2, toLevelByte(level));
  });
  return new Uint8Array(view.buffer);
}

export function decodeFrame(buffer: ArrayBuffer): LiveFrame | undefined {
  const view = new DataView(buffer);
  if (view.byteLength < STATUS_BYTES) return undefined;
  const type = view.getUint8(0);
  const stream = view.getUint16(1, LITTLE_ENDIAN);
  if (type === LEVELS) return decodeLevels(view, stream);
  if (type === TRIGGER && view.byteLength === TRIGGER_BYTES) {
    return {
      type: "trigger",
      stream,
      zone: view.getUint16(3, LITTLE_ENDIAN),
      event: view.getUint32(5, LITTLE_ENDIAN),
      time: view.getFloat64(9, LITTLE_ENDIAN),
    };
  }
  const state = STATES[view.getUint8(3)];
  return type === STATUS && view.byteLength === STATUS_BYTES && state !== undefined
    ? { type: "status", stream, state }
    : undefined;
}

function decodeLevels(view: DataView, stream: number): LiveFrame | undefined {
  const count = view.getUint8(3);
  if (view.byteLength !== LEVELS_HEAD_BYTES + count * LEVEL_BYTES) return undefined;
  const levels = Array.from({ length: count }, (_, index) => {
    const at = LEVELS_HEAD_BYTES + index * LEVEL_BYTES;
    return { zone: view.getUint16(at, LITTLE_ENDIAN), level: view.getUint8(at + 2) / 255 };
  });
  return { type: "levels", stream, levels };
}
