// Starts a throwaway local PostgreSQL (no Docker or system install needed) for development.
import EmbeddedPostgres from "embedded-postgres";
const pg = new EmbeddedPostgres({ databaseDir: "./.pgdata", user: "postgres", password: "postgres", port: 54329, persistent: true });
import { existsSync } from "node:fs";
if (!existsSync("./.pgdata/PG_VERSION")) await pg.initialise();
await pg.start();
try { await pg.createDatabase("sweety"); } catch {}
try { await pg.createDatabase("sweety_test"); } catch {}
console.log("Local Postgres ready on port 54329 (databases: sweety, sweety_test)");
process.on("SIGINT", async () => { await pg.stop(); process.exit(0); });
process.on("SIGTERM", async () => { await pg.stop(); process.exit(0); });
setInterval(() => {}, 1 << 30);
