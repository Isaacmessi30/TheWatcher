import { NextRequest, NextResponse } from "next/server";
import { dbGet, initializeDatabase } from "@/lib/db";
import { generateToken } from "@/lib/auth";
import { VerificationCodeError, verifyAndConsumeCode } from "@/lib/verification-codes";

function setAuthCookie(req: NextRequest, response: NextResponse, token: string) {
  const host = req.headers.get("host") || "";
  const isLocalhost =
    host.includes("localhost") ||
    host.includes("127.0.0.1") ||
    host.includes(":3000");

  response.cookies.set("auth-token", token, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production" && !isLocalhost,
    sameSite: "lax",
    maxAge: 30 * 24 * 60 * 60,
    path: "/",
  });
}

export async function POST(req: NextRequest) {
  try {
    const { userId, code } = await req.json();
    if (typeof userId !== "string" || !userId || typeof code !== "string") {
      return NextResponse.json({ error: "Verification code is required" }, { status: 400 });
    }

    const user = await dbGet(
      "SELECT id, email, name, phone, twoFactorEnabled, twoFactorMethod, bannedAt, banReason FROM users WHERE id = ?",
      [userId]
    );
    if (!user || !user.twoFactorEnabled) {
      return NextResponse.json({ error: "Invalid or expired code" }, { status: 400 });
    }
    if (user.bannedAt) {
      return NextResponse.json(
        { error: user.banReason ? `Account banned: ${user.banReason}` : "Account banned" },
        { status: 403 }
      );
    }

    const method = user.twoFactorMethod === "sms" ? "sms" : "email";
    const recipient = method === "sms" ? user.phone : user.email;
    if (!recipient) {
      return NextResponse.json({ error: "Two-factor authentication is not configured correctly" }, { status: 400 });
    }

    await verifyAndConsumeCode({
      userId: user.id,
      email: recipient,
      purpose: "login_2fa",
      code,
    });

    const token = generateToken(user.id);
    const response = NextResponse.json(
      { success: true, userId: user.id, name: user.name, token },
      { status: 200 }
    );
    setAuthCookie(req, response, token);
    return response;
  } catch (error) {
    if (error instanceof VerificationCodeError) {
      return NextResponse.json({ error: error.message }, { status: 400 });
    }
    console.error("2FA verify error:", error);
    return NextResponse.json({ error: "Could not verify code" }, { status: 500 });
  }
}
