import { NextRequest, NextResponse } from "next/server";
import { verifyToken } from "@/lib/auth";
import { fetchProductInfo, ProductFetchError } from "@/lib/product-fetcher";
import { getAuthToken } from "@/lib/request-auth";
import { dbAll, dbRun, initializeDatabase } from "@/lib/db";
import { deliverAlert } from "@/lib/notification-delivery";

export const runtime = "nodejs";

function parseNumber(value: unknown): number | null {
  if (typeof value === "number" && Number.isFinite(value)) return value;
  if (typeof value !== "string") return null;
  const normalized = value.replace(/\s/g, "").replace(",", ".");
  const match = normalized.match(/\d+(?:\.\d+)?/);
  return match ? Number(match[0]) : null;
}

function parseSizes(value: unknown): string[] {
  if (typeof value !== "string") return [];
  try {
    const parsed = JSON.parse(value);
    return Array.isArray(parsed) ? parsed.filter((item) => typeof item === "string") : [];
  } catch {
    return [];
  }
}

function includesSize(sizes: string[], targetSize: string | null | undefined) {
  if (!targetSize) return false;
  return sizes.some((size) => size.toLowerCase() === targetSize.toLowerCase());
}

function targetReached(price: number, target: number, direction: string | null | undefined) {
  return direction === "above" ? price >= target : price <= target;
}

function buildAlerts(item: any, next: Awaited<ReturnType<typeof fetchProductInfo>>) {
  const alerts: { title: string; body: string; type: string }[] = [];
  const previousPrice = parseNumber(item.productPrice);
  const nextPrice = next.numericPrice ?? parseNumber(next.price);
  const targetPrice = parseNumber(item.snipeTargetPrice ?? item.targetPrice);
  const previousSizes = parseSizes(item.productSizes);
  const productTitle = next.title || item.productTitle || item.productLink;

  if (nextPrice !== null && targetPrice !== null) {
    const wasReached = previousPrice !== null && targetReached(previousPrice, targetPrice, item.priceDirection);
    const isReached = targetReached(nextPrice, targetPrice, item.priceDirection);
    if (!wasReached && isReached) {
      alerts.push({
        title: "Target price reached",
        body: `${productTitle} is now ${next.price || nextPrice}.`,
        type: "target-price",
      });
    }
  }

  if (item.notifyOnPriceDrop && previousPrice !== null && nextPrice !== null && nextPrice < previousPrice) {
    alerts.push({
      title: "Price drop",
      body: `${productTitle} dropped from ${item.productPrice} to ${next.price || nextPrice}.`,
      type: "price-drop",
    });
  }

  if (item.notifyOnStock && item.productStock !== "In stock" && next.stock === "In stock") {
    alerts.push({
      title: "Back in stock",
      body: `${productTitle} is back in stock.`,
      type: "restock",
    });
  }

  if (item.targetSize && !includesSize(previousSizes, item.targetSize) && includesSize(next.sizes, item.targetSize)) {
    alerts.push({
      title: `Size ${item.targetSize} is available`,
      body: `${productTitle} is available in ${item.targetSize}.`,
      type: "size-restock",
    });
  }

  return alerts;
}

async function runScheduledCheck(request: NextRequest) {
  const secret = request.headers.get("authorization");
  const cronAllowed =
    process.env.CRON_SECRET
      ? secret === `Bearer ${process.env.CRON_SECRET}`
      : process.env.NODE_ENV !== "production";

  if (!cronAllowed) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const items = await dbAll(
    `SELECT
       w.*,
       u.email,
       u.phone,
       s.targetPrice AS snipeTargetPrice,
       s.notifyOnPriceDrop,
       s.notifyOnStock,
       s.priceDirection,
       s.notificationMethods
     FROM watchlist_items w
     JOIN users u ON u.id = w.userId
     LEFT JOIN snipe_settings s ON s.watchlistItemId = w.id
     WHERE w.status = 'active'`,
    []
  );

  let checked = 0;
  let failed = 0;
  let alertsQueued = 0;

  for (const item of items) {
    try {
      const next = await fetchProductInfo(item.productLink);
      checked += 1;

      const alerts = buildAlerts(item, next);
      for (const alert of alerts) {
        await deliverAlert({
          userId: item.userId,
          email: item.email,
          phone: item.phone,
          title: alert.title,
          body: alert.body,
          type: alert.type,
          methods: item.notificationMethods || "push",
        });
        alertsQueued += 1;
      }

      await dbRun(
        `UPDATE watchlist_items
         SET productTitle = ?, productStore = ?, productPrice = ?, productStock = ?, productSizes = ?,
             lastCheckedAt = CURRENT_TIMESTAMP,
             lastAlertedAt = CASE WHEN ? > 0 THEN CURRENT_TIMESTAMP ELSE lastAlertedAt END,
             updatedAt = CURRENT_TIMESTAMP
         WHERE id = ?`,
        [
          next.isFallback ? item.productTitle || next.title || "" : next.title || item.productTitle || "",
          next.isFallback ? item.productStore || next.store || "" : next.store || item.productStore || "",
          next.price || item.productPrice || "",
          next.isFallback ? item.productStock || "Unknown" : next.stock || "Unknown",
          next.isFallback ? item.productSizes || "[]" : JSON.stringify(next.sizes || []),
          alerts.length,
          item.id,
        ]
      );
    } catch (error) {
      failed += 1;
      console.error(`Scheduled product check failed for ${item.productLink}:`, error);
      await dbRun(
        "UPDATE watchlist_items SET lastCheckedAt = CURRENT_TIMESTAMP, updatedAt = CURRENT_TIMESTAMP WHERE id = ?",
        [item.id]
      );
    }
  }

  return NextResponse.json({
    checked,
    failed,
    alertsQueued,
    message: "Scheduled checker completed.",
  });
}

export async function GET(request: NextRequest) {
  return runScheduledCheck(request);
}

export async function POST(request: NextRequest) {
  const body = await request.json().catch(() => null) as { link?: unknown; scheduled?: unknown } | null;

  if (typeof body?.link === "string") {
    const token = getAuthToken(request);
    if (!token || !verifyToken(token)) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    try {
      return NextResponse.json(await fetchProductInfo(body.link));
    } catch (error) {
      if (error instanceof ProductFetchError) {
        return NextResponse.json({ error: error.message }, { status: error.status });
      }
      console.error("Product fetch failed:", error);
      return NextResponse.json({ error: "Could not read this product" }, { status: 500 });
    }
  }

  if (!body) {
    return NextResponse.json({ error: "A JSON request body is required" }, { status: 400 });
  }

  return runScheduledCheck(request);
}
