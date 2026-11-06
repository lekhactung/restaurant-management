import "server-only";
import { mkdirSync } from "node:fs";
import { dirname, resolve } from "node:path";

// The project's Node 20 type definitions predate Node's built-in SQLite module.
type SqlValue = string | number;
type Database = {
  close(): void;
  exec(sql: string): void;
  prepare(sql: string): {
    run(...params: SqlValue[]): { changes: number | bigint };
    get(...params: SqlValue[]): Record<string, SqlValue> | undefined;
    all(...params: SqlValue[]): Record<string, SqlValue>[];
  };
};

let database: Database | undefined;

export function getDatabase() {
  if (database) return database;

  const filename = resolve(/*turbopackIgnore: true*/ process.env.BOOKING_DB_PATH || ".restaurant-data/bookings.sqlite");
  mkdirSync(dirname(filename), { recursive: true, mode: 0o700 });
  const sqlite = process.getBuiltinModule("node:sqlite") as { DatabaseSync: new (file: string) => Database } | undefined;
  if (!sqlite) throw new Error("Node.js 24 is required for booking storage.");

  const db = new sqlite.DatabaseSync(filename);
  // Existing requests came from the Bình Tân-only booking form.
  const branchColumn = "branch_id TEXT NOT NULL DEFAULT 'binh-tan' CHECK(branch_id IN ('quan-7', 'binh-tan'))";

  try {
    db.exec(`
      PRAGMA busy_timeout = 5000;
      PRAGMA journal_mode = WAL;
      BEGIN IMMEDIATE;
      CREATE TABLE IF NOT EXISTS bookings (
        id TEXT PRIMARY KEY,
        name TEXT NOT NULL,
        phone TEXT NOT NULL,
        date TEXT NOT NULL,
        time TEXT NOT NULL,
        guests INTEGER NOT NULL,
        notes TEXT NOT NULL,
        status TEXT NOT NULL DEFAULT 'pending' CHECK(status IN ('pending', 'confirmed', 'declined')),
        created_at INTEGER NOT NULL,
        ${branchColumn}
      );
      CREATE TABLE IF NOT EXISTS admin_sessions (
        token_hash TEXT PRIMARY KEY,
        expires_at INTEGER NOT NULL
      );
    `);
    if (!db.prepare("PRAGMA table_info(bookings)").all().some((column) => column.name === "branch_id")) {
      db.exec(`ALTER TABLE bookings ADD COLUMN ${branchColumn}`);
    }
    db.exec(`
      CREATE INDEX IF NOT EXISTS bookings_by_branch ON bookings (branch_id, status, created_at DESC);
      COMMIT;
    `);
  } catch (error) {
    db.close();
    throw error;
  }

  database = db;
  return db;
}
