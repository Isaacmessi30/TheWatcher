import { NextRequest, NextResponse } from "next/server";
import { dbGet, dbRun, initializeDatabase } from "@/lib/db";
import { verifyToken, generateId } from "@/lib/auth";
import { getAuthToken } from "@/lib/request-auth";
import Stripe from "stripe";
import config from "@/config.json";
import couponCodes from "@/couponCodes.json";

function getStripe() {
  const secretKey = process.env.STRIPE_SECRET_KEY?.trim();
  if (!secretKey || secretKey.startsWith("sk_test_your_") || secretKey.startsWith("sk_live_your_")) {
    return null;
  }

  return new Stripe(secretKey, {
    apiVersion: "2023-10-16",
  });
}

function validCouponDiscount(couponCode: unknown) {
  if (typeof couponCode !== "string") return 0;
  const normalizedCode = couponCode.trim().toUpperCase();
  if (!normalizedCode) return 0;

  const coupon = couponCodes.find((item) => item.code === normalizedCode);
  const valid =
    coupon &&
    coupon.active &&
    new Date(coupon.expiresAt) >= new Date() &&
    coupon.uses < coupon.maxUses;

  return valid ? coupon.discountPercent : 0;
}

async function activatePremium(userId: string) {
  await dbRun("UPDATE users SET plan = 'premium', updatedAt = CURRENT_TIMESTAMP WHERE id = ?", [userId]);

  await dbRun(
    `INSERT INTO subscription (id, userId, plan, status, currentPeriodEnd)
     VALUES (?, ?, 'premium', 'active', NULL)
     ON CONFLICT(userId) DO UPDATE SET
       plan = 'premium',
       status = 'active',
       currentPeriodEnd = NULL`,
    [generateId(), userId]
  );
}

export async function POST(req: NextRequest) {
  try {
    const token = getAuthToken(req);
    if (!token) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const decoded = verifyToken(token);
    if (!decoded) {
      return NextResponse.json({ error: "Invalid token" }, { status: 401 });
    }

    const body = await req.json().catch(() => ({}));
    const discountPercent = validCouponDiscount(body?.couponCode);
    const finalPrice = Math.max(0, Math.round(config.premiumPrice * (1 - discountPercent / 100)));

    const user = await dbGet("SELECT email, plan FROM users WHERE id = ?", [decoded.userId]);
    if (!user) {
      return NextResponse.json({ error: "User not found" }, { status: 404 });
    }

    if (finalPrice <= 0) {
      await activatePremium(decoded.userId);
      return NextResponse.json({
        activated: true,
        message: "Premium activated.",
      });
    }

    const stripe = getStripe();
    if (!stripe) {
      return NextResponse.json(
        { error: "Stripe is not configured. Add STRIPE_SECRET_KEY to .env.local before enabling paid Premium checkout." },
        { status: 503 }
      );
    }

    let subscription = await dbGet(
      "SELECT stripeCustomerId FROM subscription WHERE userId = ?",
      [decoded.userId]
    );

    let customerId = subscription?.stripeCustomerId;

    if (!customerId) {
      const customer = await stripe.customers.create({
        email: user.email,
      });
      customerId = customer.id;

      const subId = generateId();
      await dbRun(
        "INSERT INTO subscription (id, userId, stripeCustomerId) VALUES (?, ?, ?)",
        [subId, decoded.userId, customerId]
      );
    }

    const checkoutSession = await stripe.checkout.sessions.create({
      customer: customerId,
      payment_method_types: ["card"],
      line_items: [
        {
          price_data: {
            currency: "sek",
            product_data: {
              name: "The Watcher Premium",
              description: "Unlimited product tracking, faster checks, and premium delivery methods",
            },
            unit_amount: finalPrice * 100,
            recurring: {
              interval: "month",
              interval_count: 1,
            },
          },
          quantity: 1,
        },
      ],
      mode: "subscription",
      success_url: `${process.env.NEXT_PUBLIC_APP_URL || "http://localhost:3000"}/premium?success=true`,
      cancel_url: `${process.env.NEXT_PUBLIC_APP_URL || "http://localhost:3000"}/premium?canceled=true`,
    });

    return NextResponse.json({
      sessionId: checkoutSession.id,
      url: checkoutSession.url,
    });
  } catch (error) {
    console.error("Stripe checkout error:", error);
    return NextResponse.json(
      { error: "Failed to create checkout session" },
      { status: 500 }
    );
  }
}
