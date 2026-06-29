import pg from "pg";
import path from "path";

type SqliteDatabase = import("sqlite3").Database;

const sqliteDbPath = process.env.DATABASE_PATH
  ? path.resolve(process.cwd(), process.env.DATABASE_PATH)
  : path.join(process.cwd(), "watcher.db");

let sqliteDb: SqliteDatabase | null = null;
let sqliteDbPromise: Promise<SqliteDatabase> | null = null;
let postgresPool: pg.Pool | null = null;
let initialized = false;
let initializing = false;
let initializingPromise: Promise<void> | null = null;

const camelCaseIdentifiers = [
  "googleId",
  "twoFactorEnabled",
  "twoFactorMethod",
  "bannedAt",
  "banReason",
  "premiumGrantedBy",
  "premiumRevokesAt",
  "accountEmail",
  "accountName",
  "imageUrl",
  "replyBody",
  "repliedBy",
  "repliedAt",
  "resolvedAt",
  "lastActivityAt",
  "createdAt",
  "updatedAt",
  "userId",
  "productLink",
  "productTitle",
  "productStore",
  "productPrice",
  "targetPrice",
  "targetSize",
  "productStock",
  "productSizes",
  "lastCheckedAt",
  "lastAlertedAt",
  "watchlistItemId",
  "notifyOnPriceDrop",
  "notifyOnStock",
  "priceDirection",
  "notificationMethods",
  "notifyDate",
  "notifyTime",
  "repeatPattern",
  "adId",
  "viewedAt",
  "stripeCustomerId",
  "stripeSubscriptionId",
  "currentPeriodEnd",
  "expiresAt",
  "discountPercent",
  "maxUses",
  "codeHash",
  "consumedAt",
  "sentAt",
  "sessionToken",
];

function usesPostgres() {
  return Boolean(getPostgresUrl());
}

function getPostgresUrl() {
  return (
    process.env.DATABASE_URL ||
    process.env.POSTGRES_URL ||
    process.env.POSTGRES_PRISMA_URL ||
    ""
  ).trim();
}

function assertDatabaseConfigured() {
  if (process.env.VERCEL && !getPostgresUrl()) {
    throw new Error(
      "A persistent Postgres database is required on Vercel. Connect Neon and set DATABASE_URL."
    );
  }
}

async function getSqliteDb(): Promise<SqliteDatabase> {
  if (sqliteDb) return sqliteDb;
  if (process.env.VERCEL) {
    throw new Error("SQLite is unavailable on Vercel. Connect Neon and set DATABASE_URL.");
  }

  if (!sqliteDbPromise) {
    sqliteDbPromise = import(/* webpackIgnore: true */ "sqlite3").then((module) => {
      const sqlite3 = module.default;
      return new Promise<SqliteDatabase>((resolve, reject) => {
        const database = new sqlite3.Database(sqliteDbPath, (error) => {
          if (error) {
            reject(error);
            return;
          }
          sqliteDb = database;
          resolve(database);
        });
      });
    }).finally(() => {
      sqliteDbPromise = null;
    });
  }

  return sqliteDbPromise;
}

function getPostgresPool() {
  if (!postgresPool) {
    const connectionString = getPostgresUrl();
    if (!connectionString) throw new Error("DATABASE_URL is required for Neon Postgres");
    postgresPool = new pg.Pool({
      connectionString,
      max: Number(process.env.DATABASE_POOL_MAX || (process.env.VERCEL ? 1 : 5)),
      idleTimeoutMillis: 10_000,
      connectionTimeoutMillis: 10_000,
    });
    postgresPool.on("error", (error) => {
      console.error("Unexpected Postgres pool error:", error);
    });
  }
  return postgresPool;
}

function quoteCamelCaseIdentifiers(sql: string) {
  let output = sql;
  for (const identifier of camelCaseIdentifiers) {
    output = output.replace(new RegExp(`(?<!")\\b${identifier}\\b(?!")`, "g"), `"${identifier}"`);
  }
  return output;
}

function convertSqlitePlaceholders(sql: string) {
  let index = 0;
  return sql.replace(/\?/g, () => `$${++index}`);
}

function normalizePostgresSql(sql: string) {
  return convertSqlitePlaceholders(quoteCamelCaseIdentifiers(sql));
}

function normalizeRows<T>(rows: T[]): T[] {
  return rows.map((row) => {
    if (!row || typeof row !== "object") return row;
    const copy: Record<string, unknown> = { ...(row as Record<string, unknown>) };
    for (const [key, value] of Object.entries(copy)) {
      if (key === "count" && typeof value === "string" && /^\d+$/.test(value)) {
        copy[key] = Number(value);
      }
    }
    return copy as T;
  });
}

async function sqliteRun(sql: string, params: unknown[]): Promise<void> {
  const database = await getSqliteDb();
  await new Promise<void>((resolve, reject) => {
    database.run(sql, params, (error) => {
      if (error) reject(error);
      else resolve();
    });
  });
}

async function sqliteGet(sql: string, params: unknown[]): Promise<unknown> {
  const database = await getSqliteDb();
  return new Promise((resolve, reject) => {
    database.get(sql, params, (error, row) => {
      if (error) reject(error);
      else resolve(row);
    });
  });
}

async function sqliteAll(sql: string, params: unknown[]): Promise<unknown[]> {
  const database = await getSqliteDb();
  return new Promise((resolve, reject) => {
    database.all(sql, params, (error, rows) => {
      if (error) reject(error);
      else resolve(rows);
    });
  });
}

export async function dbRun(sql: string, params: unknown[] = []): Promise<void> {
  await ensureInitialized();
  if (!usesPostgres()) {
    await sqliteRun(sql, params);
    return;
  }

  await getPostgresPool().query(normalizePostgresSql(sql), params);
}

export async function dbGet(sql: string, params: unknown[] = []): Promise<any> {
  await ensureInitialized();
  if (!usesPostgres()) {
    return sqliteGet(sql, params);
  }

  const result = await getPostgresPool().query(normalizePostgresSql(sql), params);
  return normalizeRows(result.rows)[0];
}

export async function dbAll(sql: string, params: unknown[] = []): Promise<any[]> {
  await ensureInitialized();
  if (!usesPostgres()) {
    return sqliteAll(sql, params);
  }

  const result = await getPostgresPool().query(normalizePostgresSql(sql), params);
  return normalizeRows(result.rows);
}

export async function initializeDatabase() {
  if (initialized) return;
  if (initializingPromise) return initializingPromise;

  initializingPromise = initializeDatabaseInternal().finally(() => {
    initializingPromise = null;
  });
  return initializingPromise;
}

async function initializeDatabaseInternal() {
  if (initialized) return;
  initializing = true;

  try {
    assertDatabaseConfigured();
    if (usesPostgres()) {
      await initializePostgresDatabase();
    } else {
      await initializeSqliteDatabase();
    }

    await seedDefaultCoupons();
    initialized = true;
  } finally {
    initializing = false;
  }
}

async function seedDefaultCoupons() {
  const defaults = [
    ["coupon_summer50", "SUMMER50", 50, "2026-12-31", 100, 18],
    ["coupon_dev100", "DEV100", 100, "2026-12-31", 50, 7],
  ];

  for (const coupon of defaults) {
    await dbRun(
      `INSERT INTO coupons (id, code, discountPercent, active, expiresAt, maxUses, uses)
       VALUES (?, ?, ?, 1, ?, ?, ?)
       ON CONFLICT(code) DO NOTHING`,
      coupon
    );
  }
}

async function ensureInitialized() {
  if (initialized || initializing) return;
  await initializeDatabase();
}

async function initializePostgresDatabase() {
  await getPostgresPool().query(`
    CREATE TABLE IF NOT EXISTS users (
      id TEXT PRIMARY KEY,
      email TEXT UNIQUE NOT NULL,
      password TEXT,
      name TEXT,
      "googleId" TEXT,
      phone TEXT,
      "twoFactorEnabled" INTEGER DEFAULT 0,
      "twoFactorMethod" TEXT DEFAULT 'email',
      plan TEXT DEFAULT 'free',
      role TEXT DEFAULT 'user',
      "bannedAt" TIMESTAMPTZ,
      "banReason" TEXT,
      "premiumGrantedBy" TEXT,
      "premiumRevokesAt" TIMESTAMPTZ,
      "createdAt" TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP,
      "updatedAt" TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS watchlist_items (
      id TEXT PRIMARY KEY,
      "userId" TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      "productLink" TEXT NOT NULL,
      "productTitle" TEXT,
      "productStore" TEXT,
      "productPrice" TEXT,
      "targetPrice" TEXT,
      "targetSize" TEXT,
      "productStock" TEXT DEFAULT 'Unknown',
      "productSizes" TEXT DEFAULT '[]',
      "lastCheckedAt" TIMESTAMPTZ,
      "lastAlertedAt" TIMESTAMPTZ,
      status TEXT DEFAULT 'active',
      "createdAt" TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP,
      "updatedAt" TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS snipe_settings (
      id TEXT PRIMARY KEY,
      "userId" TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      "watchlistItemId" TEXT REFERENCES watchlist_items(id) ON DELETE CASCADE,
      "productLink" TEXT,
      "targetSize" TEXT,
      "targetPrice" REAL,
      "notifyOnPriceDrop" INTEGER DEFAULT 1,
      "notifyOnStock" INTEGER DEFAULT 0,
      "priceDirection" TEXT DEFAULT 'below',
      "notificationMethods" TEXT DEFAULT 'push',
      "createdAt" TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS notifications (
      id TEXT PRIMARY KEY,
      "userId" TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      title TEXT NOT NULL,
      description TEXT,
      "notifyDate" DATE,
      "notifyTime" TIME,
      "repeatPattern" TEXT DEFAULT 'none',
      method TEXT DEFAULT 'push',
      active INTEGER DEFAULT 1,
      "createdAt" TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS notification_history (
      id TEXT PRIMARY KEY,
      "userId" TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      notificationId TEXT REFERENCES notifications(id) ON DELETE SET NULL,
      type TEXT,
      title TEXT,
      body TEXT,
      "sentAt" TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP,
      status TEXT DEFAULT 'sent'
    );

    CREATE TABLE IF NOT EXISTS ad_views (
      id TEXT PRIMARY KEY,
      "userId" TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      "adId" TEXT,
      "viewedAt" TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS subscription (
      id TEXT PRIMARY KEY,
      "userId" TEXT UNIQUE NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      "stripeCustomerId" TEXT,
      "stripeSubscriptionId" TEXT,
      plan TEXT DEFAULT 'free',
      status TEXT DEFAULT 'inactive',
      "currentPeriodEnd" TIMESTAMPTZ,
      "createdAt" TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS password_reset_tokens (
      token TEXT PRIMARY KEY,
      "userId" TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      "expiresAt" TIMESTAMPTZ,
      "createdAt" TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS verification_codes (
      id TEXT PRIMARY KEY,
      "userId" TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      email TEXT NOT NULL,
      purpose TEXT NOT NULL,
      "codeHash" TEXT NOT NULL,
      metadata TEXT DEFAULT '{}',
      "expiresAt" TIMESTAMPTZ NOT NULL,
      "consumedAt" TIMESTAMPTZ,
      "createdAt" TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS email_delivery_log (
      id TEXT PRIMARY KEY,
      recipient TEXT NOT NULL,
      purpose TEXT NOT NULL,
      status TEXT NOT NULL,
      "createdAt" TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS sms_delivery_log (
      id TEXT PRIMARY KEY,
      recipient TEXT NOT NULL,
      purpose TEXT NOT NULL,
      status TEXT NOT NULL,
      "createdAt" TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS sessions (
      "sessionToken" TEXT PRIMARY KEY,
      "userId" TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      "expiresAt" TIMESTAMPTZ,
      "createdAt" TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS push_subscriptions (
      id TEXT PRIMARY KEY,
      "userId" TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      endpoint TEXT UNIQUE NOT NULL,
      p256dh TEXT NOT NULL,
      auth TEXT NOT NULL,
      enabled INTEGER DEFAULT 1,
      "createdAt" TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP,
      "updatedAt" TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS help_tickets (
      id TEXT PRIMARY KEY,
      "userId" TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      "accountEmail" TEXT NOT NULL,
      "accountName" TEXT,
      title TEXT NOT NULL,
      description TEXT NOT NULL,
      "imageUrl" TEXT,
      status TEXT DEFAULT 'open',
      priority TEXT DEFAULT 'normal',
      "replyBody" TEXT,
      "repliedBy" TEXT,
      "repliedAt" TIMESTAMPTZ,
      "resolvedAt" TIMESTAMPTZ,
      "lastActivityAt" TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP,
      "createdAt" TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP,
      "updatedAt" TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS coupons (
      id TEXT PRIMARY KEY,
      code TEXT UNIQUE NOT NULL,
      "discountPercent" INTEGER NOT NULL,
      active INTEGER DEFAULT 1,
      "expiresAt" DATE NOT NULL,
      "maxUses" INTEGER NOT NULL,
      uses INTEGER DEFAULT 0,
      "createdAt" TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP,
      "updatedAt" TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP
    );

    CREATE INDEX IF NOT EXISTS idx_users_email ON users(email);
    CREATE INDEX IF NOT EXISTS idx_users_googleId ON users("googleId");
    CREATE INDEX IF NOT EXISTS idx_watchlist_userId ON watchlist_items("userId");
    CREATE INDEX IF NOT EXISTS idx_notifications_userId ON notifications("userId");
    CREATE INDEX IF NOT EXISTS idx_adviews_userId ON ad_views("userId");
    CREATE INDEX IF NOT EXISTS idx_sessions_userId ON sessions("userId");
    CREATE INDEX IF NOT EXISTS idx_push_subscriptions_userId ON push_subscriptions("userId");
    CREATE INDEX IF NOT EXISTS idx_help_tickets_userId ON help_tickets("userId");
    CREATE INDEX IF NOT EXISTS idx_help_tickets_status_createdAt ON help_tickets(status, "createdAt");
    CREATE INDEX IF NOT EXISTS idx_coupons_code ON coupons(code);
    CREATE INDEX IF NOT EXISTS idx_verification_codes_email_purpose ON verification_codes(email, purpose, "createdAt");
    CREATE INDEX IF NOT EXISTS idx_verification_codes_userId ON verification_codes("userId");
    CREATE INDEX IF NOT EXISTS idx_email_delivery_log_createdAt ON email_delivery_log("createdAt");
    CREATE INDEX IF NOT EXISTS idx_sms_delivery_log_recipient ON sms_delivery_log(recipient, "createdAt");
  `);

  await ensurePostgresColumn("users", "bannedAt", "TIMESTAMPTZ");
  await ensurePostgresColumn("users", "role", "TEXT DEFAULT 'user'");
  await ensurePostgresColumn("users", "banReason", "TEXT");
  await ensurePostgresColumn("users", "premiumGrantedBy", "TEXT");
  await ensurePostgresColumn("users", "premiumRevokesAt", "TIMESTAMPTZ");
}

async function initializeSqliteDatabase() {
  const database = await getSqliteDb();

  const schema = `
    CREATE TABLE IF NOT EXISTS users (
      id TEXT PRIMARY KEY,
      email TEXT UNIQUE NOT NULL,
      password TEXT,
      name TEXT,
      googleId TEXT,
      phone TEXT,
      twoFactorEnabled BOOLEAN DEFAULT 0,
      twoFactorMethod TEXT DEFAULT 'email',
      plan TEXT DEFAULT 'free',
      role TEXT DEFAULT 'user',
      bannedAt DATETIME,
      banReason TEXT,
      premiumGrantedBy TEXT,
      premiumRevokesAt DATETIME,
      createdAt DATETIME DEFAULT CURRENT_TIMESTAMP,
      updatedAt DATETIME DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS watchlist_items (
      id TEXT PRIMARY KEY,
      userId TEXT NOT NULL,
      productLink TEXT NOT NULL,
      productTitle TEXT,
      productStore TEXT,
      productPrice TEXT,
      targetPrice TEXT,
      targetSize TEXT,
      productStock TEXT DEFAULT 'Unknown',
      productSizes TEXT DEFAULT '[]',
      lastCheckedAt DATETIME,
      lastAlertedAt DATETIME,
      status TEXT DEFAULT 'active',
      createdAt DATETIME DEFAULT CURRENT_TIMESTAMP,
      updatedAt DATETIME DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY (userId) REFERENCES users(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS snipe_settings (
      id TEXT PRIMARY KEY,
      userId TEXT NOT NULL,
      watchlistItemId TEXT,
      productLink TEXT,
      targetSize TEXT,
      targetPrice REAL,
      notifyOnPriceDrop BOOLEAN DEFAULT 1,
      notifyOnStock BOOLEAN DEFAULT 0,
      priceDirection TEXT DEFAULT 'below',
      notificationMethods TEXT DEFAULT 'push',
      createdAt DATETIME DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY (userId) REFERENCES users(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS notifications (
      id TEXT PRIMARY KEY,
      userId TEXT NOT NULL,
      title TEXT NOT NULL,
      description TEXT,
      notifyDate DATE,
      notifyTime TIME,
      repeatPattern TEXT DEFAULT 'none',
      method TEXT DEFAULT 'push',
      active BOOLEAN DEFAULT 1,
      createdAt DATETIME DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY (userId) REFERENCES users(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS notification_history (
      id TEXT PRIMARY KEY,
      userId TEXT NOT NULL,
      notificationId TEXT,
      type TEXT,
      title TEXT,
      body TEXT,
      sentAt DATETIME DEFAULT CURRENT_TIMESTAMP,
      status TEXT DEFAULT 'sent',
      FOREIGN KEY (userId) REFERENCES users(id) ON DELETE CASCADE,
      FOREIGN KEY (notificationId) REFERENCES notifications(id) ON DELETE SET NULL
    );

    CREATE TABLE IF NOT EXISTS ad_views (
      id TEXT PRIMARY KEY,
      userId TEXT NOT NULL,
      adId TEXT,
      viewedAt DATETIME DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY (userId) REFERENCES users(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS subscription (
      id TEXT PRIMARY KEY,
      userId TEXT UNIQUE NOT NULL,
      stripeCustomerId TEXT,
      stripeSubscriptionId TEXT,
      plan TEXT DEFAULT 'free',
      status TEXT DEFAULT 'inactive',
      currentPeriodEnd DATETIME,
      createdAt DATETIME DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY (userId) REFERENCES users(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS password_reset_tokens (
      token TEXT PRIMARY KEY,
      userId TEXT NOT NULL,
      expiresAt DATETIME,
      createdAt DATETIME DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY (userId) REFERENCES users(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS verification_codes (
      id TEXT PRIMARY KEY,
      userId TEXT NOT NULL,
      email TEXT NOT NULL,
      purpose TEXT NOT NULL,
      codeHash TEXT NOT NULL,
      metadata TEXT DEFAULT '{}',
      expiresAt DATETIME NOT NULL,
      consumedAt DATETIME,
      createdAt DATETIME DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY (userId) REFERENCES users(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS email_delivery_log (
      id TEXT PRIMARY KEY,
      recipient TEXT NOT NULL,
      purpose TEXT NOT NULL,
      status TEXT NOT NULL,
      createdAt DATETIME DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS sms_delivery_log (
      id TEXT PRIMARY KEY,
      recipient TEXT NOT NULL,
      purpose TEXT NOT NULL,
      status TEXT NOT NULL,
      createdAt DATETIME DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS sessions (
      sessionToken TEXT PRIMARY KEY,
      userId TEXT NOT NULL,
      expiresAt DATETIME,
      createdAt DATETIME DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY (userId) REFERENCES users(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS push_subscriptions (
      id TEXT PRIMARY KEY,
      userId TEXT NOT NULL,
      endpoint TEXT UNIQUE NOT NULL,
      p256dh TEXT NOT NULL,
      auth TEXT NOT NULL,
      enabled BOOLEAN DEFAULT 1,
      createdAt DATETIME DEFAULT CURRENT_TIMESTAMP,
      updatedAt DATETIME DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY (userId) REFERENCES users(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS help_tickets (
      id TEXT PRIMARY KEY,
      userId TEXT NOT NULL,
      accountEmail TEXT NOT NULL,
      accountName TEXT,
      title TEXT NOT NULL,
      description TEXT NOT NULL,
      imageUrl TEXT,
      status TEXT DEFAULT 'open',
      priority TEXT DEFAULT 'normal',
      replyBody TEXT,
      repliedBy TEXT,
      repliedAt DATETIME,
      resolvedAt DATETIME,
      lastActivityAt DATETIME DEFAULT CURRENT_TIMESTAMP,
      createdAt DATETIME DEFAULT CURRENT_TIMESTAMP,
      updatedAt DATETIME DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY (userId) REFERENCES users(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS coupons (
      id TEXT PRIMARY KEY,
      code TEXT UNIQUE NOT NULL,
      discountPercent INTEGER NOT NULL,
      active BOOLEAN DEFAULT 1,
      expiresAt DATE NOT NULL,
      maxUses INTEGER NOT NULL,
      uses INTEGER DEFAULT 0,
      createdAt DATETIME DEFAULT CURRENT_TIMESTAMP,
      updatedAt DATETIME DEFAULT CURRENT_TIMESTAMP
    );

    CREATE INDEX IF NOT EXISTS idx_users_email ON users(email);
    CREATE INDEX IF NOT EXISTS idx_watchlist_userId ON watchlist_items(userId);
    CREATE INDEX IF NOT EXISTS idx_notifications_userId ON notifications(userId);
    CREATE INDEX IF NOT EXISTS idx_adviews_userId ON ad_views(userId);
    CREATE INDEX IF NOT EXISTS idx_sessions_userId ON sessions(userId);
    CREATE INDEX IF NOT EXISTS idx_push_subscriptions_userId ON push_subscriptions(userId);
    CREATE INDEX IF NOT EXISTS idx_help_tickets_userId ON help_tickets(userId);
    CREATE INDEX IF NOT EXISTS idx_help_tickets_status_createdAt ON help_tickets(status, createdAt);
    CREATE INDEX IF NOT EXISTS idx_coupons_code ON coupons(code);
    CREATE INDEX IF NOT EXISTS idx_verification_codes_email_purpose ON verification_codes(email, purpose, createdAt);
    CREATE INDEX IF NOT EXISTS idx_verification_codes_userId ON verification_codes(userId);
    CREATE INDEX IF NOT EXISTS idx_email_delivery_log_createdAt ON email_delivery_log(createdAt);
    CREATE INDEX IF NOT EXISTS idx_sms_delivery_log_recipient ON sms_delivery_log(recipient, createdAt);
  `;

  await new Promise((resolve, reject) => {
    database.exec(schema, (error) => {
      if (error) reject(error);
      else resolve(null);
    });
  });

  await ensureSqliteColumn("watchlist_items", "productStock", "TEXT DEFAULT 'Unknown'");
  await ensureSqliteColumn("watchlist_items", "productSizes", "TEXT DEFAULT '[]'");
  await ensureSqliteColumn("watchlist_items", "lastCheckedAt", "DATETIME");
  await ensureSqliteColumn("watchlist_items", "lastAlertedAt", "DATETIME");
  await ensureSqliteColumn("users", "googleId", "TEXT");
  await ensureSqliteColumn("users", "phone", "TEXT");
  await ensureSqliteColumn("users", "twoFactorEnabled", "BOOLEAN DEFAULT 0");
  await ensureSqliteColumn("users", "twoFactorMethod", "TEXT DEFAULT 'email'");
  await ensureSqliteColumn("users", "role", "TEXT DEFAULT 'user'");
  await ensureSqliteColumn("users", "bannedAt", "DATETIME");
  await ensureSqliteColumn("users", "banReason", "TEXT");
  await ensureSqliteColumn("users", "premiumGrantedBy", "TEXT");
  await ensureSqliteColumn("users", "premiumRevokesAt", "DATETIME");
  await ensureSqliteColumn("users", "updatedAt", "DATETIME DEFAULT CURRENT_TIMESTAMP");
  await dbRun("CREATE INDEX IF NOT EXISTS idx_users_googleId ON users(googleId)", []);
  await ensureSqliteColumn("snipe_settings", "watchlistItemId", "TEXT");
  await ensureSqliteColumn("snipe_settings", "productLink", "TEXT");
  await ensureSqliteColumn("snipe_settings", "targetSize", "TEXT");
  await ensureSqliteColumn("snipe_settings", "targetPrice", "REAL");
  await ensureSqliteColumn("snipe_settings", "notifyOnPriceDrop", "BOOLEAN DEFAULT 1");
  await ensureSqliteColumn("snipe_settings", "notifyOnStock", "BOOLEAN DEFAULT 0");
  await ensureSqliteColumn("snipe_settings", "priceDirection", "TEXT DEFAULT 'below'");
  await ensureSqliteColumn("snipe_settings", "notificationMethods", "TEXT DEFAULT 'push'");
  await ensureSqliteColumn("notification_history", "body", "TEXT");
}

async function ensureSqliteColumn(table: string, column: string, definition: string) {
  const columns = await sqliteAll(`PRAGMA table_info(${table})`, []);
  if (columns.some((item: any) => item.name === column)) return;
  try {
    await sqliteRun(`ALTER TABLE ${table} ADD COLUMN ${column} ${definition}`, []);
  } catch (error) {
    if (error instanceof Error && error.message.includes("duplicate column name")) return;
    throw error;
  }
}

async function ensurePostgresColumn(table: string, column: string, definition: string) {
  const existing = await getPostgresPool().query(
    `SELECT column_name
     FROM information_schema.columns
     WHERE table_schema = 'public' AND table_name = $1 AND column_name = $2`,
    [table, column]
  );

  if (existing.rowCount) return;
  await getPostgresPool().query(`ALTER TABLE ${table} ADD COLUMN "${column}" ${definition}`);
}
