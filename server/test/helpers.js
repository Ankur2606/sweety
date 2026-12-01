import { query, closePool } from "../src/db.js";
import { migrate } from "../src/migrate.js";

process.env.JWT_SECRET ||= "test-secret";
process.env.APP_TIMEZONE ||= "UTC";
process.env.DATABASE_URL ||= process.env.TEST_DATABASE_URL || "postgres://postgres:postgres@localhost:54329/sweety_test";

export async function resetDb() {
  await migrate();
  await query("TRUNCATE readings, users RESTART IDENTITY CASCADE");
}
export { closePool };

export async function registerUser(request, app, overrides = {}) {
  const body = { name: "Asha", email: `asha${Math.random().toString(36).slice(2, 8)}@example.com`, password: "password123", ...overrides };
  const res = await request(app).post("/api/auth/register").send(body);
  return { token: res.body.token, user: res.body.user, res, body };
}
