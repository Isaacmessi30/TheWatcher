import sqlite3 from "sqlite3";
import path from "path";
import { promisify } from "util";
import { dbRun, initializeDatabase } from "../lib/db";

const tables = [
  "users",
  "watchlist_items",
  "snipe_settings",
  "notifications",
  "notification_history",
  "ad_views",
  "subscription",
  "password_reset_tokens",
  "verification_codes",
  "email_delivery_log",
  "sms_delivery_log",
  "sessions",
  "push_subscriptions",
  "help_tickets",
];

function getSourcePath() {
  const argumentPath = process.argv[2];
  return path.resolve(process.cwd(), argumentPath || process.env.SQLITE_SOURCE_PATH || "watcher.db");
}

async function main() {
  if (!process.env.DATABASE_URL) {
    throw new Error("Set DATABASE_URL to your Neon pooled connection string before running migration.");
  }

  await initializeDatabase();

  const source = new sqlite3.Database(getSourcePath(), sqlite3.OPEN_READONLY);
  const all = promisify(
    (sql: string, params: unknown[], callback: (error: Error | null, rows: Record<string, unknown>[]) => void) => {
      source.all(sql, params, callback);
    }
  ) as (sql: string, params: unknown[]) => Promise<Record<string, unknown>[]>;

  let total = 0;
  for (const table of tables) {
    const columns = await all(`PRAGMA table_info(${table})`, []).catch(() => []);
    if (!columns.length) continue;

    const columnNames = columns.map((column) => String(column.name));
    const rows = await all(`SELECT * FROM ${table}`, []);
    if (!rows.length) {
      console.log(`${table}: 0 rows`);
      continue;
    }

    const placeholders = columnNames.map(() => "?").join(", ");
    const columnList = columnNames.join(", ");
    const sql = `INSERT INTO ${table} (${columnList}) VALUES (${placeholders}) ON CONFLICT DO NOTHING`;

    for (const row of rows) {
      await dbRun(sql, columnNames.map((column) => row[column] ?? null));
      total += 1;
    }

    console.log(`${table}: migrated ${rows.length} rows`);
  }

  source.close();
  console.log(`Done. Migrated ${total} total rows into Neon.`);
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
