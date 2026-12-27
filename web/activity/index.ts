import { useEffect, useEffectEvent, useState } from "react";

import { type LiveEvent, useLive, watchStream } from "../live";
import { type Glow, ZoneGlows } from "./rules";

export type { Glow } from "./rules";

export function useGlows(stream: number, paint: (glows: ReadonlyMap<number, Glow>) => void) {
  const paintNow = useEffectEvent(paint);
  const [painter] = useState(() => new Painter());
  useEffect(() => painter.start((glows) => paintNow(glows)), [painter]);
  useEffect(() => watchStream(stream), [stream]);
  const [onLive] = useState(() => (event: LiveEvent) => painter.receive(event));
  useEffect(() => painter.follow(stream), [painter, stream]);
  useLive(onLive);
}

class Painter {
  readonly #glows = new ZoneGlows();
  #paint: ((glows: ReadonlyMap<number, Glow>) => void) | undefined;
  #stream: number | undefined;
  #frame: number | undefined;
  #last = 0;

  start(paint: (glows: ReadonlyMap<number, Glow>) => void): () => void {
    this.#paint = paint;
    return () => {
      this.#paint = undefined;
      if (this.#frame !== undefined) cancelAnimationFrame(this.#frame);
      this.#frame = undefined;
    };
  }

  follow(stream: number) {
    this.#stream = stream;
  }

  receive(event: LiveEvent) {
    if (event.type === "disconnected") this.#glows.clear();
    else if ((event.type === "levels" || event.type === "trigger") && event.stream === this.#stream)
      this.#glows.receive(event);
    else return;
    if (this.#frame !== undefined || this.#paint === undefined) return;
    this.#last = performance.now();
    this.#frame = requestAnimationFrame((now) => this.#draw(now));
  }

  #draw(now: number) {
    const { glows, isSettled } = this.#glows.advance(Math.max(0, now - this.#last));
    this.#last = now;
    this.#paint?.(glows);
    this.#frame = isSettled ? undefined : requestAnimationFrame((next) => this.#draw(next));
  }
}
