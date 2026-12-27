import { mkdirSync } from "node:fs";
import { join } from "node:path";
import { createInterface } from "node:readline/promises";
import { Writable } from "node:stream";

import { MIN_PASSWORD_LENGTH } from "../../shared/session";
import { isLongEnough, setPassword } from "../auth";
import { migrate, openDatabase } from "../shared/database";
import { readConfig } from "./config";
import { MIGRATIONS } from "./migrations";

const password = process.stdin.isTTY ? await askTwice() : await readPiped();
if (password === undefined) {
  console.error("The passwords differ.");
  process.exit(1);
}
if (!isLongEnough(password)) {
  console.error(
    `Use at least ${MIN_PASSWORD_LENGTH} characters. A few random words make a strong one.`,
  );
  process.exit(1);
}

const { dataDir } = readConfig(process.env);
mkdirSync(dataDir, { recursive: true });
const database = openDatabase(join(dataDir, "lookout.sqlite"));
migrate(database, MIGRATIONS);
await setPassword(database, password);
database.close();
console.log("Password saved. Restart lookout if it's running.");

async function askTwice(): Promise<string | undefined> {
  console.log("New password:");
  const first = await readHidden();
  console.log("Repeat it:");
  return first === (await readHidden()) ? first : undefined;
}

async function readHidden(): Promise<string> {
  const silent = new Writable({ write: (_chunk, _encoding, done) => done() });
  const reader = createInterface({ input: process.stdin, output: silent, terminal: true });
  try {
    return await reader.question("");
  } finally {
    reader.close();
  }
}

async function readPiped(): Promise<string> {
  return (await Bun.stdin.text()).replace(/\r?\n$/, "");
}
