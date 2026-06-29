import { generateId } from "./auth";
import { dbAll, dbGet, dbRun } from "./db";

export type CouponInput = {
  code: string;
  discountPercent: number;
  expiresAt: string;
  maxUses: number;
};

export async function listCoupons() {
  return dbAll(
    `SELECT id, code, discountPercent, active, expiresAt, maxUses, uses, createdAt, updatedAt
     FROM coupons
     ORDER BY createdAt DESC`,
    []
  );
}

export async function validateCoupon(code: unknown) {
  if (typeof code !== "string" || !code.trim()) return null;
  const coupon = await dbGet(
    `SELECT id, code, discountPercent, active, expiresAt, maxUses, uses
     FROM coupons
     WHERE code = ?`,
    [code.trim().toUpperCase()]
  );

  if (!coupon || !coupon.active || Number(coupon.uses) >= Number(coupon.maxUses)) return null;
  if (new Date(coupon.expiresAt).getTime() < Date.now()) return null;
  return coupon;
}

export async function createCoupon(input: CouponInput) {
  const code = input.code.trim().toUpperCase();
  if (!/^[A-Z0-9_-]{3,24}$/.test(code)) throw new Error("Coupon code must be 3–24 letters or numbers");
  if (!Number.isFinite(input.discountPercent) || input.discountPercent < 1 || input.discountPercent > 100) {
    throw new Error("Discount must be between 1 and 100");
  }
  if (!Number.isInteger(input.maxUses) || input.maxUses < 1) throw new Error("Max uses must be at least 1");
  if (Number.isNaN(new Date(input.expiresAt).getTime())) throw new Error("A valid expiry date is required");

  await dbRun(
    `INSERT INTO coupons (id, code, discountPercent, active, expiresAt, maxUses, uses)
     VALUES (?, ?, ?, 1, ?, ?, 0)`,
    [generateId(), code, input.discountPercent, input.expiresAt, input.maxUses]
  );
  return dbGet("SELECT * FROM coupons WHERE code = ?", [code]);
}

export async function setCouponActive(id: string, active: boolean) {
  await dbRun(
    "UPDATE coupons SET active = ?, updatedAt = CURRENT_TIMESTAMP WHERE id = ?",
    [active ? 1 : 0, id]
  );
  return dbGet("SELECT * FROM coupons WHERE id = ?", [id]);
}

export async function deleteCoupon(id: string) {
  await dbRun("DELETE FROM coupons WHERE id = ?", [id]);
}

export async function incrementCouponUse(id: string) {
  await dbRun(
    `UPDATE coupons
     SET uses = uses + 1, updatedAt = CURRENT_TIMESTAMP
     WHERE id = ? AND uses < maxUses`,
    [id]
  );
}
