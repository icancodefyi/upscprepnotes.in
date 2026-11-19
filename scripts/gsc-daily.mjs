#!/usr/bin/env node
// Pulls daily Google Search Console totals for upscprepnotes.in into the `gscdaily` collection.
// Runs on the VPS from cron each morning. Read-only on Google's side (webmasters.readonly).
//
// Needs the service account key outside the project (GSC_KEY_FILE, default /etc/upscprepnotes/gsc-service-account.json),
// and the app's env file for MONGODB_URI and DB_NAME (UPSC_ENV_FILE, default /opt/upscprepnotes/.env.production).
// Usage: node scripts/gsc-daily.mjs            (last 14 settled days)

import { createSign } from "crypto";
import { readFileSync } from "fs";
import mongoose from "mongoose";

const ENV_FILE = process.env.UPSC_ENV_FILE || "/opt/upscprepnotes/.env.production";
const KEY_FILE = process.env.GSC_KEY_FILE || "/etc/upscprepnotes/gsc-service-account.json";
const SITE = "sc-domain:upscprepnotes.in";
const LAG_DAYS = 3; // Google's data arrives about 2–3 days late
const WINDOW_DAYS = 14;

const envValue = (name) => {
  const line = readFileSync(ENV_FILE, "utf8").split("\n").find((l) => l.startsWith(`${name}=`));
  return line ? line.slice(name.length + 1).replace(/^"|"$/g, "").trim() : "";
};
const day = (d) => d.toISOString().slice(0, 10);
const fail = (msg) => { console.error(`${new Date().toISOString()} FAILED: ${msg}`); process.exit(1); };

async function accessToken(key) {
  const now = Math.floor(Date.now() / 1000);
  const b64 = (o) => Buffer.from(JSON.stringify(o)).toString("base64url");
  const unsigned = `${b64({ alg: "RS256", typ: "JWT" })}.${b64({
    iss: key.client_email, scope: "https://www.googleapis.com/auth/webmasters.readonly", aud: key.token_uri, iat: now, exp: now + 3600,
  })}`;
  const sig = createSign("RSA-SHA256").update(unsigned).sign(key.private_key, "base64url");
  const r = await fetch(key.token_uri, {
    method: "POST",
    headers: { "content-type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({ grant_type: "urn:ietf:params:oauth:grant-type:jwt-bearer", assertion: `${unsigned}.${sig}` }),
  });
  const j = await r.json();
  if (!j.access_token) fail(`token: ${j.error_description || j.error || r.status}`);
  return j.access_token;
}

async function dailyRows(token, startDate, endDate) {
  const r = await fetch(`https://www.googleapis.com/webmasters/v3/sites/${encodeURIComponent(SITE)}/searchAnalytics/query`, {
    method: "POST",
    headers: { authorization: `Bearer ${token}`, "content-type": "application/json" },
    body: JSON.stringify({ startDate, endDate, dimensions: ["date"], rowLimit: 500 }),
  });
  const j = await r.json();
  if (!r.ok) fail(`searchAnalytics ${r.status}: ${j.error?.message || "unknown"}`);
  return j.rows || [];
}

const key = JSON.parse(readFileSync(KEY_FILE, "utf8"));
const uri = envValue("MONGODB_URI");
const dbName = envValue("DB_NAME");
if (!uri || !dbName) fail(`MONGODB_URI or DB_NAME missing in ${ENV_FILE}`);

const end = new Date(Date.now() - LAG_DAYS * 864e5);
const start = new Date(end.getTime() - (WINDOW_DAYS - 1) * 864e5);
const token = await accessToken(key);
const rows = await dailyRows(token, day(start), day(end));

await mongoose.connect(uri, { dbName });
const col = mongoose.connection.db.collection("gscdaily");
const now = new Date();
if (rows.length) {
  await col.bulkWrite(rows.map((r) => ({
    updateOne: {
      filter: { date: r.keys[0] },
      update: { $set: { date: r.keys[0], clicks: r.clicks, impressions: r.impressions, ctr: r.ctr, position: r.position, fetchedAt: now } },
      upsert: true,
    },
  })));
}
await mongoose.disconnect();
console.log(`${now.toISOString()} OK ${rows.length} days (${day(start)} to ${day(end)})`);
