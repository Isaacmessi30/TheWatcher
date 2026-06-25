import { NextRequest, NextResponse } from "next/server";
import { dbGet } from "@/lib/db";
import { verifyPassword, verifyToken } from "@/lib/auth";
import { getAuthToken } from "@/lib/request-auth";
import {
  createVerificationCode,
  normalizeEmail,
  VerificationCooldownError,
  type VerificationPurpose,
} from "@/lib/verification-codes";
import { EmailQuotaError } from "@/lib/email";

export async function POST(req: NextRequest) {
  try {
    const token = getAuthToken(req);
    if (!token) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

    const decoded = verifyToken(token);
    if (!decoded) return NextResponse.json({ error: "Invalid token" }, { status: 401 });

    const { purpose, email, currentPassword } = await req.json();
    if (purpose !== "email_change" && purpose !== "password_change") {
      return NextResponse.json({ error: "Invalid verification purpose" }, { status: 400 });
    }

    const user = await dbGet("SELECT id, email, password FROM users WHERE id = ?", [decoded.userId]);
    if (!user) return NextResponse.json({ error: "User not found" }, { status: 404 });

    const metadata: Record<string, unknown> = {};
    if (purpose === "email_change") {
      if (!user.password || typeof currentPassword !== "string" || !(await verifyPassword(currentPassword, user.password))) {
        return NextResponse.json({ error: "Enter your current password to change email" }, { status: 403 });
      }

      const newEmail = normalizeEmail(email);
      if (!newEmail || !newEmail.includes("@")) {
        return NextResponse.json({ error: "Enter a valid email address" }, { status: 400 });
      }
      if (newEmail === user.email) {
        return NextResponse.json({ error: "This is already your email" }, { status: 400 });
      }

      const existing = await dbGet("SELECT id FROM users WHERE email = ? AND id != ?", [newEmail, decoded.userId]);
      if (existing) {
        return NextResponse.json({ error: "Email already in use" }, { status: 400 });
      }

      metadata.newEmail = newEmail;
    }

    await createVerificationCode({
      userId: decoded.userId,
      email: user.email,
      purpose: purpose as VerificationPurpose,
      metadata,
    });

    return NextResponse.json({
      success: true,
      message: "Verification code sent",
      sentTo: user.email.replace(/^(.).+(@.+)$/, "$1***$2"),
    });
  } catch (error) {
    if (error instanceof VerificationCooldownError) {
      return NextResponse.json(
        { error: "Please wait before requesting another code", retryAfter: error.retryAfterSeconds },
        { status: 429 }
      );
    }
    if (error instanceof EmailQuotaError) {
      return NextResponse.json({ error: error.message }, { status: 429 });
    }
    console.error("Security code error:", error);
    return NextResponse.json({ error: "Could not send verification code" }, { status: 500 });
  }
}
