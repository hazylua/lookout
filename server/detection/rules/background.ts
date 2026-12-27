import type { Grid } from "./mask";

const LONGEST_GRID_SIDE = 400;
const STILL_CHANGE = 8;
const STILL_SECONDS = 5;
const MOVING_SECONDS = 30;
const SETTLING_SECONDS = 0.3;
const SETTLES_FOR_MS = 1500;
const LONGEST_GAP_MS = 2000;
const NEW_SCENE_DIFFERENCE = 25;
const NEW_SCENE_SHARE = 0.65;
const SHIFT_SAMPLE_STEP = 5;

export type Differences = { sharp: Float32Array; smooth: () => Float32Array };

export class Background {
  readonly grid: Grid;
  readonly #step: 1 | 2;
  readonly #sourceWidth: number;
  readonly #picture: Uint8Array;
  readonly #previous: Uint8Array;
  readonly #background: Float32Array;
  readonly #sharp: Float32Array;
  readonly #smooth: Float32Array;
  readonly #histogram = new Uint32Array(511);
  #lastTime = -Infinity;
  #settlesUntil = 0;

  constructor({ width, height }: Grid) {
    this.#step = Math.max(width, height) > LONGEST_GRID_SIDE ? 2 : 1;
    this.#sourceWidth = width;
    this.grid = { width: Math.floor(width / this.#step), height: Math.floor(height / this.#step) };
    const pixels = this.grid.width * this.grid.height;
    this.#picture = new Uint8Array(pixels);
    this.#previous = new Uint8Array(pixels);
    this.#background = new Float32Array(pixels);
    this.#sharp = new Float32Array(pixels);
    this.#smooth = new Float32Array(pixels);
  }

  compare(luma: Uint8Array, time: number): Differences | undefined {
    this.#previous.set(this.#picture);
    this.#read(luma);
    const gap = time - this.#lastTime;
    this.#lastTime = time;
    if (gap > LONGEST_GAP_MS) {
      this.#restart(time);
      return undefined;
    }
    const seconds = Math.max(0, gap) / 1000;
    if (time < this.#settlesUntil) {
      this.#learn(share(seconds, SETTLING_SECONDS), share(seconds, SETTLING_SECONDS));
      return undefined;
    }
    if (this.#subtract() > NEW_SCENE_SHARE) {
      this.#restart(time);
      return undefined;
    }
    this.#learn(share(seconds, STILL_SECONDS), share(seconds, MOVING_SECONDS));
    let isSmoothed = false;
    return {
      sharp: this.#sharp,
      smooth: () => {
        if (!isSmoothed) smoothen(this.#sharp, this.#smooth, this.grid);
        isSmoothed = true;
        return this.#smooth;
      },
    };
  }

  #restart(time: number) {
    this.#background.set(this.#picture);
    this.#settlesUntil = time + SETTLES_FOR_MS;
  }

  #read(luma: Uint8Array) {
    const { width, height } = this.grid;
    const across = this.#sourceWidth;
    if (this.#step === 1) {
      this.#picture.set(luma.subarray(0, width * height));
      return;
    }
    for (let row = 0, to = 0; row < height; row++) {
      let from = row * 2 * across;
      for (let column = 0; column < width; column++, from += 2, to++) {
        this.#picture[to] =
          ((luma[from] as number) +
            (luma[from + 1] as number) +
            (luma[from + across] as number) +
            (luma[from + across + 1] as number) +
            2) >>
          2;
      }
    }
  }

  #learn(whenStill: number, whenMoving: number) {
    const picture = this.#picture;
    const previous = this.#previous;
    const background = this.#background;
    for (let index = 0; index < picture.length; index++) {
      const now = picture[index] as number;
      const change = now - (previous[index] as number);
      const rate = change <= STILL_CHANGE && change >= -STILL_CHANGE ? whenStill : whenMoving;
      const before = background[index] as number;
      background[index] = before + (now - before) * rate;
    }
  }

  #subtract(): number {
    const picture = this.#picture;
    const background = this.#background;
    const sharp = this.#sharp;
    const shift = this.#findSharedChange();
    let different = 0;
    for (let index = 0; index < picture.length; index++) {
      const difference = (picture[index] as number) - (background[index] as number) - shift;
      sharp[index] = difference;
      if (difference > NEW_SCENE_DIFFERENCE || difference < -NEW_SCENE_DIFFERENCE) different++;
    }
    return different / picture.length;
  }

  #findSharedChange(): number {
    const picture = this.#picture;
    const background = this.#background;
    const histogram = this.#histogram.fill(0);
    let count = 0;
    for (let index = 0; index < picture.length; index += SHIFT_SAMPLE_STEP, count++) {
      const difference = (picture[index] as number) - (background[index] as number);
      const bin = Math.round(difference) + 255;
      histogram[bin] = (histogram[bin] as number) + 1;
    }
    let bin = 0;
    for (let seen = histogram[0] as number; seen * 2 < count;) seen += histogram[++bin] as number;
    return bin - 255;
  }
}

function share(seconds: number, within: number): number {
  return 1 - Math.exp(-seconds / within);
}

function smoothen(from: Float32Array, to: Float32Array, { width, height }: Grid) {
  to.fill(0);
  for (let row = 1; row < height - 1; row++) {
    const middle = row * width;
    const columnSum = (index: number) =>
      (from[index - width] as number) + (from[index] as number) + (from[index + width] as number);
    let left = columnSum(middle);
    let center = columnSum(middle + 1);
    for (let index = middle + 1; index < middle + width - 1; index++) {
      const right = columnSum(index + 1);
      to[index] = (left + center + right) / 9;
      left = center;
      center = right;
    }
  }
}
