import { test, before, after, beforeEach } from "node:test";
import assert from "node:assert/strict";
import request from "supertest";
import { resetDb, closePool, registerUser } from "./helpers.js";
import { createApp } from "../src/app.js";
import { query } from "../src/db.js";
import { todayString } from "../src/dates.js";

const app = createApp();
const day = (offset = 0) => {
  const d = new Date(`${todayString()}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + offset);
  return d.toISOString().slice(0, 10);
};
const auth = (t) => ({ Authorization: `Bearer ${t}` });
const add = (token, body) => request(app).post("/api/readings").set(auth(token)).send(body);

before(resetDb);
beforeEach(resetDb);
after(closePool);

test("register hashes the password and login returns a token", async () => {
  const { res, body } = await registerUser(request, app, { email: "Asha@Example.com" });
  assert.equal(res.status, 201);
  const { rows } = await query("SELECT password_hash, email FROM users");
  assert.equal(rows[0].email, "asha@example.com");
  assert.notEqual(rows[0].password_hash, body.password);
  assert.match(rows[0].password_hash, /^\$2[aby]\$/);

  const login = await request(app).post("/api/auth/login").send({ email: "asha@example.com", password: body.password });
  assert.equal(login.status, 200);
  assert.ok(login.body.token);
  const bad = await request(app).post("/api/auth/login").send({ email: "asha@example.com", password: "wrongpass1" });
  assert.equal(bad.status, 401);
});

test("register rejects duplicates and weak input", async () => {
  await registerUser(request, app, { email: "dup@example.com" });
  const dup = await request(app).post("/api/auth/register").send({ name: "B", email: "dup@example.com", password: "password123" });
  assert.equal(dup.status, 409);
  const weak = await request(app).post("/api/auth/register").send({ name: "", email: "nope", password: "123" });
  assert.equal(weak.status, 400);
  assert.ok(weak.body.errors.name && weak.body.errors.email && weak.body.errors.password);
});

test("readings need a login", async () => {
  const res = await request(app).get("/api/readings");
  assert.equal(res.status, 401);
});

test("validation messages match the spec", async () => {
  const { token } = await registerUser(request, app);
  let res = await add(token, { date: day(), slot: "morning_fasting" });
  assert.equal(res.status, 400);
  assert.equal(res.body.errors.value, "Please enter a glucose value.");

  for (const value of [39, 601, 100.5, "abc"]) {
    res = await add(token, { date: day(), slot: "morning_fasting", value });
    assert.equal(res.status, 400, `value ${value}`);
    assert.equal(res.body.errors.value, "Value must be between 40 and 600 mg/dl.");
  }
  for (const value of [40, 600]) {
    res = await add(token, { date: day(-value), slot: "morning_fasting", value });
    assert.equal(res.status, 201, `value ${value}`);
  }

  res = await add(token, { date: day(1), slot: "morning_fasting", value: 100 });
  assert.equal(res.status, 400);
  assert.equal(res.body.errors.date, "Date cannot be in the future.");
});

test("only one reading per slot per day", async () => {
  const { token } = await registerUser(request, app);
  assert.equal((await add(token, { date: day(), slot: "after_lunch", value: 120 })).status, 201);
  const res = await add(token, { date: day(), slot: "after_lunch", value: 130 });
  assert.equal(res.status, 409);
  assert.equal(res.body.error, "You already have an After lunch reading for this date.");
  // same slot on another day is fine
  assert.equal((await add(token, { date: day(-1), slot: "after_lunch", value: 130 })).status, 201);
});

test("maximum 4 readings per day", async () => {
  const { token } = await registerUser(request, app);
  for (const slot of ["morning_fasting", "after_breakfast", "after_lunch", "after_dinner"]) {
    assert.equal((await add(token, { date: day(), slot, value: 100 })).status, 201);
  }
  // Force a fifth row in directly, to check the limit rule even though slots already prevent it.
  await query("ALTER TABLE readings DROP CONSTRAINT readings_user_id_reading_date_slot_key");
  try {
    const res = await add(token, { date: day(), slot: "after_dinner", value: 100 });
    assert.equal(res.status, 409);
    assert.equal(res.body.error, "You can add only 4 readings per day.");
  } finally {
    await query("DELETE FROM readings");
    await query("ALTER TABLE readings ADD CONSTRAINT readings_user_id_reading_date_slot_key UNIQUE (user_id, reading_date, slot)");
  }
});

test("users only see and change their own readings", async () => {
  const a = await registerUser(request, app);
  const b = await registerUser(request, app);
  const created = await add(a.token, { date: day(), slot: "morning_fasting", value: 99 });
  const id = created.body.reading.id;

  const listB = await request(app).get("/api/readings").set(auth(b.token));
  assert.equal(listB.body.total, 0);
  assert.equal((await request(app).put(`/api/readings/${id}`).set(auth(b.token)).send({ date: day(), slot: "morning_fasting", value: 150 })).status, 404);
  assert.equal((await request(app).delete(`/api/readings/${id}`).set(auth(b.token))).status, 404);
  const listA = await request(app).get("/api/readings").set(auth(a.token));
  assert.equal(listA.body.total, 1);
  assert.equal(listA.body.readings[0].value, 99);
});

test("edit and delete a reading, edit cannot collide with another slot", async () => {
  const { token } = await registerUser(request, app);
  const r1 = (await add(token, { date: day(), slot: "morning_fasting", value: 90 })).body.reading;
  await add(token, { date: day(), slot: "after_lunch", value: 130 });

  let res = await request(app).put(`/api/readings/${r1.id}`).set(auth(token)).send({ date: day(), slot: "morning_fasting", value: 95 });
  assert.equal(res.status, 200, "saving the same slot onto itself is allowed");
  assert.equal(res.body.reading.value, 95);

  res = await request(app).put(`/api/readings/${r1.id}`).set(auth(token)).send({ date: day(), slot: "after_lunch", value: 95 });
  assert.equal(res.status, 409);

  res = await request(app).delete(`/api/readings/${r1.id}`).set(auth(token));
  assert.equal(res.status, 204);
  const list = await request(app).get("/api/readings").set(auth(token));
  assert.equal(list.body.total, 1);
});

test("pagination on GET /readings", async () => {
  const { token } = await registerUser(request, app);
  for (let i = 0; i < 5; i++) await add(token, { date: day(-i), slot: "morning_fasting", value: 100 + i });
  const res = await request(app).get("/api/readings?page=2&limit=2").set(auth(token));
  assert.equal(res.body.readings.length, 2);
  assert.equal(res.body.total, 5);
  assert.equal(res.body.totalPages, 3);
});

test("daily report: highest, lowest, average to 1 decimal, count, listed readings", async () => {
  const { token } = await registerUser(request, app);
  await add(token, { date: day(), slot: "morning_fasting", value: 100 });
  await add(token, { date: day(), slot: "after_breakfast", value: 151 });
  await add(token, { date: day(), slot: "after_lunch", value: 130 });
  const res = await request(app).get(`/api/reports/daily?date=${day()}`).set(auth(token));
  assert.equal(res.status, 200);
  assert.equal(res.body.highest, 151);
  assert.equal(res.body.lowest, 100);
  assert.equal(res.body.average, 127); // 381 / 3
  assert.equal(res.body.count, 3);
  assert.deepEqual(res.body.readings.map((r) => r.slotLabel), ["Morning (fasting)", "After breakfast", "After lunch"]);
});

test("average rounds to one decimal", async () => {
  const { token } = await registerUser(request, app);
  await add(token, { date: day(), slot: "morning_fasting", value: 100 });
  await add(token, { date: day(), slot: "after_breakfast", value: 101 });
  await add(token, { date: day(), slot: "after_lunch", value: 101 });
  const res = await request(app).get(`/api/reports/daily?date=${day()}`).set(auth(token));
  assert.equal(res.body.average, 100.7); // 302 / 3 = 100.666...
});

test("empty report returns zero count and null stats", async () => {
  const { token } = await registerUser(request, app);
  const res = await request(app).get(`/api/reports/daily?date=${day()}`).set(auth(token));
  assert.equal(res.body.count, 0);
  assert.equal(res.body.highest, null);
  assert.equal(res.body.average, null);
});

test("month to date and monthly reports use the right ranges", async () => {
  const { token } = await registerUser(request, app);
  const user = await query("SELECT id FROM users LIMIT 1");
  const id = user.rows[0].id;
  const rows = [
    ["2026-09-30", "morning_fasting", 200], // previous month, last day
    ["2026-09-01", "morning_fasting", 100], // previous month, first day
    ["2026-08-31", "morning_fasting", 500], // outside
    ["2026-10-01", "morning_fasting", 120],
    ["2026-10-15", "morning_fasting", 140],
    ["2026-10-16", "morning_fasting", 400], // after selected date
  ];
  for (const [d, s, v] of rows) await query("INSERT INTO readings (user_id, reading_date, slot, value) VALUES ($1,$2,$3,$4)", [id, d, s, v]);

  // Past dates are always valid whatever today is.
  const mtd = await request(app).get("/api/reports/mtd?date=2026-10-15").set(auth(token));
  assert.equal(mtd.body.from, "2026-10-01");
  assert.equal(mtd.body.to, "2026-10-15");
  assert.equal(mtd.body.count, 2);
  assert.equal(mtd.body.average, 130);

  const monthly = await request(app).get("/api/reports/monthly?date=2026-10-15").set(auth(token));
  assert.equal(monthly.body.from, "2026-09-01");
  assert.equal(monthly.body.to, "2026-09-30");
  assert.equal(monthly.body.count, 2);
  assert.equal(monthly.body.highest, 200);
  assert.equal(monthly.body.lowest, 100);
  assert.equal(monthly.body.average, 150);
});
