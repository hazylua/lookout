export type Box = { type: string; bytes: Uint8Array };
export type Mp4Segment =
  | { kind: "init"; bytes: Uint8Array; codec: string | undefined }
  | { kind: "fragment"; bytes: Uint8Array; startsAtKeyframe: boolean };

const HEADER = 8;
const LONGEST_BOX = 64 * 1024 * 1024;
const NOT_A_KEYFRAME = 0x0001_0000;
const DEFAULT_FLAGS_PRESENT = 0x20;
const FIRST_FLAGS_PRESENT = 0x4;
const DATA_OFFSET_PRESENT = 0x1;
const SAMPLE_FLAGS_PRESENT = 0x400;

export class BoxReader {
  #pending: Uint8Array[] = [];
  #length = 0;

  push(chunk: Uint8Array): Box[] {
    this.#pending.push(chunk);
    this.#length += chunk.length;
    const boxes: Box[] = [];
    for (;;) {
      const header = this.#peek(HEADER);
      if (header === undefined) return boxes;
      const size = view(header).getUint32(0);
      if (size < HEADER || size > LONGEST_BOX) throw new Error(`Unexpected MP4 box size ${size}`);
      if (this.#length < size) return boxes;
      const joined = this.#join();
      boxes.push({ type: readType(joined, 4), bytes: joined.subarray(0, size) });
      this.#pending = joined.length > size ? [joined.subarray(size)] : [];
      this.#length = joined.length - size;
    }
  }

  #peek(length: number): Uint8Array | undefined {
    if (this.#length < length) return undefined;
    const [first] = this.#pending;
    return first !== undefined && first.length >= length ? first : this.#join();
  }

  #join(): Uint8Array {
    const [first] = this.#pending;
    if (first !== undefined && this.#pending.length === 1) return first;
    const joined = concat(this.#pending);
    this.#pending = [joined];
    return joined;
  }
}

export class SegmentReader {
  #boxes = new BoxReader();
  #held: Box[] = [];

  push(chunk: Uint8Array): Mp4Segment[] {
    return this.#boxes.push(chunk).flatMap((box): Mp4Segment[] => {
      this.#held.push(box);
      if (box.type !== "moov" && box.type !== "mdat") return [];
      const bytes = concat(this.#held.map((held) => held.bytes));
      const moof = this.#held.find((held) => held.type === "moof");
      this.#held = [];
      return box.type === "moov"
        ? [{ kind: "init", bytes, codec: readCodec(box.bytes) }]
        : [{ kind: "fragment", bytes, startsAtKeyframe: moof !== undefined && isKeyframe(moof) }];
    });
  }
}

/** What a new viewer needs to start at once: the init segment and all since the last keyframe. */
export class RecentVideo {
  init: Uint8Array | undefined;
  #fragments: Uint8Array[] = [];
  #length = 0;

  constructor(readonly limit = LONGEST_BOX) {}

  get fragments(): readonly Uint8Array[] {
    return this.#fragments;
  }

  push(segment: Mp4Segment) {
    if (segment.kind === "init") {
      this.init = segment.bytes;
      this.#clear();
      return;
    }
    if (segment.startsAtKeyframe) this.#clear();
    else if (this.#fragments.length === 0) return;
    this.#fragments.push(segment.bytes);
    this.#length += segment.bytes.length;
    if (this.#length > this.limit) this.#clear();
  }

  #clear() {
    this.#fragments = [];
    this.#length = 0;
  }
}

export function readCodec(moov: Uint8Array): string | undefined {
  const at = Buffer.from(moov.buffer, moov.byteOffset, moov.length).indexOf("avcC");
  if (at === -1 || at + HEADER > moov.length) return undefined;
  const profile = moov.subarray(at + 5, at + 8);
  return `avc1.${[...profile].map((byte) => byte.toString(16).padStart(2, "0")).join("")}`;
}

function isKeyframe(moof: Box): boolean {
  const traf = child(moof.bytes, "traf");
  const run = traf && child(traf, "trun");
  if (traf === undefined || run === undefined) return false;
  const flags = firstSampleFlags(run) ?? defaultSampleFlags(child(traf, "tfhd"));
  return flags !== undefined && (flags & NOT_A_KEYFRAME) === 0;
}

function firstSampleFlags(run: Uint8Array): number | undefined {
  const fields = view(run);
  const present = fields.getUint32(HEADER) & 0xff_ffff;
  const afterCount = HEADER + 8 + (present & DATA_OFFSET_PRESENT ? 4 : 0);
  if (present & FIRST_FLAGS_PRESENT) return fields.getUint32(afterCount);
  if (!(present & SAMPLE_FLAGS_PRESENT)) return undefined;
  const skipped = (present & 0x100 ? 4 : 0) + (present & 0x200 ? 4 : 0);
  return fields.getUint32(afterCount + skipped);
}

function defaultSampleFlags(header: Uint8Array | undefined): number | undefined {
  if (header === undefined) return undefined;
  const fields = view(header);
  const present = fields.getUint32(HEADER) & 0xff_ffff;
  if (!(present & DEFAULT_FLAGS_PRESENT)) return undefined;
  let at = HEADER + 8;
  if (present & 0x1) at += 8;
  for (const flag of [0x2, 0x8, 0x10]) if (present & flag) at += 4;
  return fields.getUint32(at);
}

function child(box: Uint8Array, type: string): Uint8Array | undefined {
  let at = HEADER;
  while (at + HEADER <= box.length) {
    const size = view(box).getUint32(at);
    if (size < HEADER) return undefined;
    if (readType(box, at + 4) === type) return box.subarray(at, at + size);
    at += size;
  }
  return undefined;
}

function readType(bytes: Uint8Array, at: number): string {
  return String.fromCharCode(...bytes.subarray(at, at + 4));
}

function view(bytes: Uint8Array): DataView {
  return new DataView(bytes.buffer, bytes.byteOffset, bytes.length);
}

function concat(chunks: readonly Uint8Array[]): Uint8Array {
  const joined = new Uint8Array(chunks.reduce((length, chunk) => length + chunk.length, 0));
  let at = 0;
  for (const chunk of chunks) {
    joined.set(chunk, at);
    at += chunk.length;
  }
  return joined;
}
