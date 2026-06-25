import { NextRequest, NextResponse } from "next/server";
import { dbGet, dbRun, initializeDatabase } from "@/lib/db";
import { hashPassword, generateToken, generateId } from "@/lib/auth";

export async function POST(req: NextRequest) {
  try {
    const { email, password, name } = await req.json();
    const normalizedEmail = typeof email === "string" ? email.trim().toLowerCase() : "";
    const displayName =
      typeof name === "string" && name.trim() ? name.trim() : normalizedEmail.split("@")[0];

    if (!normalizedEmail || !password || password.length < 8) {
      return NextResponse.json(
        { error: "Invalid email or password (min 8 characters)" },
        { status: 400 }
      );
    }

    const existingUser = await dbGet("SELECT id FROM users WHERE email = ?", [normalizedEmail]);
    if (existingUser) {
      return NextResponse.json(
        { error: "Email already registered" },
        { status: 400 }
      );
    }

    const userId = generateId();
    const hashedPassword = await hashPassword(password);

    await dbRun(
      `INSERT INTO users (id, email, password, name, plan) 
       VALUES (?, ?, ?, ?, 'free')`,
      [userId, normalizedEmail, hashedPassword, displayName]
    );

    const token = generateToken(userId);

    const response = NextResponse.json(
      { success: true, userId, name: displayName, token },
      { status: 201 }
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
    console.error("Signup error:", error);
    return NextResponse.json(
      { error: "An error occurred during signup" },
      { status: 500 }
    );
  }
}
