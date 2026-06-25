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

    const notification = await dbGet(
      "SELECT userId FROM notifications WHERE id = ?",
      [id]
    );

    if (!notification || notification.userId !== decoded.userId) {
      return NextResponse.json({ error: "Not found" }, { status: 404 });
    }

    const { title, description, notifyDate, notifyTime, repeatPattern, method, active } = await req.json();

    const updates = [];
    const values = [];

    if (title !== undefined) {
      updates.push("title = ?");
      values.push(title);
    }
    if (description !== undefined) {
      updates.push("description = ?");
      values.push(description);
    }
    if (notifyDate !== undefined) {
      updates.push("notifyDate = ?");
      values.push(notifyDate);
    }
    if (notifyTime !== undefined) {
      updates.push("notifyTime = ?");
      values.push(notifyTime);
    }
    if (repeatPattern !== undefined) {
      updates.push("repeatPattern = ?");
      values.push(repeatPattern);
    }
    if (method !== undefined) {
      updates.push("method = ?");
      values.push(method);
    }
    if (active !== undefined) {
      updates.push("active = ?");
      values.push(active ? 1 : 0);
    }

    if (updates.length === 0) {
      return NextResponse.json(
        { error: "No fields to update" },
        { status: 400 }
      );
    }

    values.push(id);

    await dbRun(
      `UPDATE notifications SET ${updates.join(", ")} WHERE id = ?`,
      values
    );

    const updatedNotification = await dbGet(
      "SELECT * FROM notifications WHERE id = ?",
      [id]
    );

    return NextResponse.json({ notification: updatedNotification });
  } catch (error) {
    console.error("Error updating notification:", error);
    return NextResponse.json(
      { error: "Failed to update notification" },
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

    const notification = await dbGet(
      "SELECT userId FROM notifications WHERE id = ?",
      [id]
    );

    if (!notification || notification.userId !== decoded.userId) {
      return NextResponse.json({ error: "Not found" }, { status: 404 });
    }

    await dbRun(
      "DELETE FROM notifications WHERE id = ?",
      [id]
    );

    return NextResponse.json({ success: true });
  } catch (error) {
    console.error("Error deleting notification:", error);
    return NextResponse.json(
      { error: "Failed to delete notification" },
      { status: 500 }
    );
  }
}
