import { NextRequest, NextResponse } from "next/server";
import { dbGet, initializeDatabase } from "@/lib/db";
import { verifyPassword, generateToken } from "@/lib/auth";
import { createVerificationCode, VerificationCooldownError } from "@/lib/verification-codes";
import { EmailQuotaError } from "@/lib/email";
import { SmsProviderError } from "@/lib/sms";

export async function POST(req: NextRequest) {
  try {
    const { email, password } = await req.json();
    const normalizedEmail = typeof email === "string" ? email.trim().toLowerCase() : "";

    if (!normalizedEmail || !password) {
      return NextResponse.json(
        { error: "Email and password required" },
        { status: 400 }
      );
    }

    const user = await dbGet(
      "SELECT id, email, password, name, phone, twoFactorEnabled, twoFactorMethod, bannedAt, banReason FROM users WHERE email = ?",
      [normalizedEmail]
    );

    if (!user || !user.password) {
      return NextResponse.json(
        { error: "Invalid email or password" },
        { status: 401 }
      );
    }

    if (user.bannedAt) {
      return NextResponse.json(
        { error: user.banReason ? `Account banned: ${user.banReason}` : "Account banned" },
        { status: 403 }
      );
    }

    const passwordValid = await verifyPassword(password, user.password);
    if (!passwordValid) {
      return NextResponse.json(
        { error: "Invalid email or password" },
        { status: 401 }
      );
    }

    if (user.twoFactorEnabled) {
      const method = user.twoFactorMethod === "sms" ? "sms" : "email";
      const recipient = method === "sms" ? user.phone : user.email;
      if (!recipient) {
        return NextResponse.json(
          { error: "Two-factor authentication is not configured correctly" },
          { status: 400 }
        );
      }

      await createVerificationCode({
        userId: user.id,
        email: user.email,
        recipient,
        purpose: "login_2fa",
        delivery: method,
      });

      return NextResponse.json(
        { success: true, requiresTwoFactor: true, userId: user.id, method },
        { status: 200 }
      );
    }

    const token = generateToken(user.id);

    const response = NextResponse.json(
      { success: true, userId: user.id, name: user.name, token },
      { status: 200 }
    );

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

    return response;
  } catch (error) {
    if (error instanceof VerificationCooldownError) {
      return NextResponse.json(
        { error: "Please wait before requesting another code", retryAfter: error.retryAfterSeconds },
        { status: 429 }
      );
    }
    if (error instanceof EmailQuotaError || error instanceof SmsProviderError) {
      return NextResponse.json({ error: error.message }, { status: 429 });
    }
    console.error("Login error:", error);
    return NextResponse.json(
      { error: "An error occurred during login" },
      { status: 500 }
    );
  }
}
