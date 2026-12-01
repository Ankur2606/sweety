import "dotenv/config";
import bcrypt from "bcryptjs";
import { query, closePool } from "./db.js";
import { migrate } from "./migrate.js";
import { SLOT_KEYS } from "./slots.js";
import { todayString } from "./dates.js";

export const DEMO_EMAIL = "demo@sweety.app";
export const DEMO_PASSWORD = "demo12345";

const addDays = (dateStr, n) => {
  const d = new Date(`${dateStr}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
};

// Small deterministic generator so the seed data looks the same on every run.
let seedState = 42;
const rand = () => ((seedState = (seedState * 1664525 + 1013904223) % 4294967296) / 4294967296);

export async function seed() {
  await migrate();
  const hash = await bcrypt.hash(DEMO_PASSWORD, 10);
  const { rows } = await query(
    `INSERT INTO users (name, email, password_hash) VALUES ('Demo Patient', $1, $2)
     ON CONFLICT (email) DO UPDATE SET password_hash = EXCLUDED.password_hash RETURNING id`,
    [DEMO_EMAIL, hash]
  );
  const userId = rows[0].id;
  await query("DELETE FROM readings WHERE user_id = $1", [userId]);

  const base = { morning_fasting: 105, after_breakfast: 150, after_lunch: 140, after_dinner: 145 };
  const today = todayString();
  let inserted = 0;
  // About 70 days of history, so the monthly and month to date reports both have data.
  for (let back = 0; back < 70; back++) {
    const date = addDays(today, -back);
    // Skip a reading here and there so the days are not all identical.
    const slots = SLOT_KEYS.filter(() => rand() > 0.15);
    for (const slot of slots) {
      const value = Math.round(base[slot] + (rand() - 0.5) * 60);
      await query("INSERT INTO readings (user_id, reading_date, slot, value) VALUES ($1, $2, $3, $4)", [userId, date, slot, value]);
      inserted++;
    }
  }
  return { userId, inserted };
}

import { fileURLToPath } from "node:url";
if (process.argv[1] === fileURLToPath(import.meta.url)) {
  seed()
    .then(({ inserted }) => console.log(`Seeded ${inserted} readings. Log in with ${DEMO_EMAIL} / ${DEMO_PASSWORD}`))
    .catch((err) => {
      console.error(err);
      process.exitCode = 1;
    })
    .finally(closePool);
}
