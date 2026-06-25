import { NextRequest, NextResponse } from "next/server";
import { dbAll, initializeDatabase } from "@/lib/db";
import { verifyToken } from "@/lib/auth";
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

    const history = await dbAll(
      `SELECT id, type, title, body, sentAt, status
       FROM notification_history WHERE userId = ? ORDER BY sentAt DESC`,
      [decoded.userId]
    );

    return NextResponse.json({ history });
  } catch (error) {
    console.error("Error fetching notification history:", error);
    return NextResponse.json(
      { error: "Failed to fetch history" },
      { status: 500 }
    );
  }
}
