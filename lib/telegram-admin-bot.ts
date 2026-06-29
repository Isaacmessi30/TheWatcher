import {
  banUser,
  createPasswordResetLink,
  findUser,
  formatDate,
  getSystemStats,
  grantPremium,
  listUsers,
  parseDuration,
  requireUser,
  revokePremium,
  setTwoFactor,
  setUserRole,
  setUserPassword,
  unbanUser,
} from "./admin-actions";
import { createVerificationCode } from "./verification-codes";

type TelegramMessage = {
  message_id?: number;
  text?: string;
  chat?: { id?: number | string };
  from?: { id?: number | string; username?: string };
};

type TelegramUpdate = {
  message?: TelegramMessage;
};

type TelegramApiResponse<T> = {
  ok: boolean;
  result?: T;
  description?: string;
};

const helpText = `
The Watcher admin bot

Core:
/help - show commands
/status - database/env health
/stats - counts for users, premium, bans, watchlist, notifications
/user <email|id> - show account
/users [limit] - list recent users, max 25

Premium:
/give_premium <email|id> [30d|12h|4w|2026-07-01|permanent]
/revoke_premium <email|id> [30d|12h|4w|2026-07-01]

Security:
/ban <email|id> [reason]
/unban <email|id>
/set_password <email|id> <new-password>
/set_role <email|id> <user|admin|dev>
/reset_link <email|id> - email a reset link to the user

2FA:
/2fa_status <email|id>
/enable_2fa <email|id> [email|sms] [phone]
/disable_2fa <email|id>
/send_2fa_code <email|id>

Operations:
/check_products - trigger the product checker if NEXT_PUBLIC_APP_URL and CRON_SECRET are set
`.trim();

function adminChatIds() {
  return (process.env.TELEGRAM_ADMIN_CHAT_IDS || "")
    .split(",")
    .map((item) => item.trim())
    .filter(Boolean);
}

function isAdmin(message: TelegramMessage) {
  const allowed = adminChatIds();
  if (allowed.length === 0) return false;
  const chatId = message.chat?.id ? String(message.chat.id) : "";
  const fromId = message.from?.id ? String(message.from.id) : "";
  return allowed.includes(chatId) || allowed.includes(fromId);
}

function tokenize(text: string) {
  return text.match(/"[^"]+"|'[^']+'|\S+/g)?.map((part) => part.replace(/^["']|["']$/g, "")) || [];
}

function commandName(value: string) {
  return value.split("@")[0].toLowerCase();
}

function requireArg(args: string[], index: number, label: string) {
  const value = args[index];
  if (!value) throw new Error(`Missing ${label}`);
  return value;
}

function userSummary(user: any) {
  return [
    `${user.email} (${user.id})`,
    `name: ${user.name || "-"}`,
    `plan: ${user.plan || "free"}`,
    `premium until: ${formatDate(user.premiumRevokesAt)}`,
    `banned: ${user.bannedAt ? `yes, ${user.banReason || "no reason"}` : "no"}`,
    `2FA: ${user.twoFactorEnabled ? user.twoFactorMethod || "email" : "off"}`,
    `phone: ${user.phone || "-"}`,
  ].join("\n");
}

function telegramToken() {
  const token = process.env.TELEGRAM_BOT_TOKEN?.trim();
  if (!token) throw new Error("TELEGRAM_BOT_TOKEN is not configured");
  return token;
}

async function callTelegram<T>(method: string, body?: Record<string, unknown>) {
  const response = await fetch(`https://api.telegram.org/bot${telegramToken()}/${method}`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body || {}),
    cache: "no-store",
  });
  const data = (await response.json().catch(() => null)) as TelegramApiResponse<T> | null;
  if (!response.ok || !data?.ok) {
    throw new Error(data?.description || `Telegram ${method} failed with ${response.status}`);
  }
  return data.result as T;
}

async function sendTelegramMessage(chatId: string | number, text: string) {
  await callTelegram("sendMessage", {
    chat_id: chatId,
    text: text.slice(0, 3900),
    disable_web_page_preview: true,
  });
}

export async function configureTelegramWebhook(appUrl: string) {
  const secret = process.env.TELEGRAM_WEBHOOK_SECRET?.trim();
  if (!secret) throw new Error("TELEGRAM_WEBHOOK_SECRET is not configured");

  const webhookUrl = `${appUrl.replace(/\/$/, "")}/api/telegram`;
  await callTelegram<boolean>("setWebhook", {
    url: webhookUrl,
    secret_token: secret,
    allowed_updates: ["message"],
    drop_pending_updates: false,
  });

  return { webhookUrl };
}

export async function getTelegramWebhookInfo() {
  return callTelegram<{
    url: string;
    pending_update_count: number;
    last_error_date?: number;
    last_error_message?: string;
  }>("getWebhookInfo");
}

async function triggerProductChecker() {
  const appUrl = process.env.NEXT_PUBLIC_APP_URL?.replace(/\/$/, "");
  const cronSecret = process.env.CRON_SECRET;
  if (!appUrl || !cronSecret) {
    throw new Error("NEXT_PUBLIC_APP_URL and CRON_SECRET are required for /check_products");
  }

  const response = await fetch(`${appUrl}/api/check-products`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${cronSecret}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({ scheduled: true }),
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(data?.error || `Checker failed with ${response.status}`);
  return data;
}

async function buildStatus() {
  const stats = await getSystemStats();
  const checks = {
    database: "ok",
    telegramToken: process.env.TELEGRAM_BOT_TOKEN ? "set" : "missing",
    telegramAdmins: adminChatIds().length ? `${adminChatIds().length} configured` : "missing",
    webhookSecret: process.env.TELEGRAM_WEBHOOK_SECRET ? "set" : "not set",
    appUrl: process.env.NEXT_PUBLIC_APP_URL || "missing",
    stripe: process.env.STRIPE_SECRET_KEY ? "set" : "missing",
    email: process.env.EMAIL_PROVIDER || (process.env.RESEND_API_KEY ? "resend" : "dev"),
    sms: process.env.TWILIO_ACCOUNT_SID ? "twilio" : "dev",
    push: process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY && process.env.VAPID_PRIVATE_KEY ? "set" : "missing",
    cron: process.env.CRON_SECRET ? "set" : "missing",
  };

  return [
    "Status",
    ...Object.entries(checks).map(([key, value]) => `${key}: ${value}`),
    "",
    `users: ${stats.users}`,
    `premium: ${stats.premium}`,
    `banned: ${stats.banned}`,
    `active watchlist: ${stats.watchlist}`,
    `active notifications: ${stats.notifications}`,
    `push subscriptions: ${stats.pushSubscriptions}`,
  ].join("\n");
}

export async function handleTelegramUpdate(update: TelegramUpdate) {
  const message = update.message;
  const chatId = message?.chat?.id;
  const text = message?.text?.trim();

  if (!message || !chatId || !text) return;

  if (!isAdmin(message)) {
    await sendTelegramMessage(chatId, "Unauthorized admin chat. Add this chat ID to TELEGRAM_ADMIN_CHAT_IDS.");
    return;
  }

  const parts = tokenize(text);
  const command = commandName(parts[0] || "");
  const args = parts.slice(1);

  try {
    if (command === "/help" || command === "/start") {
      await sendTelegramMessage(chatId, helpText);
      return;
    }

    if (command === "/status") {
      await sendTelegramMessage(chatId, await buildStatus());
      return;
    }

    if (command === "/stats") {
      const stats = await getSystemStats();
      await sendTelegramMessage(chatId, Object.entries(stats).map(([key, value]) => `${key}: ${value}`).join("\n"));
      return;
    }

    if (command === "/user") {
      const user = await requireUser(requireArg(args, 0, "email or user id"));
      await sendTelegramMessage(chatId, userSummary(user));
      return;
    }

    if (command === "/users") {
      const users = await listUsers(Number(args[0] || 10));
      await sendTelegramMessage(
        chatId,
        users.map((user: any) => `${user.email} | ${user.plan || "free"} | banned=${user.bannedAt ? "yes" : "no"}`).join("\n") || "No users"
      );
      return;
    }

    if (command === "/give_premium") {
      const identifier = requireArg(args, 0, "email or user id");
      const until = parseDuration(args[1]);
      const user = await grantPremium(identifier, until, `telegram:${message.from?.username || message.from?.id || "admin"}`);
      await sendTelegramMessage(chatId, `Premium enabled for ${user.email}\nuntil: ${formatDate(until)}`);
      return;
    }

    if (command === "/revoke_premium") {
      const identifier = requireArg(args, 0, "email or user id");
      const scheduledFor = parseDuration(args[1]);
      const user = await revokePremium(identifier, scheduledFor);
      await sendTelegramMessage(
        chatId,
        scheduledFor
          ? `Premium revoke scheduled for ${user.email}\nat: ${formatDate(scheduledFor)}`
          : `Premium revoked for ${user.email}`
      );
      return;
    }

    if (command === "/ban") {
      const identifier = requireArg(args, 0, "email or user id");
      const user = await banUser(identifier, args.slice(1).join(" ") || "Banned by Telegram admin");
      await sendTelegramMessage(chatId, `Banned ${user.email}`);
      return;
    }

    if (command === "/unban") {
      const user = await unbanUser(requireArg(args, 0, "email or user id"));
      await sendTelegramMessage(chatId, `Unbanned ${user.email}`);
      return;
    }

    if (command === "/set_password") {
      const user = await setUserPassword(requireArg(args, 0, "email or user id"), requireArg(args, 1, "new password"));
      await sendTelegramMessage(chatId, `Password updated for ${user.email}`);
      return;
    }

    if (command === "/set_role") {
      const user = await setUserRole(requireArg(args, 0, "email or user id"), requireArg(args, 1, "role"));
      await sendTelegramMessage(chatId, `Role updated for ${user.email}\nrole: ${user.role}`);
      return;
    }

    if (command === "/reset_link") {
      const result = await createPasswordResetLink(requireArg(args, 0, "email or user id"));
      await sendTelegramMessage(chatId, `Reset link emailed to ${result.user.email}\nexpires: ${result.expiresAt}`);
      return;
    }

    if (command === "/2fa_status") {
      const user = await requireUser(requireArg(args, 0, "email or user id"));
      await sendTelegramMessage(chatId, `${user.email}\n2FA: ${user.twoFactorEnabled ? user.twoFactorMethod || "email" : "off"}\nphone: ${user.phone || "-"}`);
      return;
    }

    if (command === "/enable_2fa") {
      const user = await setTwoFactor(requireArg(args, 0, "email or user id"), true, args[1] || "email", args[2]);
      await sendTelegramMessage(chatId, `2FA enabled for ${user.email}\nmethod: ${user.twoFactorMethod}`);
      return;
    }

    if (command === "/disable_2fa") {
      const user = await setTwoFactor(requireArg(args, 0, "email or user id"), false);
      await sendTelegramMessage(chatId, `2FA disabled for ${user.email}`);
      return;
    }

    if (command === "/send_2fa_code") {
      const user = await requireUser(requireArg(args, 0, "email or user id"));
      const method = user.twoFactorMethod === "sms" ? "sms" : "email";
      const recipient = method === "sms" ? user.phone : user.email;
      if (!recipient) throw new Error("2FA recipient is missing");
      await createVerificationCode({
        userId: user.id,
        email: user.email,
        recipient,
        purpose: "login_2fa",
        delivery: method,
      });
      await sendTelegramMessage(chatId, `2FA login code sent to ${user.email} via ${method}`);
      return;
    }

    if (command === "/check_products") {
      const result = await triggerProductChecker();
      await sendTelegramMessage(chatId, `Product checker complete\nchecked: ${result.checked}\nfailed: ${result.failed}\nalerts: ${result.alertsQueued}`);
      return;
    }

    const maybeUser = args[0] ? await findUser(args[0]).catch(() => null) : null;
    await sendTelegramMessage(chatId, `Unknown command: ${command}${maybeUser ? `\n\nUser matched: ${maybeUser.email}` : ""}\n\n${helpText}`);
  } catch (error) {
    await sendTelegramMessage(chatId, error instanceof Error ? error.message : "Command failed");
  }
}
