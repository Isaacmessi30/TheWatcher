import { NextRequest, NextResponse } from "next/server";
import { dbGet, dbRun } from "@/lib/db";
import { generateResetToken } from "@/lib/auth";
import { normalizeEmail } from "@/lib/verification-codes";
import { EmailQuotaError } from "@/lib/email";
import { sendEmail } from "@/lib/email";
import { passwordResetEmail } from "@/lib/email-templates";

export async function POST(req: NextRequest) {
  try {
    const { email } = await req.json();
    const normalizedEmail = normalizeEmail(email);

    if (!normalizedEmail || !normalizedEmail.includes("@")) {
      return NextResponse.json(
        { error: "Enter a valid email address" },
        { status: 400 }
      );
    }

    const user = await dbGet("SELECT id, email, name FROM users WHERE email = ?", [normalizedEmail]);

    if (!user) {
      return NextResponse.json(
        { success: true, message: "If email exists, a reset link has been sent" },
        { status: 200 }
      );
    }

    const token = generateResetToken();
    const expiresAt = new Date(Date.now() + 60 * 60_000).toISOString();
    await dbRun("INSERT INTO password_reset_tokens (token, userId, expiresAt) VALUES (?, ?, ?)", [token, user.id, expiresAt]);

    const appUrl = process.env.NEXT_PUBLIC_APP_URL || new URL(req.url).origin;
    const resetLink = `${appUrl.replace(/\/$/, "")}/forgot-password?token=${encodeURIComponent(token)}`;
    await sendEmail({
      to: normalizedEmail,
      subject: "Create a new The Watcher password",
      purpose: "password_reset",
      text: `Create a new password: ${resetLink}`,
      html: passwordResetEmail({ name: user.name, resetLink }),
    });

    return NextResponse.json(
      { success: true, message: "If email exists, a reset link has been sent" },
      { status: 200 }
    );
  } catch (error) {
    if (error instanceof EmailQuotaError) {
      return NextResponse.json({ error: error.message }, { status: 429 });
    }
    console.error("Forgot password error:", error);
    return NextResponse.json(
      { error: "An error occurred" },
      { status: 500 }
    );
  }
}
