import { NextRequest, NextResponse } from "next/server";
import { validateCoupon } from "@/lib/coupons";

export const runtime = "nodejs";

export async function POST(request: NextRequest) {
  const { code } = await request.json().catch(() => ({ code: "" }));
  const coupon = await validateCoupon(code);
  if (!coupon) return NextResponse.json({ error: "This coupon is invalid or has expired" }, { status: 404 });
  return NextResponse.json({ code: coupon.code, discountPercent: Number(coupon.discountPercent) });
}
