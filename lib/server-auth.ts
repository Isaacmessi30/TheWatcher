import type { NextRequest } from "next/server";
import { dbGet } from "./db";
import { verifyToken } from "./auth";
import { getAuthToken } from "./request-auth";
import { isDeveloperUser, withEffectiveUserRole } from "./developer-access";

export async function getRequestUser(request: NextRequest) {
  const token = getAuthToken(request);
  if (!token) return null;

  const decoded = verifyToken(token);
  if (!decoded) return null;

  const user = await dbGet(
    `SELECT id, email, name, phone, plan, role, twoFactorEnabled, twoFactorMethod,
            bannedAt, banReason, premiumRevokesAt, createdAt
     FROM users
     WHERE id = ?`,
    [decoded.userId]
  );

  if (!user || user.bannedAt) return null;
  return withEffectiveUserRole(user);
}

export function isDevUser(user: any) {
  return isDeveloperUser(user);
}

export async function requireRequestUser(request: NextRequest) {
  const user = await getRequestUser(request);
  if (!user) throw new Error("Unauthorized");
  return user;
}

export async function requireDevUser(request: NextRequest) {
  const user = await requireRequestUser(request);
  if (!isDevUser(user)) throw new Error("Forbidden");
  return user;
}
