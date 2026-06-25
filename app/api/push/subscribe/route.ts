import { NextRequest, NextResponse } from "next/server";
import { dbRun, initializeDatabase } from "@/lib/db";
import { generateId, verifyToken } from "@/lib/auth";
import { getAuthToken } from "@/lib/request-auth";

export async function GET() {
  const publicKey = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY?.trim();
  if (!publicKey) {
    return NextResponse.json(
      { error: "Push notifications need NEXT_PUBLIC_VAPID_PUBLIC_KEY and VAPID_PRIVATE_KEY in .env.local" },
      { status: 503 }
    );
  }

  return NextResponse.json({ publicKey });
}

export async function POST(request: NextRequest) {
  const token = getAuthToken(request);
  if (!token) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const decoded = verifyToken(token);
  if (!decoded) return NextResponse.json({ error: "Invalid token" }, { status: 401 });

  const body = await request.json().catch(() => null);
  const endpoint = body?.endpoint;
  const p256dh = body?.keys?.p256dh;
  const auth = body?.keys?.auth;

  if (!endpoint || !p256dh || !auth) {
    return NextResponse.json({ error: "Invalid push subscription" }, { status: 400 });
  }

  await dbRun(
    `INSERT INTO push_subscriptions (id, userId, endpoint, p256dh, auth, enabled)
     VALUES (?, ?, ?, ?, ?, 1)
     ON CONFLICT(endpoint) DO UPDATE SET
       userId = excluded.userId,
       p256dh = excluded.p256dh,
       auth = excluded.auth,
       enabled = 1,
       updatedAt = CURRENT_TIMESTAMP`,
    [generateId(), decoded.userId, endpoint, p256dh, auth]
  );

  return NextResponse.json({ success: true });
}
