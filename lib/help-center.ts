import { dbAll, dbGet, dbRun } from "./db";
import { generateId } from "./auth";
import { sendEmail } from "./email";
import { helpReplyEmail } from "./email-templates";
import { developerEmail } from "./developer-access";
import { deliverAlert } from "./notification-delivery";

export type TicketStatus = "open" | "pending" | "resolved";

export async function createHelpTicket({
  userId,
  accountEmail,
  accountName,
  title,
  description,
  imageUrl,
}: {
  userId: string;
  accountEmail: string;
  accountName?: string | null;
  title: string;
  description: string;
  imageUrl?: string | null;
}) {
  const id = generateId();
  await dbRun(
    `INSERT INTO help_tickets (id, userId, accountEmail, accountName, title, description, imageUrl, status, priority)
     VALUES (?, ?, ?, ?, ?, ?, ?, 'open', 'normal')`,
    [id, userId, accountEmail, accountName || null, title, description, imageUrl || null]
  );
  const ticket = await getHelpTicket(id);
  const devEmail = developerEmail();
  if (devEmail) {
    try {
      const developer = await dbGet("SELECT id, email, phone FROM users WHERE lower(email) = ?", [devEmail]);
      if (developer) {
        await deliverAlert({
          userId: developer.id,
          email: developer.email,
          phone: developer.phone,
          title: "New help request",
          body: `${accountEmail}: ${title}`,
          type: "help-ticket",
          methods: "push",
        });
      }
    } catch (error) {
      console.error("Could not notify developer about help ticket:", error);
    }
  }
  return ticket;
}

export async function getHelpTicket(id: string) {
  return dbGet(
    `SELECT h.*, u.plan, u.role, u.phone, u.twoFactorEnabled, u.twoFactorMethod, u.bannedAt, u.banReason
     FROM help_tickets h
     JOIN users u ON u.id = h.userId
     WHERE h.id = ?`,
    [id]
  );
}

export async function listUserHelpTickets(userId: string) {
  return dbAll(
    `SELECT id, title, description, imageUrl, status, replyBody, repliedAt, resolvedAt, createdAt, updatedAt
     FROM help_tickets
     WHERE userId = ?
     ORDER BY createdAt DESC
     LIMIT 25`,
    [userId]
  );
}

export async function listHelpTickets({
  page,
  status,
  query,
}: {
  page: number;
  status?: string;
  query?: string;
}) {
  const limit = 10;
  const offset = (Math.max(1, page) - 1) * limit;
  const filters = [];
  const params: unknown[] = [];

  if (status && status !== "all") {
    filters.push("status = ?");
    params.push(status);
  }

  if (query?.trim()) {
    filters.push("(lower(title) LIKE ? OR lower(description) LIKE ? OR lower(accountEmail) LIKE ?)");
    const like = `%${query.trim().toLowerCase()}%`;
    params.push(like, like, like);
  }

  const where = filters.length ? `WHERE ${filters.join(" AND ")}` : "";
  const count = await dbGet(`SELECT COUNT(*) as count FROM help_tickets ${where}`, params);
  const tickets = await dbAll(
    `SELECT id, userId, accountEmail, accountName, title, description, imageUrl, status, priority,
            replyBody, repliedAt, resolvedAt, createdAt, updatedAt, lastActivityAt
     FROM help_tickets
     ${where}
     ORDER BY lastActivityAt DESC, createdAt DESC
     LIMIT ? OFFSET ?`,
    [...params, limit, offset]
  );

  return {
    tickets,
    total: count?.count || 0,
    page: Math.max(1, page),
    pageSize: limit,
    totalPages: Math.max(1, Math.ceil((count?.count || 0) / limit)),
  };
}

export async function updateHelpTicketStatus(id: string, status: TicketStatus) {
  await dbRun(
    `UPDATE help_tickets
     SET status = ?,
         resolvedAt = CASE WHEN ? = 'resolved' THEN CURRENT_TIMESTAMP ELSE resolvedAt END,
         updatedAt = CURRENT_TIMESTAMP,
         lastActivityAt = CURRENT_TIMESTAMP
     WHERE id = ?`,
    [status, status, id]
  );
  return getHelpTicket(id);
}

export async function deleteHelpTicket(id: string) {
  await dbRun("DELETE FROM help_tickets WHERE id = ?", [id]);
}

export async function replyToHelpTicket(id: string, replyBody: string, repliedBy: string) {
  const ticket = await getHelpTicket(id);
  if (!ticket) throw new Error("Ticket not found");
  if (replyBody.trim().length < 10) throw new Error("Reply must be at least 10 characters");

  const html = helpReplyEmail({
    name: ticket.accountName || ticket.accountEmail,
    title: ticket.title,
    originalMessage: ticket.description,
    reply: replyBody.trim(),
  });

  await sendEmail({
    to: ticket.accountEmail,
    subject: `The Watcher support: ${ticket.title}`,
    purpose: "help_center_reply",
    text: `Hi ${ticket.accountName || ticket.accountEmail},\n\n${replyBody.trim()}\n\nOriginal message: ${ticket.description}`,
    html,
  });

  await dbRun(
    `UPDATE help_tickets
     SET replyBody = ?, repliedBy = ?, repliedAt = CURRENT_TIMESTAMP, status = 'pending',
         resolvedAt = NULL, updatedAt = CURRENT_TIMESTAMP, lastActivityAt = CURRENT_TIMESTAMP
     WHERE id = ?`,
    [replyBody.trim(), repliedBy, id]
  );

  return getHelpTicket(id);
}
