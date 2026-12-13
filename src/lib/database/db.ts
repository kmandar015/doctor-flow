import "server-only";

import { join } from "node:path";
import { hashPassword } from "@/lib/auth/password";
import { seedDevelopmentDatabase } from "./seed";

/**
 * PostgreSQL access.
 *
 * - With DATABASE_URL set (production, or a real Postgres in development),
 *   queries go through a `pg` connection pool.
 * - Without it, development uses PGlite: Postgres compiled to WebAssembly,
 *   stored in ./data/pglite. Nothing to install. Production refuses to start
 *   without DATABASE_URL.
 *
 * Every query uses Postgres placeholders ($1, $2, ...). Column aliases must be
 * quoted ("doctorId"), or Postgres lowercases them.
 *
 * Returned values: DATE -> "YYYY-MM-DD", TIME -> "HH:MM",
 * TIMESTAMPTZ -> ISO string, BIGINT/COUNT -> number.
 */

export type Queryable = {
  query<T = Record<string, unknown>>(sql: string, params?: unknown[]): Promise<T[]>;
};

type Driver = Queryable & {
  transaction<T>(fn: (tx: Queryable) => Promise<T>): Promise<T>;
};

const OID = { INT8: 20, DATE: 1082, TIME: 1083, TIMESTAMP: 1114, TIMESTAMPTZ: 1184 } as const;

const parsers: Record<number, (value: string) => unknown> = {
  [OID.INT8]: (value) => Number(value),
  [OID.DATE]: (value) => value,
  [OID.TIME]: (value) => value.slice(0, 5),
  [OID.TIMESTAMP]: (value) => new Date(`${value.replace(" ", "T")}Z`).toISOString(),
  [OID.TIMESTAMPTZ]: (value) => new Date(value).toISOString(),
};

async function connectPostgres(url: string): Promise<Driver> {
  const { default: pg } = await import("pg");
  for (const [oid, parse] of Object.entries(parsers)) {
    pg.types.setTypeParser(Number(oid), parse);
  }
  const pool = new pg.Pool({
    connectionString: url,
    max: Number(process.env.DATABASE_POOL_SIZE || 5),
    idleTimeoutMillis: 30_000,
    connectionTimeoutMillis: 10_000,
  });
  pool.on("error", (error) => console.error("Postgres pool error:", error.message));

  return {
    async query(sql, params = []) {
      return (await pool.query(sql, params)).rows;
    },
    async transaction(fn) {
      const client = await pool.connect();
      try {
        await client.query("BEGIN");
        const result = await fn({
          query: async (sql, params = []) => (await client.query(sql, params)).rows,
        });
        await client.query("COMMIT");
        return result;
      } catch (error) {
        await client.query("ROLLBACK").catch(() => {});
        throw error;
      } finally {
        client.release();
      }
    },
  };
}

async function connectPglite(): Promise<Driver> {
  const { PGlite } = await import("@electric-sql/pglite");
  const dataDir = process.env.PGLITE_DATA_DIR || join(process.cwd(), "data", "pglite");
  const db = await PGlite.create({ dataDir, parsers });
  return {
    async query(sql, params = []) {
      return (await db.query(sql, params)).rows as never[];
    },
    transaction(fn) {
      return db.transaction((tx) =>
        fn({ query: async (sql, params = []) => (await tx.query(sql, params)).rows as never[] }),
      );
    },
  };
}

const SCHEMA = `
  CREATE TABLE IF NOT EXISTS doctors (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    email TEXT NOT NULL,
    phone TEXT NOT NULL,
    specialization TEXT NOT NULL,
    clinic_name TEXT NOT NULL,
    password_hash TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
  );
  CREATE UNIQUE INDEX IF NOT EXISTS doctors_email_idx ON doctors (lower(email));

  CREATE TABLE IF NOT EXISTS patients (
    id TEXT PRIMARY KEY,
    doctor_id TEXT NOT NULL REFERENCES doctors(id),
    name TEXT NOT NULL,
    phone TEXT NOT NULL,
    email TEXT,
    date_of_birth DATE,
    gender TEXT CHECK (gender IN ('Male', 'Female', 'Other')),
    address TEXT,
    notes TEXT,
    welcomed_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    UNIQUE (doctor_id, phone)
  );

  CREATE TABLE IF NOT EXISTS appointments (
    id TEXT PRIMARY KEY,
    doctor_id TEXT NOT NULL REFERENCES doctors(id),
    patient_id TEXT NOT NULL REFERENCES patients(id),
    appointment_date DATE NOT NULL,
    appointment_time TIME NOT NULL,
    reason TEXT,
    notes TEXT,
    status TEXT NOT NULL CHECK (status IN ('CONFIRMED', 'COMPLETED', 'CANCELLED')),
    reminder_sent_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
  );
  CREATE INDEX IF NOT EXISTS appointments_doctor_date_idx ON appointments (doctor_id, appointment_date);
  CREATE INDEX IF NOT EXISTS appointments_patient_idx ON appointments (patient_id);

  CREATE TABLE IF NOT EXISTS follow_ups (
    id TEXT PRIMARY KEY,
    doctor_id TEXT NOT NULL REFERENCES doctors(id),
    patient_id TEXT NOT NULL REFERENCES patients(id),
    appointment_id TEXT REFERENCES appointments(id),
    follow_up_date DATE NOT NULL,
    follow_up_time TIME NOT NULL,
    reason TEXT,
    notes TEXT,
    status TEXT NOT NULL CHECK (status IN ('PENDING', 'COMPLETED', 'CANCELLED')),
    completed_at TIMESTAMPTZ,
    reminder_sent_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
  );
  CREATE INDEX IF NOT EXISTS follow_ups_doctor_date_idx ON follow_ups (doctor_id, follow_up_date);
  CREATE INDEX IF NOT EXISTS follow_ups_patient_idx ON follow_ups (patient_id);

  CREATE TABLE IF NOT EXISTS whatsapp_messages (
    id TEXT PRIMARY KEY,
    doctor_id TEXT NOT NULL REFERENCES doctors(id),
    patient_id TEXT REFERENCES patients(id),
    phone TEXT NOT NULL,
    direction TEXT NOT NULL CHECK (direction IN ('IN', 'OUT')),
    kind TEXT NOT NULL,
    body TEXT NOT NULL,
    status TEXT NOT NULL CHECK (status IN ('RECEIVED', 'SENT', 'DELIVERED', 'READ', 'FAILED', 'SIMULATED')),
    provider_message_id TEXT,
    error TEXT,
    appointment_id TEXT REFERENCES appointments(id),
    follow_up_id TEXT REFERENCES follow_ups(id),
    created_at TIMESTAMPTZ NOT NULL DEFAULT clock_timestamp()
  );
  CREATE INDEX IF NOT EXISTS whatsapp_messages_patient_idx ON whatsapp_messages (doctor_id, patient_id, created_at);
  CREATE INDEX IF NOT EXISTS whatsapp_messages_phone_idx ON whatsapp_messages (doctor_id, phone, created_at);
  -- Incoming replies are matched to a doctor by the sender's phone alone.
  CREATE INDEX IF NOT EXISTS whatsapp_messages_sender_idx ON whatsapp_messages (phone, created_at) WHERE direction = 'OUT';
  CREATE INDEX IF NOT EXISTS patients_phone_idx ON patients (phone);
  CREATE UNIQUE INDEX IF NOT EXISTS whatsapp_messages_provider_idx
    ON whatsapp_messages (provider_message_id) WHERE provider_message_id IS NOT NULL;
`;

/** Demo data is for development, or a demo deployment with SEED_DEMO_DATA=true. */
function shouldSeedDemoData() {
  return process.env.NODE_ENV !== "production" || process.env.SEED_DEMO_DATA === "true";
}

async function prepare(db: Driver) {
  // Several server instances may start at once; the lock makes them take turns.
  await db.transaction(async (tx) => {
    await tx.query("SELECT pg_advisory_xact_lock(724501)");
    for (const statement of SCHEMA.split(";").map((s) => s.trim()).filter(Boolean)) {
      await tx.query(statement);
    }
    if (shouldSeedDemoData()) await seedDevelopmentDatabase(tx);
  });

  // The demo doctor gets a password from env so the login screen works.
  const password = process.env.DOCTORFLOW_DEMO_PASSWORD;
  if (password && shouldSeedDemoData()) {
    await db.query(
      "UPDATE doctors SET password_hash = $1 WHERE id = $2 AND password_hash IS NULL",
      [hashPassword(password), "doctor-meera-shah"],
    );
  }
}

async function connect(): Promise<Driver> {
  const url = process.env.DATABASE_URL;
  if (!url && process.env.NODE_ENV === "production") {
    throw new Error("DATABASE_URL is not set. Add your Postgres connection string.");
  }
  const db = url ? await connectPostgres(url) : await connectPglite();
  await prepare(db);
  return db;
}

// Kept on globalThis so dev hot reloads reuse one connection (PGlite allows one).
const globalStore = globalThis as typeof globalThis & { __doctorflowDb?: Promise<Driver> };

function getDriver() {
  if (!globalStore.__doctorflowDb) {
    globalStore.__doctorflowDb = connect().catch((error) => {
      globalStore.__doctorflowDb = undefined; // try again on the next request
      throw error;
    });
  }
  return globalStore.__doctorflowDb;
}

/** All matching rows. */
export async function query<T = Record<string, unknown>>(sql: string, params: unknown[] = []) {
  return (await getDriver()).query<T>(sql, params);
}

/** The first matching row, or null. */
export async function queryOne<T = Record<string, unknown>>(sql: string, params: unknown[] = []) {
  return (await query<T>(sql, params))[0] ?? null;
}

/** Runs `fn` in one transaction: everything is saved, or nothing is. */
export async function transaction<T>(fn: (tx: Queryable) => Promise<T>) {
  return (await getDriver()).transaction(fn);
}
