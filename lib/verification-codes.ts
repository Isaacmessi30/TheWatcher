import { createHash, randomInt, timingSafeEqual } from "crypto";
import { dbAll, dbGet, dbRun } from "./db";
import { generateId } from "./auth";
import { getJwtSecret } from "./auth-secret";
import { sendEmail } from "./email";
import { sendSms } from "./sms";
import { verificationCodeEmail } from "./email-templates";

export type VerificationPurpose =
  | "password_reset"
  | "password_change"
  | "email_change"
  | "login_2fa"
  | "two_factor_setup"
  | "two_factor_disable";

export type VerificationDelivery = "email" | "sms";

export class VerificationCooldownError extends Error {
  retryAfterSeconds: number;

  constructor(retryAfterSeconds: number) {
    super(`Please wait ${retryAfterSeconds} seconds before requesting another code.`);
    this.name = "VerificationCooldownError";
    this.retryAfterSeconds = retryAfterSeconds;
  }
}

export class VerificationCodeError extends Error {
  constructor(message = "Invalid or expired code") {
    super(message);
    this.name = "VerificationCodeError";
  }
}

interface CreateVerificationCodeOptions {
  userId: string;
  email: string;
  recipient?: string;
  purpose: VerificationPurpose;
  delivery?: VerificationDelivery;
  metadata?: Record<string, unknown>;
}

interface VerifyVerificationCodeOptions {
  userId?: string;
  email: string;
  purpose: VerificationPurpose;
  code: string;
}

const codeTtlMs = 15 * 60 * 1000;
const minSendGapMs = 60 * 1000;
const burstWindowMs = 15 * 60 * 1000;
const burstLimit = 3;
const dailyLimit = 8;

export function normalizeEmail(value: unknown) {
  return typeof value === "string" ? value.trim().toLowerCase() : "";
}

function hashCode(email: string, purpose: VerificationPurpose, code: string) {
  return createHash("sha256")
    .update(`${getJwtSecret()}:${email}:${purpose}:${code}`)
    .digest("hex");
}

function safeEqual(left: string, right: string) {
  const leftBuffer = Buffer.from(left);
  const rightBuffer = Buffer.from(right);
  return leftBuffer.length === rightBuffer.length && timingSafeEqual(leftBuffer, rightBuffer);
}

function formatPurpose(purpose: VerificationPurpose) {
  if (purpose === "password_reset") return "reset your password";
  if (purpose === "password_change") return "change your password";
  if (purpose === "email_change") return "change your email";
  if (purpose === "login_2fa") return "finish signing in";
  if (purpose === "two_factor_disable") return "turn off two-factor authentication";
  return "turn on two-factor authentication";
}

async function assertVerificationCooldown(email: string, purpose: VerificationPurpose) {
  const sinceDay = new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString();
  const rows = await dbAll(
    `SELECT createdAt FROM verification_codes
     WHERE email = ? AND purpose = ? AND createdAt > ?
     ORDER BY createdAt DESC`,
    [email, purpose, sinceDay]
  );

  const latest = rows[0]?.createdAt ? new Date(rows[0].createdAt).getTime() : 0;
  const now = Date.now();

  if (latest && now - latest < minSendGapMs) {
    throw new VerificationCooldownError(Math.ceil((minSendGapMs - (now - latest)) / 1000));
  }

  const recent = rows.filter((row) => now - new Date(row.createdAt).getTime() < burstWindowMs);
  if (recent.length >= burstLimit) {
    throw new VerificationCooldownError(Math.ceil((burstWindowMs - (now - latest)) / 1000));
  }

  if (rows.length >= dailyLimit) {
    const oldest = new Date(rows[rows.length - 1].createdAt).getTime();
    throw new VerificationCooldownError(Math.ceil((24 * 60 * 60 * 1000 - (now - oldest)) / 1000));
  }
}

export async function createVerificationCode({
  userId,
  email,
  recipient,
  purpose,
  delivery = "email",
  metadata = {},
}: CreateVerificationCodeOptions) {
  const normalizedEmail = normalizeEmail(recipient || email);
  const code = String(randomInt(100000, 1000000));
  const id = generateId();
  const expiresAt = new Date(Date.now() + codeTtlMs).toISOString();

  await assertVerificationCooldown(normalizedEmail, purpose);
  await dbRun(
    `UPDATE verification_codes
     SET consumedAt = CURRENT_TIMESTAMP
     WHERE userId = ? AND email = ? AND purpose = ? AND consumedAt IS NULL`,
    [userId, normalizedEmail, purpose]
  );
  await dbRun(
    `INSERT INTO verification_codes (id, userId, email, purpose, codeHash, metadata, expiresAt)
     VALUES (?, ?, ?, ?, ?, ?, ?)`,
    [id, userId, normalizedEmail, purpose, hashCode(normalizedEmail, purpose, code), JSON.stringify(metadata), expiresAt]
  );

  try {
    if (delivery === "sms") {
      await sendSms(normalizedEmail, `The Watcher code: ${code}. It expires in 15 minutes.`, purpose);
    } else {
      await sendEmail({
        to: normalizedEmail,
        subject: "Your The Watcher verification code",
        purpose,
        text: `Your The Watcher code is ${code}. It expires in 15 minutes.`,
        html: verificationCodeEmail({ purposeText: formatPurpose(purpose), code }),
      });
    }
  } catch (error) {
    await dbRun("DELETE FROM verification_codes WHERE id = ?", [id]).catch(() => undefined);
    throw error;
  }

  return { expiresAt };
}

export async function verifyAndConsumeCode({ userId, email, purpose, code }: VerifyVerificationCodeOptions) {
  const normalizedEmail = normalizeEmail(email);
  const normalizedCode = typeof code === "string" ? code.trim() : "";
  if (!/^\d{6}$/.test(normalizedCode)) throw new VerificationCodeError();

  const record = await dbGet(
    `SELECT id, userId, codeHash, metadata, expiresAt
     FROM verification_codes
     WHERE email = ? AND purpose = ? AND consumedAt IS NULL
     ORDER BY createdAt DESC
     LIMIT 1`,
    [normalizedEmail, purpose]
  );

  if (!record) throw new VerificationCodeError();
  if (userId && record.userId !== userId) throw new VerificationCodeError();
  if (new Date(record.expiresAt).getTime() < Date.now()) throw new VerificationCodeError();
  if (!safeEqual(record.codeHash, hashCode(normalizedEmail, purpose, normalizedCode))) {
    throw new VerificationCodeError();
  }

  await dbRun("UPDATE verification_codes SET consumedAt = CURRENT_TIMESTAMP WHERE id = ?", [record.id]);

  try {
    return record.metadata ? JSON.parse(record.metadata) : {};
  } catch {
    return {};
  }
}
