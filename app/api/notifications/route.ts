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

    const notifications = await dbAll(
      `SELECT id, title, description, notifyDate, notifyTime, repeatPattern, method, active, createdAt
       FROM notifications WHERE userId = ? ORDER BY createdAt DESC`,
      [decoded.userId]
    );

    return NextResponse.json({ notifications });
  } catch (error) {
    console.error("Error fetching notifications:", error);
    return NextResponse.json(
      { error: "Failed to fetch notifications" },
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

    const { title, description, notifyDate, notifyTime, repeatPattern, method } = await req.json();

    if (!title) {
      return NextResponse.json(
        { error: "Title is required" },
        { status: 400 }
      );
    }

    const id = generateId();
    await dbRun(
      `INSERT INTO notifications (id, userId, title, description, notifyDate, notifyTime, repeatPattern, method, active)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, 1)`,
      [id, decoded.userId, title, description || "", notifyDate || null, notifyTime || null, repeatPattern || "none", method || "push"]
    );

    const notification = await dbGet(
      "SELECT * FROM notifications WHERE id = ?",
      [id]
    );

    return NextResponse.json({ notification }, { status: 201 });
  } catch (error) {
    console.error("Error creating notification:", error);
    return NextResponse.json(
      { error: "Failed to create notification" },
      { status: 500 }
    );
  }
}
