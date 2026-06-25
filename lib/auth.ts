import bcrypt from "bcryptjs";
import jwt from "jsonwebtoken";
import { randomBytes } from "crypto";
import { getJwtSecret } from "./auth-secret";

const JWT_EXPIRES_IN = "30d";

export async function hashPassword(password: string): Promise<string> {
  return bcrypt.hash(password, 10);
}

export async function verifyPassword(password: string, hash: string): Promise<boolean> {
  return bcrypt.compare(password, hash);
}

export function generateToken(userId: string): string {
  return jwt.sign({ userId }, getJwtSecret(), { algorithm: "HS256", expiresIn: JWT_EXPIRES_IN });
}

export function verifyToken(token: string): { userId: string } | null {
  try {
    return jwt.verify(token, getJwtSecret(), { algorithms: ["HS256"] }) as { userId: string };
  } catch {
    return null;
  }
}

export function generateResetToken(): string {
  return randomBytes(32).toString("hex");
}

export function generateId(): string {
  return randomBytes(16).toString("hex");
}
