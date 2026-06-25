import { dbGet, dbRun } from "./db";
import { generateId } from "./auth";

type SmsStatus = "sent" | "failed" | "dev";

export class SmsProviderError extends Error {
  constructor(message = "Could not send SMS") {
    super(message);
    this.name = "SmsProviderError";
  }
}

function normalizePhone(phone: string) {
  return phone.trim().replace(/[\s().-]/g, "");
}

async function logSms(recipient: string, purpose: string, status: SmsStatus) {
  await dbRun(
    `INSERT INTO sms_delivery_log (id, recipient, purpose, status)
     VALUES (?, ?, ?, ?)`,
    [generateId(), recipient, purpose, status]
  );
}

async function assertSmsQuota(recipient: string) {
  const dailyLimit = Number(process.env.SMS_DAILY_LIMIT || 30);
  const dayAgo = new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString();
  const daily = await dbGet(
    "SELECT COUNT(*) as count FROM sms_delivery_log WHERE recipient = ? AND status = 'sent' AND createdAt > ?",
    [recipient, dayAgo]
  );

  if ((daily?.count || 0) >= dailyLimit) {
    throw new SmsProviderError("Daily SMS limit reached for this phone number.");
  }
}

export async function sendSms(to: string, body: string, purpose = "general") {
  const recipient = normalizePhone(to);
  if (!recipient.startsWith("+") || recipient.length < 8) {
    throw new SmsProviderError("Enter a phone number with country code");
  }

  await assertSmsQuota(recipient);

  const accountSid = process.env.TWILIO_ACCOUNT_SID;
  const authToken = process.env.TWILIO_AUTH_TOKEN;
  const from = process.env.TWILIO_PHONE_NUMBER;
  const messagingServiceSid = process.env.TWILIO_MESSAGING_SERVICE_SID;

  if (!accountSid || !authToken || (!from && !messagingServiceSid)) {
    console.log(`[DEV SMS] ${recipient}: ${body}`);
    await logSms(recipient, purpose, "dev");
    return;
  }

  const params = new URLSearchParams({
    To: recipient,
    Body: body,
  });
  if (messagingServiceSid) {
    params.set("MessagingServiceSid", messagingServiceSid);
  } else if (from) {
    params.set("From", from);
  }

  try {
    const response = await fetch(`https://api.twilio.com/2010-04-01/Accounts/${accountSid}/Messages.json`, {
      method: "POST",
      headers: {
        Authorization: `Basic ${Buffer.from(`${accountSid}:${authToken}`).toString("base64")}`,
        "Content-Type": "application/x-www-form-urlencoded",
      },
      body: params,
    });

    if (!response.ok) {
      const errorText = await response.text().catch(() => "");
      throw new SmsProviderError(`Twilio failed with ${response.status}${errorText ? `: ${errorText}` : ""}`);
    }

    await logSms(recipient, purpose, "sent");
  } catch (error) {
    await logSms(recipient, purpose, "failed").catch(() => undefined);
    throw error;
  }
}

export function cleanPhone(phone: unknown) {
  return typeof phone === "string" ? normalizePhone(phone) : "";
}
