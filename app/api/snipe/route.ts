import { NextRequest, NextResponse } from "next/server";
import { dbGet, dbRun, initializeDatabase } from "@/lib/db";
import { verifyToken, generateId } from "@/lib/auth";
import { getAuthToken } from "@/lib/request-auth";
import { fetchProductInfo } from "@/lib/product-fetcher";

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

    const {
      productLink,
      productTitle,
      productStore,
      productPrice,
      targetSize,
      targetPrice,
      notifyOnPriceDrop,
      notifyOnStock,
      priceDirection,
      notificationMethods,
    } = await req.json();

    if (!productLink) {
      return NextResponse.json(
        { error: "Product link is required" },
        { status: 400 }
      );
    }
    let productUrl: URL;
    try {
      productUrl = new URL(productLink);
      if (!["http:", "https:"].includes(productUrl.protocol)) throw new Error("Invalid protocol");
    } catch {
      return NextResponse.json(
        { error: "Enter a valid product link" },
        { status: 400 }
      );
    }

    const snipeId = generateId();
    const watchlistId = generateId();
    let productInfo: Awaited<ReturnType<typeof fetchProductInfo>> | null = null;
    try {
      productInfo = await fetchProductInfo(productLink);
    } catch (error) {
      console.warn(`Could not fetch product info while creating snipe for ${productLink}:`, error);
    }

    const fallbackTitle = productTitle || productInfo?.title || productUrl.hostname.replace(/^www\./, "");

    await dbRun(
      `INSERT INTO watchlist_items (id, userId, productLink, productTitle, productStore, productPrice, targetPrice, targetSize, productStock, productSizes, status)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'active')`,
      [
        watchlistId,
        decoded.userId,
        productInfo?.url || productLink,
        fallbackTitle,
        productStore || productInfo?.store || "",
        productPrice || productInfo?.price || "",
        targetPrice || "",
        targetSize || "",
        productInfo?.stock || "Unknown",
        JSON.stringify(productInfo?.sizes || []),
      ]
    );

    await dbRun(
      `INSERT INTO snipe_settings (id, userId, watchlistItemId, productLink, targetSize, targetPrice, notifyOnPriceDrop, notifyOnStock, priceDirection, notificationMethods)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        snipeId,
        decoded.userId,
        watchlistId,
        productLink,
        targetSize || null,
        targetPrice || null,
        notifyOnPriceDrop ? 1 : 0,
        notifyOnStock ? 1 : 0,
        priceDirection || "below",
        notificationMethods || "push",
      ]
    );

    const snipeSetting = await dbGet(
      "SELECT * FROM snipe_settings WHERE id = ?",
      [snipeId]
    );
    const watchlistItem = await dbGet("SELECT * FROM watchlist_items WHERE id = ?", [watchlistId]);

    return NextResponse.json({ snipeSetting, watchlistItem }, { status: 201 });
  } catch (error) {
    console.error("Error creating snipe setting:", error);
    return NextResponse.json(
      { error: "Failed to create snipe setting" },
      { status: 500 }
    );
  }
}
