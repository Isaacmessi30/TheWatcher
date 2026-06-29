import { dbAll, dbGet, dbRun, initializeDatabase } from "./db";
import { generateId, generateResetToken, hashPassword } from "./auth";
import { withEffectiveUserRole } from "./developer-access";
import { sendEmail } from "./email";
import { passwordResetEmail } from "./email-templates";

type UserRecord = {
  id: string;
  email: string;
  name?: string | null;
  plan?: string | null;
  role?: string | null;
  bannedAt?: string | null;
  banReason?: string | null;
  twoFactorEnabled?: number | boolean | null;
  twoFactorMethod?: string | null;
  phone?: string | null;
  premiumRevokesAt?: string | null;
};

export function parseDuration(value: string | undefined): Date | null {
  if (!value) return null;
  const trimmed = value.trim().toLowerCase();
  if (!trimmed || ["perm", "permanent", "forever", "none"].includes(trimmed)) return null;

  const amount = Number(trimmed.match(/^\d+/)?.[0]);
  const unit = trimmed.replace(/^\d+/, "");
  if (Number.isFinite(amount) && amount > 0) {
    const multipliers: Record<string, number> = {
      m: 60_000,
      min: 60_000,
      h: 60 * 60_000,
      d: 24 * 60 * 60_000,
      w: 7 * 24 * 60 * 60_000,
      mo: 30 * 24 * 60 * 60_000,
      y: 365 * 24 * 60 * 60_000,
    };
    const multiplier = multipliers[unit || "d"];
    if (multiplier) return new Date(Date.now() + amount * multiplier);
  }

  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? null : date;
}

export function formatDate(value: Date | string | null | undefined) {
  if (!value) return "never";
  const date = value instanceof Date ? value : new Date(value);
  return Number.isNaN(date.getTime()) ? "never" : date.toISOString();
}

export async function findUser(identifier: string): Promise<UserRecord | null> {
  await initializeDatabase();
  const normalized = identifier.trim().toLowerCase();
  const user = await dbGet(
    `SELECT id, email, name, plan, role, phone, twoFactorEnabled, twoFactorMethod,
            bannedAt, banReason, premiumRevokesAt
     FROM users
     WHERE lower(email) = ? OR id = ?`,
    [normalized, identifier.trim()]
  );
  return user ? withEffectiveUserRole(user) : null;
}

export async function requireUser(identifier: string) {
  const user = await findUser(identifier);
  if (!user) throw new Error(`No user found for ${identifier}`);
  return user;
}

export async function refreshExpiredPremium(userId: string) {
  await initializeDatabase();
  const subscription = await dbGet(
    `SELECT currentPeriodEnd, status
     FROM subscription
     WHERE userId = ? AND plan = 'premium' AND currentPeriodEnd IS NOT NULL`,
    [userId]
  );

  if (!subscription?.currentPeriodEnd) return false;
  if (new Date(subscription.currentPeriodEnd).getTime() > Date.now()) return false;

  await dbRun(
    "UPDATE users SET plan = 'free', premiumRevokesAt = NULL, updatedAt = CURRENT_TIMESTAMP WHERE id = ?",
    [userId]
  );
  await dbRun(
    `UPDATE subscription
     SET plan = 'free', status = 'expired'
     WHERE userId = ?`,
    [userId]
  );
  return true;
}

export async function grantPremium(identifier: string, until: Date | null, grantedBy = "telegram") {
  const user = await requireUser(identifier);
  const premiumRevokesAt = until ? until.toISOString() : null;

  await dbRun(
    `UPDATE users
     SET plan = 'premium', premiumGrantedBy = ?, premiumRevokesAt = ?, updatedAt = CURRENT_TIMESTAMP
     WHERE id = ?`,
    [grantedBy, premiumRevokesAt, user.id]
  );

  await dbRun(
    `INSERT INTO subscription (id, userId, plan, status, currentPeriodEnd)
     VALUES (?, ?, 'premium', 'active', ?)
     ON CONFLICT(userId) DO UPDATE SET
       plan = 'premium',
       status = 'active',
       currentPeriodEnd = ?`,
    [generateId(), user.id, premiumRevokesAt, premiumRevokesAt]
  );

  return { ...user, plan: "premium", premiumRevokesAt };
}

export async function revokePremium(identifier: string, scheduledFor: Date | null) {
  const user = await requireUser(identifier);

  if (scheduledFor) {
    const premiumRevokesAt = scheduledFor.toISOString();
    await dbRun(
      "UPDATE users SET premiumRevokesAt = ?, updatedAt = CURRENT_TIMESTAMP WHERE id = ?",
      [premiumRevokesAt, user.id]
    );
    await dbRun(
      `INSERT INTO subscription (id, userId, plan, status, currentPeriodEnd)
       VALUES (?, ?, 'premium', 'cancel_at_period_end', ?)
       ON CONFLICT(userId) DO UPDATE SET
         plan = 'premium',
         status = 'cancel_at_period_end',
         currentPeriodEnd = ?`,
      [generateId(), user.id, premiumRevokesAt, premiumRevokesAt]
    );
    return { ...user, plan: "premium", premiumRevokesAt };
  }

  await dbRun(
    "UPDATE users SET plan = 'free', premiumRevokesAt = NULL, updatedAt = CURRENT_TIMESTAMP WHERE id = ?",
    [user.id]
  );
  await dbRun(
    `INSERT INTO subscription (id, userId, plan, status, currentPeriodEnd)
     VALUES (?, ?, 'free', 'inactive', NULL)
     ON CONFLICT(userId) DO UPDATE SET
       plan = 'free',
       status = 'inactive',
       currentPeriodEnd = NULL`,
    [generateId(), user.id]
  );

  return { ...user, plan: "free", premiumRevokesAt: null };
}

export async function banUser(identifier: string, reason: string) {
  const user = await requireUser(identifier);
  await dbRun(
    "UPDATE users SET bannedAt = CURRENT_TIMESTAMP, banReason = ?, updatedAt = CURRENT_TIMESTAMP WHERE id = ?",
    [reason || "Banned by admin", user.id]
  );
  return user;
}

export async function unbanUser(identifier: string) {
  const user = await requireUser(identifier);
  await dbRun(
    "UPDATE users SET bannedAt = NULL, banReason = NULL, updatedAt = CURRENT_TIMESTAMP WHERE id = ?",
    [user.id]
  );
  return user;
}

export async function setUserPassword(identifier: string, password: string) {
  if (password.length < 8) throw new Error("Password must be at least 8 characters");
  const user = await requireUser(identifier);
  await dbRun(
    "UPDATE users SET password = ?, updatedAt = CURRENT_TIMESTAMP WHERE id = ?",
    [await hashPassword(password), user.id]
  );
  return user;
}

export async function createPasswordResetLink(identifier: string) {
  const user = await requireUser(identifier);
  const token = generateResetToken();
  const expiresAt = new Date(Date.now() + 60 * 60_000).toISOString();

  await dbRun(
    "INSERT INTO password_reset_tokens (token, userId, expiresAt) VALUES (?, ?, ?)",
    [token, user.id, expiresAt]
  );

  const appUrl = process.env.NEXT_PUBLIC_APP_URL || "http://localhost:3000";
  const link = `${appUrl.replace(/\/$/, "")}/forgot-password?token=${encodeURIComponent(token)}`;

  await sendEmail({
    to: user.email,
    subject: "Reset your The Watcher password",
    purpose: "admin_password_reset",
    text: `Reset your password here: ${link}`,
    html: passwordResetEmail({ name: user.name, resetLink: link }),
  });

  return { user, link, expiresAt };
}

export async function setTwoFactor(identifier: string, enabled: boolean, method = "email", phone?: string) {
  const user = await requireUser(identifier);
  const normalizedMethod = method === "sms" ? "sms" : "email";
  if (enabled && normalizedMethod === "sms" && !phone && !user.phone) {
    throw new Error("SMS 2FA requires a phone number");
  }

  await dbRun(
    `UPDATE users
     SET twoFactorEnabled = ?, twoFactorMethod = ?, phone = COALESCE(?, phone), updatedAt = CURRENT_TIMESTAMP
     WHERE id = ?`,
    [enabled ? 1 : 0, normalizedMethod, phone || null, user.id]
  );

  return { ...user, twoFactorEnabled: enabled ? 1 : 0, twoFactorMethod: normalizedMethod, phone: phone || user.phone };
}

export async function setUserRole(identifier: string, role: string) {
  const normalizedRole = ["user", "admin"].includes(role) ? role : "";
  if (!normalizedRole) throw new Error("Developer access is controlled by DEV_ACCOUNT_EMAILS");
  const user = await requireUser(identifier);
  await dbRun("UPDATE users SET role = ?, updatedAt = CURRENT_TIMESTAMP WHERE id = ?", [normalizedRole, user.id]);
  return { ...user, role: normalizedRole };
}

export async function getSystemStats() {
  await initializeDatabase();
  const [users, premium, banned, watchlist, notifications, pushSubscriptions] = await Promise.all([
    dbGet("SELECT COUNT(*) as count FROM users", []),
    dbGet("SELECT COUNT(*) as count FROM users WHERE plan = 'premium'", []),
    dbGet("SELECT COUNT(*) as count FROM users WHERE bannedAt IS NOT NULL", []),
    dbGet("SELECT COUNT(*) as count FROM watchlist_items WHERE status = 'active'", []),
    dbGet("SELECT COUNT(*) as count FROM notifications WHERE active = 1", []),
    dbGet("SELECT COUNT(*) as count FROM push_subscriptions WHERE enabled = 1", []),
  ]);

  return {
    users: users?.count || 0,
    premium: premium?.count || 0,
    banned: banned?.count || 0,
    watchlist: watchlist?.count || 0,
    notifications: notifications?.count || 0,
    pushSubscriptions: pushSubscriptions?.count || 0,
  };
}

export async function listUsers(limit: number) {
  await initializeDatabase();
  return dbAll(
    `SELECT id, email, name, plan, bannedAt, premiumRevokesAt, createdAt
     FROM users
     ORDER BY createdAt DESC
     LIMIT ?`,
    [Math.min(Math.max(limit, 1), 25)]
  );
}
