import { afterEach, expect, test } from "bun:test";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const cleanups: (() => Promise<void>)[] = [];
afterEach(async () => {
  await Promise.all(cleanups.splice(0).map((cleanUp) => cleanUp()));
});

function run(variables: Record<string, string>) {
  const dataDir = mkdtempSync(join(tmpdir(), "lookout-"));
  const program = Bun.spawn([process.execPath, join(import.meta.dir, "main.ts")], {
    env: { ...process.env, HOST: "127.0.0.1", DATA_DIR: dataDir, ...variables },
    stdin: "pipe",
    stdout: "ignore",
    stderr: "pipe",
  });
  cleanups.push(async () => {
    program.kill();
    await program.exited;
    rmSync(dataDir, { recursive: true, force: true });
  });
  return program;
}

async function readUntil(output: ReadableStream<Uint8Array>, event: string) {
  let text = "";
  const decoder = new TextDecoder();
  for await (const chunk of output) {
    text += decoder.decode(chunk, { stream: true });
    const line = text.split("\n").find((candidate) => candidate.includes(`"${event}"`));
    if (line?.endsWith("}")) return JSON.parse(line) as { port: number };
  }
  throw new Error(`the server ended without ${event}`);
}

test("stops when the desktop app that started it is gone", async () => {
  const program = run({ PORT: "0", DESKTOP_KEY: "key" });
  await readUntil(program.stderr, "server.started");
  await program.stdin.end();
  expect(await program.exited).toBe(0);
});

test("says that its port is taken, also by a program that only this computer sees", async () => {
  using other = Bun.serve({ hostname: "127.0.0.1", port: 0, fetch: () => new Response() });
  const { port = 0 } = other;
  const program = run({ PORT: String(port), HOST: "0.0.0.0" });
  expect(await readUntil(program.stderr, "server.portTaken")).toMatchObject({ port });
  expect(await program.exited).toBe(1);
});
