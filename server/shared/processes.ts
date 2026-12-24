import type { Subprocess } from "bun";

export type Finished = { output: Uint8Array; messages: string; exitCode: number };

export async function runBriefly(
  command: string[],
  { withinMs, input }: { withinMs: number; input?: Uint8Array },
): Promise<Finished | undefined> {
  const child = Bun.spawn(command, {
    stdin: input ?? "ignore",
    stdout: "pipe",
    stderr: "pipe",
    windowsHide: true,
  });
  const finished = Promise.all([
    new Response(child.stdout).bytes(),
    new Response(child.stderr).text(),
    child.exited,
  ]).then(([output, messages, exitCode]): Finished => ({ output, messages, exitCode }));
  let timer: ReturnType<typeof setTimeout> | undefined;
  const limit = new Promise<undefined>((resolve) => {
    timer = setTimeout(resolve, withinMs);
  });
  const result = await Promise.race([finished, limit]);
  clearTimeout(timer);
  if (result === undefined) void endWithDescendants(child, 0);
  return result;
}

export async function endWithDescendants(child: Subprocess, graceMs: number): Promise<void> {
  if (child.exitCode !== null || child.signalCode !== null) return;
  if (process.platform === "win32") {
    await endWindowsTree(child.pid);
    child.kill();
    await child.exited;
    return;
  }
  child.kill("SIGTERM");
  const force = setTimeout(() => child.kill("SIGKILL"), graceMs);
  await child.exited;
  clearTimeout(force);
}

async function endWindowsTree(pid: number) {
  const command = ["taskkill", "/PID", String(pid), "/T", "/F"];
  await Bun.spawn(command, {
    stdin: "ignore",
    stdout: "ignore",
    stderr: "ignore",
    windowsHide: true,
  }).exited;
}
