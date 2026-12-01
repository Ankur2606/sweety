import pg from "pg";

// Return DATE columns as plain "YYYY-MM-DD" strings instead of JS Date objects.
pg.types.setTypeParser(1082, (v) => v);
// Return bigint (COUNT) as numbers, our counts are small.
pg.types.setTypeParser(20, (v) => parseInt(v, 10));

let pool;

export function getPool() {
  if (!pool) {
    // NETLIFY_DATABASE_URL is set automatically by Netlify DB, DATABASE_URL is used everywhere else.
    const connectionString = process.env.DATABASE_URL || process.env.NETLIFY_DATABASE_URL;
    if (!connectionString) throw new Error("DATABASE_URL is not set");
    const hosted = /sslmode=require|neon\.tech/.test(connectionString);
    const ssl = process.env.DATABASE_SSL === "true" || hosted ? { rejectUnauthorized: false } : undefined;
    pool = new pg.Pool({ connectionString, ssl, max: 5 });
  }
  return pool;
}

export async function closePool() {
  if (pool) {
    await pool.end();
    pool = undefined;
  }
}

export const query = (text, params) => getPool().query(text, params);
