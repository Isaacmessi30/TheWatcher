import { NextRequest, NextResponse } from "next/server";
import { dbGet, dbAll, dbRun, initializeDatabase } from "@/lib/db";
import { hashPassword, verifyToken } from "@/lib/auth";
import { getAuthToken } from "@/lib/request-auth";
import config from "@/config.json";
import { normalizeEmail, VerificationCodeError, verifyAndConsumeCode } from "@/lib/verification-codes";
import { refreshExpiredPremium } from "@/lib/admin-actions";
import { withEffectiveUserRole } from "@/lib/developer-access";

export async function GET(req: NextRequest) {
  try {
    const token = getAuthToken(req);
    if (!token) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const decoded = verifyToken(token);
    if (!decoded) {
      return NextResponse.json({ error: "Invalid token" }, { status: 401 });
    }

    let user = await dbGet(
      "SELECT id, email, name, phone, role, twoFactorEnabled, twoFactorMethod, plan, bannedAt, banReason, premiumRevokesAt, createdAt FROM users WHERE id = ?",
      [decoded.userId]
    );

    if (!user) {
      return NextResponse.json({ error: "User not found" }, { status: 404 });
    }
    if (user.bannedAt) {
      return NextResponse.json(
        { error: user.banReason ? `Account banned: ${user.banReason}` : "Account banned" },
        { status: 403 }
      );
    }

    if (await refreshExpiredPremium(decoded.userId)) {
      user = await dbGet(
        "SELECT id, email, name, phone, role, twoFactorEnabled, twoFactorMethod, plan, bannedAt, banReason, premiumRevokesAt, createdAt FROM users WHERE id = ?",
        [decoded.userId]
      );
    }

    const watchlistCount = await dbGet(
      "SELECT COUNT(*) as count FROM watchlist_items WHERE userId = ? AND status = 'active'",
      [decoded.userId]
    );

    const notificationCount = await dbGet(
      "SELECT COUNT(*) as count FROM notifications WHERE userId = ? AND active = 1",
      [decoded.userId]
    );

    const freeWatchlistLimit = user.plan === "free" ? config.freeWatchlistLimit : config.premiumWatchlistLimit;
    const freeNotificationLimit = user.plan === "free" ? config.freeNotificationLimit : config.premiumNotificationLimit;

    return NextResponse.json({
      user: {
        ...withEffectiveUserRole(user),
        watchlistUsed: watchlistCount.count,
        watchlistLimit: freeWatchlistLimit,
        notificationsUsed: notificationCount.count,
        notificationsLimit: freeNotificationLimit,
      },
    });
  } catch (error) {
    console.error("Error fetching user profile:", error);
    return NextResponse.json(
      { error: "Failed to fetch profile" },
      { status: 500 }
    );
  }
}

export async function PUT(req: NextRequest) {
  try {
    const token = getAuthToken(req);
    if (!token) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const decoded = verifyToken(token);
    if (!decoded) {
      return NextResponse.json({ error: "Invalid token" }, { status: 401 });
    }

    const { name, email, newPassword, verificationCode } = await req.json();
    const updates = [];
    const values = [];

    if (name !== undefined) {
      updates.push("name = ?");
      values.push(name);
    }

    if (email !== undefined) {
      const normalizedEmail = normalizeEmail(email);
      if (!normalizedEmail || !normalizedEmail.includes("@")) {
        return NextResponse.json(
          { error: "Enter a valid email address" },
          { status: 400 }
        );
      }

      const existing = await dbGet(
        "SELECT id FROM users WHERE email = ? AND id != ?",
        [normalizedEmail, decoded.userId]
      );
      if (existing) {
        return NextResponse.json(
          { error: "Email already in use" },
          { status: 400 }
        );
      }

      const user = await dbGet("SELECT email FROM users WHERE id = ?", [decoded.userId]);
      const metadata = await verifyAndConsumeCode({
        userId: decoded.userId,
        email: user.email,
        purpose: "email_change",
        code: verificationCode,
      });
      if (metadata.newEmail !== normalizedEmail) {
        return NextResponse.json(
          { error: "Verification code does not match this email change" },
          { status: 400 }
        );
      }

      updates.push("email = ?");
      values.push(normalizedEmail);
    }

    if (newPassword !== undefined) {
      if (typeof newPassword !== "string" || newPassword.length < 8) {
        return NextResponse.json(
          { error: "New password must be at least 8 characters" },
          { status: 400 }
        );
      }

      const user = await dbGet("SELECT email FROM users WHERE id = ?", [decoded.userId]);
      await verifyAndConsumeCode({
        userId: decoded.userId,
        email: user.email,
        purpose: "password_change",
        code: verificationCode,
      });

      updates.push("password = ?");
      values.push(await hashPassword(newPassword));
    }

    if (updates.length === 0) {
      return NextResponse.json(
        { error: "No fields to update" },
        { status: 400 }
      );
    }

    values.push(decoded.userId);
    await dbRun(
      `UPDATE users SET ${updates.join(", ")}, updatedAt = CURRENT_TIMESTAMP WHERE id = ?`,
      values
    );

    const user = await dbGet(
      "SELECT id, email, name, phone, twoFactorEnabled, twoFactorMethod, plan FROM users WHERE id = ?",
      [decoded.userId]
    );

    return NextResponse.json({ user });
  } catch (error) {
    if (error instanceof VerificationCodeError) {
      return NextResponse.json(
        { error: error.message },
        { status: 400 }
      );
    }
    console.error("Error updating user:", error);
    return NextResponse.json(
      { error: "Failed to update profile" },
      { status: 500 }
    );
  }
}

export async function DELETE(req: NextRequest) {
  try {
    const token = getAuthToken(req);
    if (!token) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const decoded = verifyToken(token);
    if (!decoded) {
      return NextResponse.json({ error: "Invalid token" }, { status: 401 });
    }

    await dbRun("DELETE FROM notification_history WHERE userId = ?", [decoded.userId]);
    await dbRun("DELETE FROM notifications WHERE userId = ?", [decoded.userId]);
    await dbRun("DELETE FROM snipe_settings WHERE userId = ?", [decoded.userId]);
    await dbRun("DELETE FROM watchlist_items WHERE userId = ?", [decoded.userId]);
    await dbRun("DELETE FROM ad_views WHERE userId = ?", [decoded.userId]);
    await dbRun("DELETE FROM subscription WHERE userId = ?", [decoded.userId]);
    await dbRun("DELETE FROM password_reset_tokens WHERE userId = ?", [decoded.userId]);
    await dbRun("DELETE FROM verification_codes WHERE userId = ?", [decoded.userId]);
    await dbRun("DELETE FROM sms_delivery_log WHERE recipient = (SELECT phone FROM users WHERE id = ?)", [decoded.userId]);
    await dbRun("DELETE FROM sessions WHERE userId = ?", [decoded.userId]);
    await dbRun("DELETE FROM users WHERE id = ?", [decoded.userId]);

    const response = NextResponse.json({ success: true, message: "Account deleted" });
    const host = req.headers.get("host") || "";
    const isLocalhost =
      host.includes("localhost") ||
      host.includes("127.0.0.1") ||
      host.includes(":3000") ||
      host.includes(":3001");

    response.cookies.set("auth-token", "", {
      httpOnly: true,
      secure: process.env.NODE_ENV === "production" && !isLocalhost,
      sameSite: "lax",
      expires: new Date(0),
      path: "/",
    });
    return response;
  } catch (error) {
    console.error("Error deleting user:", error);
    return NextResponse.json(
      { error: "Failed to delete account" },
      { status: 500 }
    );
  }
}
