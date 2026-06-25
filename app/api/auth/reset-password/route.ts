import { NextRequest, NextResponse } from "next/server";
import { dbGet, dbRun, initializeDatabase } from "@/lib/db";
import { hashPassword } from "@/lib/auth";
import { normalizeEmail, VerificationCodeError, verifyAndConsumeCode } from "@/lib/verification-codes";

export async function POST(req: NextRequest) {
  try {
    const { token, email, code, password } = await req.json();

    if (!password || password.length < 8) {
      return NextResponse.json(
        { error: "Password must be at least 8 characters" },
        { status: 400 }
      );
    }

    if (!token) {
      const normalizedEmail = normalizeEmail(email);
      if (!normalizedEmail || !normalizedEmail.includes("@")) {
        return NextResponse.json(
          { error: "Enter a valid email address" },
          { status: 400 }
        );
      }

      const user = await dbGet("SELECT id FROM users WHERE email = ?", [normalizedEmail]);
      if (!user) {
        return NextResponse.json(
          { error: "Invalid or expired code" },
          { status: 400 }
        );
      }

      await verifyAndConsumeCode({
        userId: user.id,
        email: normalizedEmail,
        purpose: "password_reset",
        code,
      });

      await dbRun(
        "UPDATE users SET password = ?, updatedAt = CURRENT_TIMESTAMP WHERE id = ?",
        [await hashPassword(password), user.id]
      );

      return NextResponse.json(
        { success: true, message: "Password reset successfully" },
        { status: 200 }
      );
    }

    const resetRecord = await dbGet(
      `SELECT userId, expiresAt FROM password_reset_tokens WHERE token = ?`,
      [token]
    );

    if (!resetRecord) {
      return NextResponse.json(
        { error: "Invalid or expired token" },
        { status: 400 }
      );
    }

    if (new Date(resetRecord.expiresAt) < new Date()) {
      return NextResponse.json(
        { error: "Token has expired" },
        { status: 400 }
      );
    }

    const hashedPassword = await hashPassword(password);

    await dbRun(
      "UPDATE users SET password = ? WHERE id = ?",
      [hashedPassword, resetRecord.userId]
    );

    await dbRun(
      "DELETE FROM password_reset_tokens WHERE token = ?",
      [token]
    );

    return NextResponse.json(
      { success: true, message: "Password reset successfully" },
      { status: 200 }
    );
  } catch (error) {
    if (error instanceof VerificationCodeError) {
      return NextResponse.json(
        { error: error.message },
        { status: 400 }
      );
    }
    console.error("Reset password error:", error);
    return NextResponse.json(
      { error: "An error occurred" },
      { status: 500 }
    );
  }
}
