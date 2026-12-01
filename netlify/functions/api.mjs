// Netlify entry point: runs the same Express app as the local server, as a serverless function.
import serverless from "serverless-http";
import { createApp } from "../../server/src/app.js";
import { migrate } from "../../server/src/migrate.js";

const expressHandler = serverless(createApp(), { basePath: "/.netlify/functions/api" });
let ready;

export const handler = async (event, context) => {
  // Create the tables on the first request after a cold start (safe to repeat).
  ready ??= migrate().catch((err) => {
    ready = undefined;
    throw err;
  });
  await ready;
  return expressHandler(event, context);
};
