import "dotenv/config";
import { fileURLToPath } from "node:url";
import { query, closePool } from "./db.js";
import { schemaSql } from "./schema.js";

export async function migrate() {
  await query(schemaSql);
}

// import.meta.url is undefined when the function bundler turns this file into CommonJS.
const isMain = Boolean(import.meta.url) && process.argv[1] === fileURLToPath(import.meta.url);
if (isMain) {
  migrate()
    .then(() => console.log("Database schema is ready."))
    .catch((err) => {
      console.error(err);
      process.exitCode = 1;
    })
    .finally(closePool);
}
