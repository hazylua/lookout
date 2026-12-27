import { afterEach, expect, test } from "bun:test";

import type { StreamFailure, StreamState } from "../../shared/streams";
import { Supervisor, type Timing } from "./supervisor";

const running: Supervisor[] = [];
afterEach(async () => {
  await Promise.all(running.splice(0).map((supervisor) => supervisor.stop()));
});

function supervise(script: string, timing: Partial<Timing> = {}) {
  const states: [StreamState, StreamFailure["code"]?][] = [];
  const pids: number[] = [];
  let output = "";
  const supervisor = new Supervisor({
    command: () => [process.execPath, "-e", `console.log(process.pid); ${script}`],
    onOutput: (chunk) => {
      output += new TextDecoder().decode(chunk);
      pids.push(...output.split("\n").filter(Boolean).map(Number));
    },
    onState: (state, failure) => void states.push(failure ? [state, failure.code] : [state]),
    timing: { retryDelay: () => 10, stopMs: 500, ...timing },
  });
  running.push(supervisor);
  return { supervisor, states, pids };
}

async function until(condition: () => boolean) {
  const deadline = Date.now() + 4000;
  while (!condition()) {
    if (Date.now() > deadline) throw new Error("Timed out");
    // oxlint-disable-next-line no-await-in-loop -- polling
    await Bun.sleep(10);
  }
}

function isRunning(pid: number | undefined): boolean {
  try {
    return pid !== undefined && process.kill(pid, 0);
  } catch {
    return false;
  }
}

const STAY = "setInterval(() => {}, 1000)";

test("goes live with the first output and reconnects when the process ends", async () => {
  const { supervisor, states } = supervise("setTimeout(() => process.exit(1), 50)");
  supervisor.start();
  await until(() => states.filter(([state]) => state === "live").length === 2);
  expect(states.slice(0, 4)).toEqual([
    ["connecting"],
    ["live"],
    ["reconnecting", "ended"],
    ["live"],
  ]);
});

test("leaves no process behind when it stops, and reports nothing after", async () => {
  const { supervisor, states, pids } = supervise(STAY);
  supervisor.start();
  await until(() => pids.length > 0);
  expect(isRunning(pids[0])).toBe(true);
  await supervisor.stop();
  expect(isRunning(pids[0])).toBe(false);
  expect(states).toEqual([["connecting"], ["live"]]);
});

test("restarts a process that went quiet", async () => {
  const { supervisor, states, pids } = supervise(STAY, { silenceMs: 200 });
  supervisor.start();
  await until(() => states.some(([, code]) => code === "stalled"));
  expect(isRunning(pids[0])).toBe(false);
});

test("stops trying soon after a failure that will repeat, until told to retry", async () => {
  const { supervisor, states } = supervise(
    "console.error('401 Unauthorized'); setTimeout(() => process.exit(1), 50)",
    { retryDelay: (_, permanent) => (permanent ? 60_000 : 10) },
  );
  supervisor.start();
  await until(() => states.some(([state]) => state === "error"));
  expect(states.at(-1)).toEqual(["error", "unauthorized"]);
  supervisor.retryNow();
  await until(() => states.filter(([state]) => state === "error").length === 2);
});

test("can start again while the last process is still ending", async () => {
  const { supervisor, states, pids } = supervise(STAY);
  supervisor.start();
  await until(() => pids.length > 0);
  const stopped = supervisor.stop();
  supervisor.start();
  await stopped;
  await until(() => states.filter(([state]) => state === "live").length === 2);
  expect(states).toEqual([["connecting"], ["live"], ["connecting"], ["live"]]);
});

test("reports a program that isn't there", async () => {
  const states: (StreamFailure | undefined)[] = [];
  const supervisor = new Supervisor({
    command: () => ["no-such-ffmpeg"],
    onOutput: () => {},
    onState: (_, failure) => void states.push(failure),
  });
  running.push(supervisor);
  supervisor.start();
  await until(() => states.length === 2);
  expect(states[1]).toEqual({ code: "toolMissing" });
});
