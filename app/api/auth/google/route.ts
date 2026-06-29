import { NextRequest, NextResponse } from "next/server";
import { createRemoteJWKSet, jwtVerify } from "jose";
import { dbGet, dbRun, initializeDatabase } from "@/lib/db";
import { generateId, generateToken } from "@/lib/auth";
import { createVerificationCode, VerificationCooldownError } from "@/lib/verification-codes";
import { EmailQuotaError } from "@/lib/email";
import { SmsProviderError } from "@/lib/sms";

const googleJwks = createRemoteJWKSet(new URL("https://www.googleapis.com/oauth2/v3/certs"));

function getGoogleClientId() {
  return process.env.GOOGLE_CLIENT_ID || process.env.NEXT_PUBLIC_GOOGLE_CLIENT_ID || "";
}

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

export async function GET() {
  const clientId = getGoogleClientId();
  return NextResponse.json(
    { configured: Boolean(clientId), clientId },
    { headers: { "Cache-Control": "no-store" } }
  );
}

export async function POST(req: NextRequest) {
  try {
    const clientId = getGoogleClientId();
    if (!clientId) {
      return NextResponse.json(
        { error: "Google sign-in is missing NEXT_PUBLIC_GOOGLE_CLIENT_ID" },
        { status: 500 }
      );
    }

    const { credential } = await req.json();
    if (typeof credential !== "string" || !credential.trim()) {
      return NextResponse.json(
        { error: "Google credential is required" },
        { status: 400 }
      );
    }

    const { payload } = await jwtVerify(credential, googleJwks, {
      audience: clientId,
      issuer: ["https://accounts.google.com", "accounts.google.com"],
    });

    const googleId = typeof payload.sub === "string" ? payload.sub : "";
    const email = typeof payload.email === "string" ? payload.email.trim().toLowerCase() : "";
    const emailVerified = payload.email_verified === true || payload.email_verified === "true";
    const name = typeof payload.name === "string" && payload.name.trim()
      ? payload.name.trim()
      : email.split("@")[0];

    if (!googleId || !email || !emailVerified) {
      return NextResponse.json(
        { error: "Google account email could not be verified" },
        { status: 401 }
      );
    }

    let user = await dbGet(
      "SELECT id, email, name, phone, twoFactorEnabled, twoFactorMethod, bannedAt, banReason FROM users WHERE googleId = ?",
      [googleId]
    );

    if (!user) {
      user = await dbGet(
        "SELECT id, email, name, googleId, phone, twoFactorEnabled, twoFactorMethod, bannedAt, banReason FROM users WHERE email = ?",
        [email]
      );
      if (user) {
        await dbRun(
          "UPDATE users SET googleId = ?, updatedAt = CURRENT_TIMESTAMP WHERE id = ?",
          [googleId, user.id]
        );
      }
    }

    if (!user) {
      const userId = generateId();
      await dbRun(
        `INSERT INTO users (id, email, password, name, googleId, plan)
         VALUES (?, ?, NULL, ?, ?, 'free')`,
        [userId, email, name, googleId]
      );
      user = { id: userId, email, name, phone: null, twoFactorEnabled: 0, twoFactorMethod: "email" };
    }

    if (user.bannedAt) {
      return NextResponse.json(
        { error: user.banReason ? `Account banned: ${user.banReason}` : "Account banned" },
        { status: 403 }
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
      { success: true, userId: user.id, name: user.name || name, token },
      { status: 200 }
    );

    setAuthCookie(req, response, token);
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
    console.error("Google auth error:", error);
    return NextResponse.json(
      { error: "Google sign-in failed" },
      { status: 401 }
    );
  }
}
