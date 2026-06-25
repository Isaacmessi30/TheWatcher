import { NextRequest, NextResponse } from "next/server";
import { dbRun, dbGet, initializeDatabase } from "@/lib/db";
import { verifyToken, generateId } from "@/lib/auth";
import { getAuthToken } from "@/lib/request-auth";
import config from "@/config.json";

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

    const { adId } = await req.json();

    const today = new Date().toISOString().split("T")[0];
    const adsViewedToday = await dbGet(
      `SELECT COUNT(*) as count FROM ad_views WHERE userId = ? AND DATE(viewedAt) = ?`,
      [decoded.userId, today]
    );

    if (adsViewedToday.count >= config.maxAdRewardsPerDay) {
      return NextResponse.json(
        { error: "Daily ad limit reached" },
        { status: 400 }
      );
    }

    const adViewId = generateId();
    await dbRun(
      "INSERT INTO ad_views (id, userId, adId) VALUES (?, ?, ?)",
      [adViewId, decoded.userId, adId || "default"]
    );

    return NextResponse.json({
      success: true,
      message: "Ad viewed successfully",
      reward: {
        notificationSlots: config.adRewardExtraNotifications,
        watchlistSlots: config.adRewardExtraWatchlistSlots,
      },
    });
  } catch (error) {
    console.error("Error recording ad view:", error);
    return NextResponse.json(
      { error: "Failed to record ad view" },
      { status: 500 }
    );
  }
}
