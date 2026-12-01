import "dotenv/config";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { existsSync } from "node:fs";
import express from "express";
import { createApp } from "./app.js";

const app = createApp();

// In production the built React app is served by the same server.
const dist = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../../client/dist");
if (existsSync(dist)) {
  app.use(express.static(dist));
  app.get(/^(?!\/api).*/, (_req, res) => res.sendFile(path.join(dist, "index.html")));
}

const port = process.env.PORT || 4000;
app.listen(port, () => console.log(`Sweety server listening on http://localhost:${port}`));
