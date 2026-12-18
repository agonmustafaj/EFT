import { DatabaseSync } from "node:sqlite";
import { mkdirSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");

export function openDb(path = process.env.EFT_DB || join(root, "data", "eft.sqlite")) {
  mkdirSync(dirname(path), { recursive: true });
  const db = new DatabaseSync(path);
  db.exec("PRAGMA foreign_keys = ON");
  db.exec(readFileSync(join(root, "schema.sql"), "utf8"));
  seedIfEmpty(db);
  return db;
}

export function nowStamp() {
  return new Date().toISOString().slice(0, 19).replace("T", " ");
}

function seedIfEmpty(db) {
  const count = db.prepare("SELECT COUNT(*) AS n FROM sessions").get().n;
  if (count) return;

  const created = nowStamp();
  const insertSession = db.prepare(`
    INSERT INTO sessions (age, title, day, start, end, venue, address, capacity, cents, policy, closed, version, created)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, 1, ?)
  `);
  const insertReg = db.prepare(`
    INSERT INTO registrations (ref, session_id, parent, player, email, phone, status, payment, method, cents, created)
    VALUES (?, ?, ?, ?, ?, '', 'confirmed', 'paid', 'seed', ?, ?)
  `);

  const policy =
    "A spot is confirmed only after payment succeeds. Unpaid registrations do not hold a place. Cancellations are handled by the coach. Contact Elite Feet Training before the session if the player cannot attend.";

  // Sample prices so checkout can run once Stripe keys are added. The coach can edit them in admin.
  const sessions = [
    {
      age: "U8–U9",
      day: "2026-12-20",
      start: "17:00",
      end: "18:00",
      registered: 8,
    },
    {
      age: "U10–U12",
      day: "2026-12-20",
      start: "20:00",
      end: "21:00",
      registered: 10,
    },
  ];

  for (const session of sessions) {
    const result = insertSession.run(
      session.age,
      "Group skills",
      session.day,
      session.start,
      session.end,
      "The Ground",
      "130 Madison St, New York, NY 10002",
      10,
      4500,
      policy,
      created,
    );
    const id = Number(result.lastInsertRowid);
    for (let i = 1; i <= session.registered; i++) {
      insertReg.run(
        `EFT-${id}-SEED-${i}`,
        id,
        `Sample parent ${i}`,
        `Sample player ${i}`,
        `sample${id}-${i}@example.invalid`,
        4500,
        created,
      );
    }
  }
}
