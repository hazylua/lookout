import { expect, test } from "bun:test";

import { endWithDescendants, runBriefly } from "./processes";

const STAY = "setInterval(() => {}, 1000)";
const isWindows = process.platform === "win32";

function script(code: string): string[] {
  return [process.execPath, "-e", code];
}

function isRunning(pid: number): boolean {
  try {
    return process.kill(pid, 0);
  } catch {
    return false;
  }
}

async function startLauncher() {
  const program = JSON.stringify(script(`console.log(process.pid); ${STAY}`));
  const child = Bun.spawn(
    script(`Bun.spawn(${program}, { stdout: "inherit", stdin: "ignore" }); ${STAY}`),
    { stdin: "ignore", stdout: "pipe", stderr: "ignore" },
  );
  const reader = child.stdout.getReader();
  const { value } = await reader.read();
  return { launcher: child, programPid: Number(new TextDecoder().decode(value)) };
}

test("gives a program's output, messages and exit code", async () => {
  const code = "process.stdout.write(await Bun.stdin.text()); console.error('no'); process.exit(3)";
  const input = new TextEncoder().encode("picture");
  const result = await runBriefly(script(code), { withinMs: 4000, input });
  expect(new TextDecoder().decode(result?.output)).toBe("picture");
  expect(result?.messages.trim()).toBe("no");
  expect(result?.exitCode).toBe(3);
});

test("doesn't wait past the limit", async () => {
  const startedAt = Date.now();
  expect(await runBriefly(script(STAY), { withinMs: 200 })).toBeUndefined();
  expect(Date.now() - startedAt).toBeLessThan(1500);
});

test.if(isWindows)("on Windows, ends the program that a launcher started", async () => {
  const { launcher, programPid } = await startLauncher();
  expect(isRunning(programPid)).toBe(true);
  await endWithDescendants(launcher, 500);
  await Bun.sleep(100);
  expect(isRunning(programPid)).toBe(false);
});
