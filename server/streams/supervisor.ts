import type { StreamFailure, StreamState } from "../../shared/streams";
import { classifyFailure, isPermanent } from "./rules/failures";
import { retryDelay, SETTLED_AFTER_MS } from "./rules/retry";

export type Timing = {
  firstOutputMs: number;
  silenceMs: number;
  settledMs: number;
  stopMs: number;
  retryDelay: (failuresInARow: number, permanent: boolean) => number;
};

const TIMING: Timing = {
  firstOutputMs: 20_000,
  silenceMs: 10_000,
  settledMs: SETTLED_AFTER_MS,
  stopMs: 3000,
  retryDelay,
};

const LONGEST_MESSAGE = 4096;

export type SupervisorParts = {
  command: () => string[];
  onStart?: () => void;
  onOutput: (chunk: Uint8Array) => void;
  onState: (state: StreamState, failure?: StreamFailure) => void;
  timing?: Partial<Timing>;
};

type Child = Bun.Subprocess<"ignore", "pipe", "pipe">;
type Job = { wanted: boolean; failures: number; child?: Child | undefined; wake?: () => void };

/** Keeps one ffmpeg process running until it's told to stop. */
export class Supervisor {
  readonly #parts: SupervisorParts;
  readonly #timing: Timing;
  #job: Job | undefined;
  #ended: Promise<void> = Promise.resolve();

  constructor(parts: SupervisorParts) {
    this.#parts = parts;
    this.#timing = { ...TIMING, ...parts.timing };
  }

  start() {
    if (this.#job !== undefined) return;
    const job: Job = { wanted: true, failures: 0 };
    this.#job = job;
    this.#parts.onState("connecting");
    this.#ended = this.#ended.then(() => this.#run(job));
  }

  retryNow() {
    const job = this.#job;
    if (job?.wake === undefined) return;
    job.failures = 0;
    this.#parts.onState("connecting");
    job.wake();
  }

  async stop() {
    const job = this.#job;
    const ended = this.#ended;
    this.#job = undefined;
    if (job !== undefined) {
      job.wanted = false;
      job.wake?.();
      if (job.child !== undefined) void this.#end(job.child);
    }
    await ended;
  }

  async #run(job: Job) {
    while (job.wanted) {
      const startedAt = Date.now();
      // oxlint-disable-next-line no-await-in-loop -- one process at a time
      const failure = await this.#runOnce(job);
      if (!job.wanted) return;
      job.failures = Date.now() - startedAt > this.#timing.settledMs ? 1 : job.failures + 1;
      const permanent = isPermanent(failure);
      this.#parts.onState(permanent ? "error" : "reconnecting", failure);
      // oxlint-disable-next-line no-await-in-loop -- waits before the next try
      await sleep(job, this.#timing.retryDelay(job.failures, permanent));
    }
  }

  async #runOnce(job: Job): Promise<StreamFailure> {
    let child: Child;
    try {
      child = Bun.spawn(this.#parts.command(), {
        stdin: "ignore",
        stdout: "pipe",
        stderr: "pipe",
        windowsHide: true,
      });
    } catch {
      return { code: "toolMissing" };
    }
    job.child = child;
    this.#parts.onStart?.();

    const startedAt = Date.now();
    let lastOutputAt: number | undefined;
    let ourReason: StreamFailure | undefined;
    const giveUp = (reason: StreamFailure) => {
      if (ourReason !== undefined) return;
      ourReason = reason;
      void this.#end(child);
    };
    const watch = setInterval(
      () => {
        const now = Date.now();
        if (lastOutputAt === undefined) {
          if (now - startedAt > this.#timing.firstOutputMs) giveUp({ code: "timedOut" });
        } else if (now - lastOutputAt > this.#timing.silenceMs) giveUp({ code: "stalled" });
      },
      Math.min(1000, this.#timing.silenceMs / 2),
    );

    const messages = readTail(child.stderr);
    try {
      for await (const chunk of child.stdout) {
        if (!job.wanted) continue;
        if (lastOutputAt === undefined) this.#parts.onState("live");
        lastOutputAt = Date.now();
        this.#parts.onOutput(chunk);
      }
    } catch (error) {
      giveUp({ code: "failed", detail: error instanceof Error ? error.message : String(error) });
    }
    await child.exited;
    clearInterval(watch);
    job.child = undefined;
    return ourReason ?? classifyFailure(await messages);
  }

  async #end(child: Child) {
    child.kill("SIGTERM");
    const force = setTimeout(() => child.kill("SIGKILL"), this.#timing.stopMs);
    await child.exited;
    clearTimeout(force);
  }
}

function sleep(job: Job, ms: number): Promise<void> {
  return new Promise((resolve) => {
    const wake = () => {
      clearTimeout(timer);
      delete job.wake;
      resolve();
    };
    const timer = setTimeout(wake, ms);
    job.wake = wake;
  });
}

async function readTail(stream: ReadableStream<Uint8Array>): Promise<string> {
  const decoder = new TextDecoder();
  let text = "";
  for await (const chunk of stream) {
    text = (text + decoder.decode(chunk, { stream: true })).slice(-LONGEST_MESSAGE);
  }
  return text;
}
