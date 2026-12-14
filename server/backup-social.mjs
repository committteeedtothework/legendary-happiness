import { DatabaseSync, backup } from "node:sqlite";
import { mkdir, rename, rm } from "node:fs/promises";
import { randomUUID } from "node:crypto";
import { dirname, resolve } from "node:path";

process.umask(0o077);
const source = resolve(process.env.SOCIAL_DB || "data/friends.sqlite");
const destination = process.argv[2] && resolve(process.argv[2]);
if (!destination || destination === source)
  throw Error("Pass a separate destination for the SQLite backup.");
const temporary = destination + "." + randomUUID() + ".tmp";
await mkdir(dirname(destination), { recursive: true });
const db = new DatabaseSync(source, { readOnly: true, timeout: 5000 });
try {
  await backup(db, temporary);
  const saved = new DatabaseSync(temporary, { readOnly: true });
  try {
    if (saved.prepare("PRAGMA quick_check").get().quick_check !== "ok")
      throw Error("Backup integrity check failed.");
  } finally {
    saved.close();
  }
  await rename(temporary, destination);
  console.log(`Account database backed up to ${destination}`);
} finally {
  db.close();
  await rm(temporary, { force: true });
}
