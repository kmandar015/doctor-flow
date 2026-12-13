#!/usr/bin/env node
/**
 * Creates a doctor login, or sets a new password for an existing one.
 *
 *   node scripts/create-doctor.mjs --email dr.kulkarni@clinic.in \
 *     --name "Dr. Chinmay Kulkarni" --clinic "Narayana Homoeopathy Clinic" \
 *     --phone "+91 98765 21098" --specialization "Homoeopathy"
 *
 * With DATABASE_URL set it writes to that Postgres database. Without it, it
 * writes to the local development database in ./data/pglite (stop
 * `npm run dev` first: only one program can open that folder at a time).
 *
 * The password comes from DOCTOR_PASSWORD, or a strong one is generated and
 * printed once. Start the app once before running this, so the tables exist.
 * With an email that already exists, only the password is changed.
 */
import { existsSync } from "node:fs";
import { join } from "node:path";
import { randomBytes, scryptSync } from "node:crypto";
import { parseArgs } from "node:util";
import pg from "pg";

const { values: args } = parseArgs({
  options: {
    email: { type: "string" },
    name: { type: "string" },
    clinic: { type: "string" },
    phone: { type: "string" },
    specialization: { type: "string", default: "General Physician" },
  },
});

if (!args.email) fail("--email is required.");

// Same format as src/lib/auth/password.ts: scrypt$<salt hex>$<hash hex>
function hashPassword(password) {
  const salt = randomBytes(16);
  return `scrypt$${salt.toString("hex")}$${scryptSync(password, salt, 64).toString("hex")}`;
}

function fail(message) {
  console.error(`Error: ${message}`);
  process.exit(1);
}

const generated = !process.env.DOCTOR_PASSWORD;
const password = process.env.DOCTOR_PASSWORD || randomBytes(12).toString("base64url");
if (password.length < 8) fail("DOCTOR_PASSWORD must be at least 8 characters.");

const client = await connect();
try {
  const existing = await client.query("SELECT id FROM doctors WHERE lower(email) = lower($1)", [args.email]);
  if (existing.rows.length) {
    await client.query("UPDATE doctors SET password_hash = $1, updated_at = now() WHERE id = $2", [
      hashPassword(password),
      existing.rows[0].id,
    ]);
    console.log(`Password updated for ${args.email}.`);
  } else {
    if (!args.name || !args.clinic || !args.phone) fail("--name, --clinic and --phone are required for a new doctor.");
    const slug = args.name.toLowerCase().replace(/^dr\.?\s+/, "").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
    const id = `doctor-${slug}-${randomBytes(3).toString("hex")}`;
    await client.query(
      `INSERT INTO doctors (id, name, email, phone, specialization, clinic_name, password_hash)
       VALUES ($1, $2, $3, $4, $5, $6, $7)`,
      [id, args.name, args.email, args.phone, args.specialization, args.clinic, hashPassword(password)],
    );
    console.log(`Doctor created: ${args.name} <${args.email}>`);
    console.log(`Doctor ID: ${id}   (for the first doctor, also set WHATSAPP_DOCTOR_ID to this)`);
  }
  if (generated) console.log(`Password: ${password}   (shown once; share it privately)`);
} catch (error) {
  if (error.code === "42P01") fail("The doctors table does not exist yet. Start the app once, then run this again.");
  throw error;
} finally {
  await client.close();
}

/** Postgres via DATABASE_URL, or the local PGlite folder used by `npm run dev`. */
async function connect() {
  if (process.env.DATABASE_URL) {
    const pgClient = new pg.Client({ connectionString: process.env.DATABASE_URL });
    await pgClient.connect();
    return { query: (sql, params) => pgClient.query(sql, params), close: () => pgClient.end() };
  }
  const dataDir = process.env.PGLITE_DATA_DIR || join(process.cwd(), "data", "pglite");
  if (!existsSync(join(dataDir, "PG_VERSION"))) {
    fail(`No DATABASE_URL, and no local database in ${dataDir}. Run \`npm run dev\` once, stop it, then run this again.`);
  }
  const { PGlite } = await import("@electric-sql/pglite");
  const db = await PGlite.create({ dataDir });
  console.log(`Using the local development database in ${dataDir}.`);
  return { query: (sql, params) => db.query(sql, params), close: () => db.close() };
}
