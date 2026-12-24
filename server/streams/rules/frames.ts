import type { Size } from "./video";

export function frameLength({ width, height }: Size): number {
  return (width * height * 3) / 2;
}

/** Cuts ffmpeg's output into pictures. `onFrame` gets the same buffer every time. */
export class FrameReader {
  #frame: Uint8Array;
  #filled = 0;

  constructor(
    size: Size,
    readonly onFrame: (frame: Uint8Array) => void,
  ) {
    this.#frame = new Uint8Array(frameLength(size));
  }

  reset() {
    this.#filled = 0;
  }

  push(chunk: Uint8Array) {
    let at = 0;
    while (at < chunk.length) {
      const taken = chunk.subarray(at, at + this.#frame.length - this.#filled);
      this.#frame.set(taken, this.#filled);
      this.#filled += taken.length;
      at += taken.length;
      if (this.#filled === this.#frame.length) {
        this.#filled = 0;
        this.onFrame(this.#frame);
      }
    }
  }
}
