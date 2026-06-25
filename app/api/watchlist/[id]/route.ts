import { NextRequest, NextResponse } from "next/server";
import { dbGet, dbRun, initializeDatabase } from "@/lib/db";
import { verifyToken } from "@/lib/auth";
import { getAuthToken } from "@/lib/request-auth";

export async function PUT(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await params;
    const token = getAuthToken(req);
    if (!token) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const decoded = verifyToken(token);
    if (!decoded) {
      return NextResponse.json({ error: "Invalid token" }, { status: 401 });
    }

    const item = await dbGet(
      "SELECT userId FROM watchlist_items WHERE id = ?",
      [id]
    );

    if (!item || item.userId !== decoded.userId) {
      return NextResponse.json({ error: "Not found" }, { status: 404 });
    }

    const { productTitle, productStore, productPrice, targetPrice, targetSize, status } = await req.json();

    const updates = [];
    const values = [];

    if (productTitle !== undefined) {
      updates.push("productTitle = ?");
      values.push(productTitle);
    }
    if (productStore !== undefined) {
      updates.push("productStore = ?");
      values.push(productStore);
    }
    if (productPrice !== undefined) {
      updates.push("productPrice = ?");
      values.push(productPrice);
    }
    if (targetPrice !== undefined) {
      updates.push("targetPrice = ?");
      values.push(targetPrice);
    }
    if (targetSize !== undefined) {
      updates.push("targetSize = ?");
      values.push(targetSize);
    }
    if (status !== undefined) {
      updates.push("status = ?");
      values.push(status);
    }

    if (updates.length === 0) {
      return NextResponse.json(
        { error: "No fields to update" },
        { status: 400 }
      );
    }

    updates.push("updatedAt = CURRENT_TIMESTAMP");
    values.push(id);

    await dbRun(
      `UPDATE watchlist_items SET ${updates.join(", ")} WHERE id = ?`,
      values
    );

    const updatedItem = await dbGet(
      "SELECT * FROM watchlist_items WHERE id = ?",
      [id]
    );

    return NextResponse.json({ item: updatedItem });
  } catch (error) {
    console.error("Error updating watchlist item:", error);
    return NextResponse.json(
      { error: "Failed to update watchlist item" },
      { status: 500 }
    );
  }
}

export async function DELETE(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await params;
    const token = getAuthToken(req);
    if (!token) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const decoded = verifyToken(token);
    if (!decoded) {
      return NextResponse.json({ error: "Invalid token" }, { status: 401 });
    }

    const item = await dbGet(
      "SELECT userId FROM watchlist_items WHERE id = ?",
      [id]
    );

    if (!item || item.userId !== decoded.userId) {
      return NextResponse.json({ error: "Not found" }, { status: 404 });
    }

    await dbRun(
      "DELETE FROM watchlist_items WHERE id = ?",
      [id]
    );

    return NextResponse.json({ success: true });
  } catch (error) {
    console.error("Error deleting watchlist item:", error);
    return NextResponse.json(
      { error: "Failed to delete watchlist item" },
      { status: 500 }
    );
  }
}
