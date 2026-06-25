import { dbGet, dbRun } from "./db";
import { generateId } from "./auth";

type EmailStatus = "sent" | "failed" | "dev";

export class EmailQuotaError extends Error {
  constructor(message = "Email limit reached. Try again later.") {
    super(message);
    this.name = "EmailQuotaError";
  }
}

export interface SendEmailOptions {
  to: string;
  subject: string;
  html: string;
  text?: string;
  purpose?: string;
}

function getEmailLimit(name: string, fallback: number) {
  const value = Number(process.env[name]);
  return Number.isFinite(value) && value > 0 ? value : fallback;
}

async function logEmail(recipient: string, purpose: string, status: EmailStatus) {
  await dbRun(
    `INSERT INTO email_delivery_log (id, recipient, purpose, status)
     VALUES (?, ?, ?, ?)`,
    [generateId(), recipient.toLowerCase(), purpose, status]
  );
}

async function assertEmailQuota() {
  const dailyLimit = getEmailLimit("EMAIL_DAILY_LIMIT", 95);
  const monthlyLimit = getEmailLimit("EMAIL_MONTHLY_LIMIT", 2900);
  const dayAgo = new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString();
  const monthAgo = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000).toISOString();

  const daily = await dbGet(
    "SELECT COUNT(*) as count FROM email_delivery_log WHERE status = 'sent' AND createdAt > ?",
    [dayAgo]
  );
  if ((daily?.count || 0) >= dailyLimit) {
    throw new EmailQuotaError("Daily email limit reached. Try again tomorrow.");
  }

  const monthly = await dbGet(
    "SELECT COUNT(*) as count FROM email_delivery_log WHERE status = 'sent' AND createdAt > ?",
    [monthAgo]
  );
  if ((monthly?.count || 0) >= monthlyLimit) {
    throw new EmailQuotaError("Monthly email limit reached. Try again later.");
  }
}

export async function sendEmail({ to, subject, html, text, purpose = "general" }: SendEmailOptions) {
  const recipient = to.trim().toLowerCase();
  const provider = process.env.EMAIL_PROVIDER?.trim().toLowerCase() || (process.env.RESEND_API_KEY ? "resend" : "");

  await assertEmailQuota();

  if (!provider) {
    console.log(`[DEV EMAIL] ${subject} -> ${recipient}\n${text || html}`);
    await logEmail(recipient, purpose, "dev");
    return;
  }

  try {
    if (provider === "resend") {
      if (!process.env.RESEND_API_KEY) throw new Error("RESEND_API_KEY is missing");

      const response = await fetch("https://api.resend.com/emails", {
        method: "POST",
        headers: {
          Authorization: `Bearer ${process.env.RESEND_API_KEY}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          from: process.env.EMAIL_FROM || "The Watcher <onboarding@resend.dev>",
          to: recipient,
          subject,
          html,
          text,
        }),
      });

      if (!response.ok) {
        const errorText = await response.text().catch(() => "");
        throw new Error(`Resend failed with ${response.status}${errorText ? `: ${errorText}` : ""}`);
      }

      await logEmail(recipient, purpose, "sent");
      return;
    }

    if (provider === "sendgrid") {
      if (!process.env.SENDGRID_API_KEY) throw new Error("SENDGRID_API_KEY is missing");

      const from = process.env.EMAIL_FROM || "alerts@thewatcher.app";
      const response = await fetch("https://api.sendgrid.com/v3/mail/send", {
        method: "POST",
        headers: {
          Authorization: `Bearer ${process.env.SENDGRID_API_KEY}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          personalizations: [{ to: [{ email: recipient }] }],
          from: { email: from.includes("<") ? "alerts@thewatcher.app" : from, name: "The Watcher" },
          subject,
          content: [
            { type: "text/plain", value: text || html.replace(/<[^>]+>/g, " ") },
            { type: "text/html", value: html },
          ],
        }),
      });

      if (!response.ok) throw new Error(`SendGrid failed with ${response.status}`);
      await logEmail(recipient, purpose, "sent");
      return;
    }

    throw new Error(`Unsupported email provider: ${provider}`);
  } catch (error) {
    await logEmail(recipient, purpose, "failed").catch(() => undefined);
    throw error;
  }
}
