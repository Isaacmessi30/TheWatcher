import { NextRequest, NextResponse } from "next/server";
import { dbAll } from "@/lib/db";
import { banUser, grantPremium, parseDuration, revokePremium, setTwoFactor, setUserRole, unbanUser } from "@/lib/admin-actions";
import { withEffectiveUserRole } from "@/lib/developer-access";
import { requireDevUser } from "@/lib/server-auth";

export const runtime = "nodejs";

export async function GET(request: NextRequest) {
  try {
    await requireDevUser(request);
    const query = new URL(request.url).searchParams.get("query")?.trim().toLowerCase() || "";
    const users = await dbAll(
      `SELECT id, email, name, plan, role, phone, twoFactorEnabled, twoFactorMethod, bannedAt, banReason, premiumRevokesAt, createdAt
       FROM users
       WHERE ? = '' OR lower(email) LIKE ? OR lower(name) LIKE ? OR id = ?
       ORDER BY createdAt DESC
       LIMIT 25`,
      [query, `%${query}%`, `%${query}%`, query]
    );
    return NextResponse.json({ users: users.map(withEffectiveUserRole) });
  } catch (error) {
    return NextResponse.json({ error: error instanceof Error ? error.message : "Unauthorized" }, { status: 401 });
  }
}

export async function PATCH(request: NextRequest) {
  try {
    await requireDevUser(request);
    const { identifier, action, duration, reason, role, method, phone } = await request.json();
    if (typeof identifier !== "string" || !identifier.trim()) {
      return NextResponse.json({ error: "User email or id is required" }, { status: 400 });
    }

    if (action === "give_premium") return NextResponse.json({ user: await grantPremium(identifier, parseDuration(duration), "dev-dashboard") });
    if (action === "revoke_premium") return NextResponse.json({ user: await revokePremium(identifier, parseDuration(duration)) });
    if (action === "ban") return NextResponse.json({ user: await banUser(identifier, reason || "Banned from dev dashboard") });
    if (action === "unban") return NextResponse.json({ user: await unbanUser(identifier) });
    if (action === "enable_2fa") return NextResponse.json({ user: await setTwoFactor(identifier, true, method || "email", phone) });
    if (action === "disable_2fa") return NextResponse.json({ user: await setTwoFactor(identifier, false) });
    if (action === "set_role") return NextResponse.json({ user: await setUserRole(identifier, role) });

    return NextResponse.json({ error: "Invalid action" }, { status: 400 });
  } catch (error) {
    return NextResponse.json({ error: error instanceof Error ? error.message : "Update failed" }, { status: 500 });
  }
}
