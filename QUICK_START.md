# Quick Start Guide - 5 Minutes

## Step 1: Setup Environment (1 min)

```bash
cp .env.example .env.local
```

Edit `.env.local` and set:
```bash
JWT_SECRET=dev-secret-key-change-in-production
NEXT_PUBLIC_APP_URL=http://localhost:3000
DATABASE_URL=your-neon-pooled-postgres-url
```

## Step 2: Install & Run (2 min)

```bash
npm install
npm run dev
```

Open [http://localhost:3000](http://localhost:3000)

## Step 3: Test It (1 min)

✅ Signup Page: [http://localhost:3000/signup](http://localhost:3000/signup)

1. Create account with your email
2. You'll be logged in automatically
3. Redirected to dashboard

✅ Login Page: [http://localhost:3000/login](http://localhost:3000/login)
1. Login with created account
2. Shows your dashboard

✅ Features:
- Add products to watchlist
- Create notifications
- Check account settings
- View notification history

---

## Optional: Add Payment Processing

If you want to test Stripe checkout:

1. Get test API keys from [stripe.com/dashboard](https://stripe.com/dashboard)
2. Add to `.env.local`:
   ```
   STRIPE_PUBLIC_KEY=pk_test_xxxxx
   STRIPE_SECRET_KEY=sk_test_xxxxx
   ```
3. Refresh browser
4. Premium page will now have working checkout button

---

## Useful Files

| File | Purpose |
|------|---------|
| `IMPLEMENTATION_SUMMARY.md` | Complete status & architecture |
| `DEV_SETUP.md` | Integration guides (Google, email, SMS) |

| `README.md` | Full documentation |

---

## Database

Neon Postgres auto-creates tables at startup when `DATABASE_URL` is set. To copy the current local SQLite data into Neon:

```bash
npm run migrate:neon
```

This migrates users, subscriptions, watchlist items, notifications, push subscriptions, and auth records from `watcher.db`.

Local SQLite still works as a fallback when `DATABASE_URL` is not set. To inspect it:

```bash
sqlite3 watcher.db
.tables  # See tables
SELECT COUNT(*) FROM users;  # Count users
```

To reset (dev only):
```bash
rm watcher.db
npm run dev  # Will recreate
```

---

## Telegram Admin Bot

Add these to `.env.local` and Vercel:

```bash
TELEGRAM_BOT_TOKEN=your-botfather-token
TELEGRAM_ADMIN_CHAT_IDS=your-telegram-user-id
TELEGRAM_WEBHOOK_SECRET=long-random-secret
```

Set the webhook after deployment:

```bash
curl "https://api.telegram.org/bot$TELEGRAM_BOT_TOKEN/setWebhook" \
  -d "url=$NEXT_PUBLIC_APP_URL/api/telegram" \
  -d "secret_token=$TELEGRAM_WEBHOOK_SECRET"
```

Use `/help` in Telegram to see all admin commands.

## Dev Dashboard Access

Add your normal account email to `.env.local` and Vercel to get dev access without using the Telegram bot:

```bash
DEV_ACCOUNT_EMAILS=you@example.com
```

Multiple accounts are supported with commas:

```bash
DEV_ACCOUNT_EMAILS=you@example.com,partner@example.com
```

---

## Troubleshooting

**Login not working?**
- Clear localStorage: `localStorage.clear()`
- Check browser console for errors


**App crashes on startup?**
- Check `.env.local` exists
- Check Node version: `node --version` (18+)
- Delete node_modules: `rm -rf node_modules && npm install`

**Stripe not working?**
- Add STRIPE_SECRET_KEY to `.env.local`
- Use test keys (starts with `sk_test_`)
- Refresh page after adding keys

---

Done! You now have a fully functional product tracking app. 🎉

Next: Deploy to Vercel or read `DEV_SETUP.md` to add Google OAuth, email alerts, etc.
