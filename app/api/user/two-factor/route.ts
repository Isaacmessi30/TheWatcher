import { NextRequest, NextResponse } from "next/server";
import { dbGet, dbRun } from "@/lib/db";
import { verifyPassword, verifyToken } from "@/lib/auth";
import { getAuthToken } from "@/lib/request-auth";
import { EmailQuotaError } from "@/lib/email";
import { cleanPhone, SmsProviderError } from "@/lib/sms";
import {
  createVerificationCode,
  VerificationCodeError,
  VerificationCooldownError,
  verifyAndConsumeCode,
  type VerificationDelivery,
} from "@/lib/verification-codes";

function maskEmail(email: string) {
  return email.replace(/^(.).+(@.+)$/, "$1***$2");
}

function maskPhone(phone: string) {
  return phone.length > 4 ? `${phone.slice(0, 3)}***${phone.slice(-2)}` : phone;
}

async function getCurrentUser(userId: string) {
  return dbGet(
    "SELECT id, email, phone, twoFactorEnabled, twoFactorMethod FROM users WHERE id = ?",
    [userId]
  );
}

function getDeliveryTarget(user: any, method: string, phone?: unknown) {
  if (method === "email") {
    return { delivery: "email" as VerificationDelivery, recipient: user.email, masked: maskEmail(user.email) };
  }

  if (method === "sms") {
    const recipient = cleanPhone(phone ?? user.phone);
    if (!recipient || !recipient.startsWith("+")) {
      throw new SmsProviderError("Enter a phone number with country code");
    }
    return { delivery: "sms" as VerificationDelivery, recipient, masked: maskPhone(recipient) };
  }

  throw new VerificationCodeError("Choose email or SMS");
}

export async function POST(req: NextRequest) {
  try {
    const token = getAuthToken(req);
    if (!token) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

    const decoded = verifyToken(token);
    if (!decoded) return NextResponse.json({ error: "Invalid token" }, { status: 401 });

    const { action, method, phone, currentPassword, fallbackEmail } = await req.json();
    const user = await getCurrentUser(decoded.userId);
    if (!user) return NextResponse.json({ error: "User not found" }, { status: 404 });

    if (action === "disable") {
      if (!user.twoFactorEnabled) {
        return NextResponse.json({ success: true, message: "Two-factor authentication is already off" });
      }

      if (!fallbackEmail) {
        const passwordRecord = await dbGet("SELECT password FROM users WHERE id = ?", [decoded.userId]);
        if (!passwordRecord?.password || typeof currentPassword !== "string" || !(await verifyPassword(currentPassword, passwordRecord.password))) {
          return NextResponse.json({ error: "Enter your current password to disable two-factor authentication" }, { status: 403 });
        }

        await dbRun(
          "UPDATE users SET twoFactorEnabled = 0, updatedAt = CURRENT_TIMESTAMP WHERE id = ?",
          [decoded.userId]
        );
        return NextResponse.json({ success: true, twoFactorEnabled: false });
      }

      const target = getDeliveryTarget(user, fallbackEmail ? "email" : user.twoFactorMethod || "email");
      await createVerificationCode({
        userId: decoded.userId,
        email: user.email,
        recipient: target.recipient,
        purpose: "two_factor_disable",
        delivery: target.delivery,
      });

      return NextResponse.json({ success: true, message: "Verification code sent", sentTo: target.masked });
    }

    if (action !== "enable") {
      return NextResponse.json({ error: "Invalid two-factor action" }, { status: 400 });
    }

    const target = getDeliveryTarget(user, method, phone);
    await createVerificationCode({
      userId: decoded.userId,
      email: user.email,
      recipient: target.recipient,
      purpose: "two_factor_setup",
      delivery: target.delivery,
      metadata: {
        method,
        phone: method === "sms" ? target.recipient : undefined,
      },
    });

    return NextResponse.json({ success: true, message: "Verification code sent", sentTo: target.masked });
  } catch (error) {
    if (error instanceof VerificationCooldownError) {
      return NextResponse.json(
        { error: "Please wait before requesting another code", retryAfter: error.retryAfterSeconds },
        { status: 429 }
      );
    }
    if (error instanceof VerificationCodeError || error instanceof SmsProviderError || error instanceof EmailQuotaError) {
      return NextResponse.json({ error: error.message }, { status: 400 });
    }
    console.error("Two-factor request error:", error);
    return NextResponse.json({ error: "Could not send verification code" }, { status: 500 });
  }
}

export async function PUT(req: NextRequest) {
  try {
    const token = getAuthToken(req);
    if (!token) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

    const decoded = verifyToken(token);
    if (!decoded) return NextResponse.json({ error: "Invalid token" }, { status: 401 });

    const { action, method, phone, code } = await req.json();
    const user = await getCurrentUser(decoded.userId);
    if (!user) return NextResponse.json({ error: "User not found" }, { status: 404 });

    if (action === "disable") {
      const target = getDeliveryTarget(user, user.twoFactorMethod || "email");
      await verifyAndConsumeCode({
        userId: decoded.userId,
        email: target.recipient,
        purpose: "two_factor_disable",
        code,
      });

      await dbRun(
        "UPDATE users SET twoFactorEnabled = 0, updatedAt = CURRENT_TIMESTAMP WHERE id = ?",
        [decoded.userId]
      );
      return NextResponse.json({ success: true, twoFactorEnabled: false });
    }

    if (action !== "enable") {
      return NextResponse.json({ error: "Invalid two-factor action" }, { status: 400 });
    }

    const target = getDeliveryTarget(user, method, phone);
    const metadata = await verifyAndConsumeCode({
      userId: decoded.userId,
      email: target.recipient,
      purpose: "two_factor_setup",
      code,
    });

    if (metadata.method !== method || (method === "sms" && metadata.phone !== target.recipient)) {
      return NextResponse.json({ error: "Verification code does not match this setup" }, { status: 400 });
    }

    await dbRun(
      `UPDATE users
       SET phone = ?, twoFactorEnabled = 1, twoFactorMethod = ?, updatedAt = CURRENT_TIMESTAMP
       WHERE id = ?`,
      [method === "sms" ? target.recipient : user.phone || null, method, decoded.userId]
    );

    return NextResponse.json({ success: true, twoFactorEnabled: true, twoFactorMethod: method });
  } catch (error) {
    if (error instanceof VerificationCodeError || error instanceof SmsProviderError) {
      return NextResponse.json({ error: error.message }, { status: 400 });
    }
    console.error("Two-factor verify error:", error);
    return NextResponse.json({ error: "Could not update two-factor authentication" }, { status: 500 });
  }
}
