import webPush from "web-push";
import { dbAll, dbRun } from "./db";
import { generateId } from "./auth";
import { sendEmail as sendProviderEmail } from "./email";
import { sendSms } from "./sms";

export interface AlertMessage {
  userId: string;
  email: string;
  phone?: string | null;
  title: string;
  body: string;
  type: string;
  methods?: string | null;
}

function wantsMethod(methods: string | null | undefined, method: string) {
  return (methods || "push")
    .split(",")
    .map((item) => item.trim().toLowerCase())
    .includes(method);
}

function escapeHtml(value: string) {
  return value.replace(/[&<>"']/g, (char) => {
    if (char === "&") return "&amp;";
    if (char === "<") return "&lt;";
    if (char === ">") return "&gt;";
    if (char === '"') return "&quot;";
    return "&#39;";
  });
}

async function sendEmail(email: string, title: string, body: string) {
  await sendProviderEmail({
    to: email,
    subject: title,
    text: body,
    html: `<p>${escapeHtml(body)}</p>`,
    purpose: "alert",
  });
}

function configureWebPush() {
  const publicKey = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY?.trim();
  const privateKey = process.env.VAPID_PRIVATE_KEY?.trim();
  if (!publicKey || !privateKey) return false;

  webPush.setVapidDetails(
    process.env.VAPID_SUBJECT || "mailto:support@thewatcher.app",
    publicKey,
    privateKey
  );
  return true;
}

async function sendPush(userId: string, title: string, body: string, type: string) {
  if (!configureWebPush()) return "not-configured";

  const subscriptions = await dbAll(
    "SELECT id, endpoint, p256dh, auth FROM push_subscriptions WHERE userId = ? AND enabled = 1",
    [userId]
  );

  let sent = 0;
  for (const subscription of subscriptions) {
    try {
      await webPush.sendNotification(
        {
          endpoint: subscription.endpoint,
          keys: {
            p256dh: subscription.p256dh,
            auth: subscription.auth,
          },
        },
        JSON.stringify({
          title,
          body,
          url: `/notifications/history?type=${encodeURIComponent(type)}`,
        })
      );
      sent += 1;
    } catch (error: any) {
      if (error?.statusCode === 404 || error?.statusCode === 410) {
        await dbRun("UPDATE push_subscriptions SET enabled = 0, updatedAt = CURRENT_TIMESTAMP WHERE id = ?", [subscription.id]);
      } else {
        console.error("Push delivery failed:", error);
      }
    }
  }

  return sent > 0 ? "sent" : "no-subscriptions";
}

export async function deliverAlert(alert: AlertMessage) {
  let status = "sent";

  try {
    if (wantsMethod(alert.methods, "push")) {
      const pushStatus = await sendPush(alert.userId, alert.title, alert.body, alert.type);
      if (pushStatus === "not-configured" || pushStatus === "no-subscriptions") status = pushStatus;
    }

    if (wantsMethod(alert.methods, "email")) {
      await sendEmail(alert.email, alert.title, alert.body);
    }

    if (wantsMethod(alert.methods, "sms")) {
      if (!alert.phone) {
        status = status === "sent" ? "sms-no-phone" : status;
      } else {
        await sendSms(alert.phone, `${alert.title}: ${alert.body}`, "alert");
      }
    }
  } catch (error) {
    status = "failed";
    console.error("Alert delivery failed:", error);
  }

  await dbRun(
    `INSERT INTO notification_history (id, userId, type, title, body, status)
     VALUES (?, ?, ?, ?, ?, ?)`,
    [generateId(), alert.userId, alert.type, alert.title, alert.body, status]
  );

  return status;
}
