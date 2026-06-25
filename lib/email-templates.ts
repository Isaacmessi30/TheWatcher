function escapeHtml(value: string) {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

export function watcherEmailLayout({
  eyebrow,
  title,
  body,
  actionHref,
  actionLabel,
  footer,
}: {
  eyebrow: string;
  title: string;
  body: string;
  actionHref?: string;
  actionLabel?: string;
  footer?: string;
}) {
  const action = actionHref && actionLabel
    ? `<a href="${escapeHtml(actionHref)}" style="display:inline-block;margin:24px 0 8px;padding:15px 22px;border-radius:18px;background:linear-gradient(135deg,#ffd481,#efb24e);color:#0b2848;text-decoration:none;font-weight:800">${escapeHtml(actionLabel)}</a>`
    : "";

  return `
    <div style="margin:0;padding:28px;background:linear-gradient(160deg,#fbf6ec 0%,#eff9fb 42%,#f1e7d3 100%);font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Arial,sans-serif;color:#09203e">
      <div style="max-width:560px;margin:0 auto">
        <div style="display:flex;align-items:center;gap:12px;margin-bottom:18px">
          <div style="width:44px;height:44px;border-radius:16px;background:rgba(255,255,255,.78);display:grid;place-items:center;text-align:center;line-height:44px;font-family:Georgia,serif;font-size:26px;box-shadow:0 16px 40px rgba(25,55,75,.12)">W</div>
          <strong style="font-size:18px;letter-spacing:-.02em">The Watcher</strong>
        </div>
        <div style="border:1px solid rgba(255,255,255,.9);background:rgba(255,255,255,.72);border-radius:30px;padding:28px;box-shadow:0 18px 50px rgba(25,55,75,.12)">
          <p style="margin:0 0 10px;color:#16898c;font-size:12px;font-weight:800;text-transform:uppercase;letter-spacing:.08em">${escapeHtml(eyebrow)}</p>
          <h1 style="font-family:Georgia,'Times New Roman',serif;font-size:36px;line-height:.98;letter-spacing:-.04em;margin:0 0 16px;color:#09203e">${escapeHtml(title)}</h1>
          <div style="font-size:15px;line-height:1.7;color:#52677f">${body}</div>
          ${action}
          <p style="font-size:12px;line-height:1.6;color:#667990;margin:18px 0 0">${footer || "If you did not request this, you can safely ignore this email. Your account remains protected."}</p>
        </div>
        <p style="text-align:center;color:#738395;font-size:11px;margin:18px 0 0">Premium product tracking, quiet alerts, and account security from The Watcher.</p>
      </div>
    </div>
  `;
}

export function verificationCodeEmail({ purposeText, code }: { purposeText: string; code: string }) {
  return watcherEmailLayout({
    eyebrow: "Security code",
    title: "Confirm it is you",
    body: `
      <p style="margin:0">Use this one-time code to ${escapeHtml(purposeText)}. It expires in 15 minutes.</p>
      <div style="margin:24px 0;padding:18px;border-radius:22px;background:rgba(255,255,255,.72);border:1px solid #fff;text-align:center">
        <span style="font-size:34px;font-weight:900;letter-spacing:8px;color:#09203e">${escapeHtml(code)}</span>
      </div>
      <p style="margin:0">For your security, never share this code with anyone. The Watcher team will never ask for it in chat, email, or Telegram.</p>
    `,
  });
}

export function passwordResetEmail({ name, resetLink }: { name?: string | null; resetLink: string }) {
  return watcherEmailLayout({
    eyebrow: "Password reset",
    title: "Create a new password",
    body: `
      <p style="margin:0">Hi ${escapeHtml(name || "there")},</p>
      <p style="margin:12px 0 0">We received a request to reset your The Watcher password. Click the button below to choose a new password in the same polished account flow as the app.</p>
      <p style="margin:12px 0 0">The link expires in 1 hour. If it expires, request a new one from the forgot-password page.</p>
    `,
    actionHref: resetLink,
    actionLabel: "Create new password",
  });
}

export function helpReplyEmail({
  name,
  title,
  originalMessage,
  reply,
}: {
  name: string;
  title: string;
  originalMessage: string;
  reply: string;
}) {
  return watcherEmailLayout({
    eyebrow: "Help center reply",
    title: "We replied to your request",
    body: `
      <p style="margin:0">Hi ${escapeHtml(name)},</p>
      <p style="margin:12px 0 0">Thanks for contacting The Watcher. Here is the reply from support:</p>
      <div style="margin:18px 0;padding:18px;border-radius:20px;background:rgba(255,255,255,.72);border:1px solid #fff;color:#09203e">${escapeHtml(reply).replace(/\n/g, "<br />")}</div>
      <p style="margin:12px 0 0"><strong>Original request:</strong> ${escapeHtml(title)}</p>
      <p style="margin:8px 0 0">${escapeHtml(originalMessage).replace(/\n/g, "<br />")}</p>
      <p style="margin:18px 0 0;color:#667990">If screenshots or product images are needed, reply with a link or open a new Help Center request with an image URL attached.</p>
    `,
    footer: "This ticket has been marked resolved. If the issue continues, open a new request from Help Center.",
  });
}
