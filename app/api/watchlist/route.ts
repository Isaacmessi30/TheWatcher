import { NextRequest, NextResponse } from "next/server";
import { dbGet, dbAll, dbRun, initializeDatabase } from "@/lib/db";
import { verifyToken, generateId } from "@/lib/auth";
import { getAuthToken } from "@/lib/request-auth";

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

    const items = await dbAll(
      `SELECT id, productLink, productTitle, productStore, productPrice, targetPrice, targetSize, productStock, productSizes, lastCheckedAt, status 
       FROM watchlist_items WHERE userId = ? ORDER BY createdAt DESC`,
      [decoded.userId]
    );

    return NextResponse.json({ items });
  } catch (error) {
    console.error("Error fetching watchlist:", error);
    return NextResponse.json(
      { error: "Failed to fetch watchlist" },
      { status: 500 }
    );
  }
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

    const { productLink, productTitle, productStore, productPrice, targetPrice, targetSize, productStock, productSizes } = await req.json();

    if (!productLink) {
      return NextResponse.json(
        { error: "Product link is required" },
        { status: 400 }
      );
    }

    const id = generateId();
    await dbRun(
      `INSERT INTO watchlist_items (id, userId, productLink, productTitle, productStore, productPrice, targetPrice, targetSize, productStock, productSizes, status)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'active')`,
      [
        id,
        decoded.userId,
        productLink,
        productTitle || "",
        productStore || "",
        productPrice || "",
        targetPrice || "",
        targetSize || "",
        productStock || "Unknown",
        JSON.stringify(Array.isArray(productSizes) ? productSizes : []),
      ]
    );

    const item = await dbGet(
      "SELECT * FROM watchlist_items WHERE id = ?",
      [id]
    );

    return NextResponse.json({ item }, { status: 201 });
  } catch (error) {
    console.error("Error creating watchlist item:", error);
    return NextResponse.json(
      { error: "Failed to create watchlist item" },
      { status: 500 }
    );
  }
}
