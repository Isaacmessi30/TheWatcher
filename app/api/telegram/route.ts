import { NextRequest, NextResponse } from "next/server";
import {
  configureTelegramWebhook,
  getTelegramWebhookInfo,
  handleTelegramUpdate,
} from "@/lib/telegram-admin-bot";

export const runtime = "nodejs";

function webhookSecret() {
  return process.env.TELEGRAM_WEBHOOK_SECRET?.trim();
}

function isSetupAuthorized(request: NextRequest) {
  const secret = webhookSecret();
  return Boolean(secret && request.headers.get("authorization") === `Bearer ${secret}`);
}

export async function GET(request: NextRequest) {
  const configured = Boolean(
    process.env.TELEGRAM_BOT_TOKEN &&
    process.env.TELEGRAM_ADMIN_CHAT_IDS &&
    webhookSecret()
  );

  if (!isSetupAuthorized(request)) {
    return NextResponse.json({ ok: true, configured });
  }

  try {
    const webhook = await getTelegramWebhookInfo();
    return NextResponse.json({ ok: true, configured, webhook });
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "Could not inspect Telegram webhook" },
      { status: 502 }
    );
  }
}

export async function PUT(request: NextRequest) {
  if (!isSetupAuthorized(request)) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    const configuredAppUrl = process.env.NEXT_PUBLIC_APP_URL?.trim();
    const appUrl = configuredAppUrl || request.nextUrl.origin;
    const result = await configureTelegramWebhook(appUrl);
    return NextResponse.json({ ok: true, ...result });
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "Could not configure Telegram webhook" },
      { status: 502 }
    );
  }
}

export async function POST(request: NextRequest) {
  const expectedSecret = webhookSecret();
  if (!process.env.TELEGRAM_BOT_TOKEN || !expectedSecret) {
    return NextResponse.json({ error: "Telegram webhook is not configured" }, { status: 503 });
  }

  const providedSecret = request.headers.get("x-telegram-bot-api-secret-token")?.trim();
  if (providedSecret !== expectedSecret) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const update = await request.json().catch(() => null);
  if (!update) return NextResponse.json({ error: "Invalid Telegram update" }, { status: 400 });

  try {
    await handleTelegramUpdate(update);
    return NextResponse.json({ ok: true });
  } catch (error) {
    console.error("Telegram update failed:", error);
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "Telegram update failed" },
      { status: 500 }
    );
  }
}
