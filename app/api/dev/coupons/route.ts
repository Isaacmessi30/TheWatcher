import { NextRequest, NextResponse } from "next/server";
import { createCoupon, deleteCoupon, listCoupons, setCouponActive } from "@/lib/coupons";
import { requireDevUser } from "@/lib/server-auth";

export const runtime = "nodejs";

export async function GET(request: NextRequest) {
  try {
    await requireDevUser(request);
    return NextResponse.json({ coupons: await listCoupons() });
  } catch (error) {
    return NextResponse.json({ error: error instanceof Error ? error.message : "Unauthorized" }, { status: 401 });
  }
}

export async function POST(request: NextRequest) {
  try {
    await requireDevUser(request);
    const { code, discountPercent, expiresAt, maxUses } = await request.json();
    const coupon = await createCoupon({
      code: String(code || ""),
      discountPercent: Number(discountPercent),
      expiresAt: String(expiresAt || ""),
      maxUses: Number(maxUses),
    });
    return NextResponse.json({ coupon }, { status: 201 });
  } catch (error) {
    return NextResponse.json({ error: error instanceof Error ? error.message : "Could not create coupon" }, { status: 400 });
  }
}

export async function PATCH(request: NextRequest) {
  try {
    await requireDevUser(request);
    const { id, active } = await request.json();
    if (typeof id !== "string" || !id) return NextResponse.json({ error: "Coupon id is required" }, { status: 400 });
    return NextResponse.json({ coupon: await setCouponActive(id, Boolean(active)) });
  } catch (error) {
    return NextResponse.json({ error: error instanceof Error ? error.message : "Could not update coupon" }, { status: 400 });
  }
}

export async function DELETE(request: NextRequest) {
  try {
    await requireDevUser(request);
    const id = new URL(request.url).searchParams.get("id");
    if (!id) return NextResponse.json({ error: "Coupon id is required" }, { status: 400 });
    await deleteCoupon(id);
    return NextResponse.json({ success: true });
  } catch (error) {
    return NextResponse.json({ error: error instanceof Error ? error.message : "Could not delete coupon" }, { status: 400 });
  }
}
