import express from "express";
import cors from "cors";
import bcrypt from "bcryptjs";
import { query } from "./db.js";
import { signToken, requireAuth } from "./auth.js";
import { SLOT_KEYS, SLOTS, MAX_READINGS_PER_DAY } from "./slots.js";
import { isValidDateString, isFuture, reportRange, todayString } from "./dates.js";
import { validateReadingInput, duplicateSlotMessage, dailyLimitMessage } from "./validate.js";

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

const publicUser = (u) => ({ id: u.id, name: u.name, email: u.email });
const readingRow = (r) => ({
  id: r.id,
  date: r.reading_date,
  slot: r.slot,
  slotLabel: SLOTS[r.slot],
  value: r.value,
});

export function createApp() {
  const app = express();
  app.use(cors());
  // serverless-http hands the body over as a raw Buffer, so parse that case here.
  app.use((req, res, next) => {
    if (Buffer.isBuffer(req.body)) {
      try {
        req.body = req.body.length ? JSON.parse(req.body.toString("utf8")) : {};
      } catch {
        return res.status(400).json({ error: "The request body is not valid JSON." });
      }
    }
    next();
  });
  app.use(express.json());

  app.get("/api/health", (_req, res) => res.json({ ok: true }));

  // ---------- Auth ----------
  app.post("/api/auth/register", async (req, res, next) => {
    try {
      const name = String(req.body?.name ?? "").trim();
      const email = String(req.body?.email ?? "").trim().toLowerCase();
      const password = String(req.body?.password ?? "");
      const errors = {};
      if (!name) errors.name = "Please enter your name.";
      if (!EMAIL_RE.test(email)) errors.email = "Please enter a valid email address.";
      if (password.length < 8) errors.password = "Password must be at least 8 characters.";
      if (Object.keys(errors).length) return res.status(400).json({ error: "Please fix the highlighted fields.", errors });

      const hash = await bcrypt.hash(password, 10);
      try {
        const { rows } = await query(
          "INSERT INTO users (name, email, password_hash) VALUES ($1, $2, $3) RETURNING id, name, email",
          [name, email, hash]
        );
        return res.status(201).json({ token: signToken(rows[0]), user: publicUser(rows[0]) });
      } catch (err) {
        if (err.code === "23505") {
          return res.status(409).json({ error: "An account with this email already exists.", errors: { email: "An account with this email already exists." } });
        }
        throw err;
      }
    } catch (err) {
      next(err);
    }
  });

  app.post("/api/auth/login", async (req, res, next) => {
    try {
      const email = String(req.body?.email ?? "").trim().toLowerCase();
      const password = String(req.body?.password ?? "");
      const { rows } = await query("SELECT * FROM users WHERE email = $1", [email]);
      const user = rows[0];
      const ok = user && (await bcrypt.compare(password, user.password_hash));
      if (!ok) return res.status(401).json({ error: "Incorrect email or password." });
      res.json({ token: signToken(user), user: publicUser(user) });
    } catch (err) {
      next(err);
    }
  });

  app.get("/api/auth/me", requireAuth, async (req, res, next) => {
    try {
      const { rows } = await query("SELECT id, name, email FROM users WHERE id = $1", [req.userId]);
      if (!rows[0]) return res.status(401).json({ error: "Please log in to continue." });
      res.json({ user: rows[0] });
    } catch (err) {
      next(err);
    }
  });

  // ---------- Readings ----------
  app.get("/api/meta", (_req, res) =>
    res.json({
      slots: SLOT_KEYS.map((key) => ({ key, label: SLOTS[key] })),
      today: todayString(),
    })
  );

  // GET /api/readings?date=YYYY-MM-DD&page=1&limit=20
  app.get("/api/readings", requireAuth, async (req, res, next) => {
    try {
      const page = Math.max(1, parseInt(req.query.page, 10) || 1);
      const limit = Math.min(100, Math.max(1, parseInt(req.query.limit, 10) || 20));
      const where = ["user_id = $1"];
      const params = [req.userId];
      if (req.query.date !== undefined) {
        if (!isValidDateString(req.query.date)) return res.status(400).json({ error: "Please enter a valid date." });
        params.push(req.query.date);
        where.push(`reading_date = $${params.length}`);
      }
      const clause = where.join(" AND ");
      const total = (await query(`SELECT COUNT(*) AS c FROM readings WHERE ${clause}`, params)).rows[0].c;
      const { rows } = await query(
        `SELECT * FROM readings WHERE ${clause}
         ORDER BY reading_date DESC, array_position(ARRAY['morning_fasting','after_breakfast','after_lunch','after_dinner'], slot)
         LIMIT ${limit} OFFSET ${(page - 1) * limit}`,
        params
      );
      res.json({ readings: rows.map(readingRow), page, limit, total, totalPages: Math.max(1, Math.ceil(total / limit)) });
    } catch (err) {
      next(err);
    }
  });

  async function checkBusinessRules(userId, { date, slot }, excludeId = null) {
    const { rows } = await query(
      "SELECT id, slot FROM readings WHERE user_id = $1 AND reading_date = $2 AND ($3::int IS NULL OR id <> $3)",
      [userId, date, excludeId]
    );
    // A full day is the clearer message, so check it before the duplicate slot rule.
    if (rows.length >= MAX_READINGS_PER_DAY) return { field: "date", message: dailyLimitMessage, status: 409 };
    if (rows.some((r) => r.slot === slot)) return { field: "slot", message: duplicateSlotMessage(slot), status: 409 };
    return null;
  }

  app.post("/api/readings", requireAuth, async (req, res, next) => {
    try {
      const { errors, clean } = validateReadingInput(req.body);
      if (Object.keys(errors).length) return res.status(400).json({ error: Object.values(errors)[0], errors });
      const conflict = await checkBusinessRules(req.userId, clean);
      if (conflict) return res.status(conflict.status).json({ error: conflict.message, errors: { [conflict.field]: conflict.message } });
      try {
        const { rows } = await query(
          "INSERT INTO readings (user_id, reading_date, slot, value) VALUES ($1, $2, $3, $4) RETURNING *",
          [req.userId, clean.date, clean.slot, clean.value]
        );
        res.status(201).json({ reading: readingRow(rows[0]) });
      } catch (err) {
        // Two requests racing past the check above still hit the unique constraint.
        if (err.code === "23505") {
          const msg = duplicateSlotMessage(clean.slot);
          return res.status(409).json({ error: msg, errors: { slot: msg } });
        }
        throw err;
      }
    } catch (err) {
      next(err);
    }
  });

  app.put("/api/readings/:id", requireAuth, async (req, res, next) => {
    try {
      const id = parseInt(req.params.id, 10);
      if (!Number.isInteger(id)) return res.status(404).json({ error: "Reading not found." });
      const existing = await query("SELECT id FROM readings WHERE id = $1 AND user_id = $2", [id, req.userId]);
      if (!existing.rows[0]) return res.status(404).json({ error: "Reading not found." });

      const { errors, clean } = validateReadingInput(req.body);
      if (Object.keys(errors).length) return res.status(400).json({ error: Object.values(errors)[0], errors });
      const conflict = await checkBusinessRules(req.userId, clean, id);
      if (conflict) return res.status(conflict.status).json({ error: conflict.message, errors: { [conflict.field]: conflict.message } });
      try {
        const { rows } = await query(
          "UPDATE readings SET reading_date = $1, slot = $2, value = $3 WHERE id = $4 AND user_id = $5 RETURNING *",
          [clean.date, clean.slot, clean.value, id, req.userId]
        );
        res.json({ reading: readingRow(rows[0]) });
      } catch (err) {
        if (err.code === "23505") {
          const msg = duplicateSlotMessage(clean.slot);
          return res.status(409).json({ error: msg, errors: { slot: msg } });
        }
        throw err;
      }
    } catch (err) {
      next(err);
    }
  });

  app.delete("/api/readings/:id", requireAuth, async (req, res, next) => {
    try {
      const id = parseInt(req.params.id, 10);
      if (!Number.isInteger(id)) return res.status(404).json({ error: "Reading not found." });
      const { rowCount } = await query("DELETE FROM readings WHERE id = $1 AND user_id = $2", [id, req.userId]);
      if (!rowCount) return res.status(404).json({ error: "Reading not found." });
      res.status(204).end();
    } catch (err) {
      next(err);
    }
  });

  // ---------- Reports ----------
  // GET /api/reports/:type?date=YYYY-MM-DD  (type: daily | mtd | monthly)
  app.get("/api/reports/:type", requireAuth, async (req, res, next) => {
    try {
      const type = req.params.type;
      const date = req.query.date ?? todayString();
      if (!["daily", "mtd", "monthly"].includes(type)) return res.status(404).json({ error: "Unknown report." });
      if (!isValidDateString(date)) return res.status(400).json({ error: "Please enter a valid date." });
      if (isFuture(date)) return res.status(400).json({ error: "Date cannot be in the future." });

      const range = reportRange(type, date);
      const { rows } = await query(
        `SELECT * FROM readings WHERE user_id = $1 AND reading_date BETWEEN $2 AND $3
         ORDER BY reading_date, array_position(ARRAY['morning_fasting','after_breakfast','after_lunch','after_dinner'], slot)`,
        [req.userId, range.from, range.to]
      );
      const values = rows.map((r) => r.value);
      const count = values.length;
      const report = {
        type,
        selectedDate: date,
        from: range.from,
        to: range.to,
        count,
        highest: count ? Math.max(...values) : null,
        lowest: count ? Math.min(...values) : null,
        average: count ? Math.round((values.reduce((a, b) => a + b, 0) / count) * 10) / 10 : null,
      };
      if (type === "daily") report.readings = rows.map(readingRow);
      else report.points = rows.map(readingRow); // used for the chart
      res.json(report);
    } catch (err) {
      next(err);
    }
  });

  app.use("/api", (_req, res) => res.status(404).json({ error: "Not found." }));

  // eslint-disable-next-line no-unused-vars
  app.use((err, _req, res, _next) => {
    console.error(err);
    res.status(500).json({ error: "Something went wrong on our side. Please try again." });
  });

  return app;
}
