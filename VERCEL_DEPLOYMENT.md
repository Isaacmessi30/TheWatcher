# Deploy The Watcher on Vercel

## 1. Import and connect Neon

Import this repository in Vercel, then connect a Neon Postgres database from the
project's **Storage** tab. The app accepts `DATABASE_URL`, `POSTGRES_URL`, or
`POSTGRES_PRISMA_URL`; `DATABASE_URL` is preferred.

SQLite remains available for local development and migration. The app refuses
to use SQLite on Vercel because Vercel's filesystem is ephemeral.

## 2. Add environment variables

Add these under **Project Settings → Environment Variables**:

```text
DATABASE_URL=<Neon pooled connection string>
JWT_SECRET=<long random value>
NEXT_PUBLIC_APP_URL=https://your-project.vercel.app
CRON_SECRET=<long random value>
TELEGRAM_BOT_TOKEN=<BotFather token>
TELEGRAM_ADMIN_CHAT_IDS=<your numeric Telegram user or chat ID>
TELEGRAM_WEBHOOK_SECRET=<long random value>
```

Copy any Google, Stripe, email, SMS, and VAPID variables you use from
`.env.example`. Redeploy after changing environment variables. Database tables
are created automatically on the first database-backed request.

To copy existing local SQLite data to Neon:

```bash
DATABASE_URL='<Neon pooled connection string>' npm run migrate:neon
```

## 3. Register the Telegram webhook

Telegram does not discover the Vercel endpoint automatically. Register it once
after deployment and after every domain change:

```bash
curl -X PUT 'https://your-project.vercel.app/api/telegram' \
  -H 'Authorization: Bearer YOUR_TELEGRAM_WEBHOOK_SECRET'
```

Inspect Telegram's current webhook and last delivery error:

```bash
curl 'https://your-project.vercel.app/api/telegram' \
  -H 'Authorization: Bearer YOUR_TELEGRAM_WEBHOOK_SECRET'
```

Then send `/start` to the bot. If the chat is unauthorized, put its numeric ID
in `TELEGRAM_ADMIN_CHAT_IDS` and redeploy.

## 4. Product checks

`GET /api/check-products` supports Vercel Cron authentication through
`CRON_SECRET`. A 30-minute Vercel Cron requires a paid Vercel plan. On Hobby,
use an external scheduler:

```bash
curl 'https://your-project.vercel.app/api/check-products' \
  -H 'Authorization: Bearer YOUR_CRON_SECRET'
```

## Local iPhone access

`npm run dev` binds to `0.0.0.0`. Keep both devices on the same Wi-Fi, then run:

```bash
ipconfig getifaddr en0
npm run dev
```

Open the returned address on the iPhone, for example
`http://192.168.1.25:3000`, not `localhost:3000`. Allow incoming Node.js
connections in macOS Firewall if prompted. Google sign-in from the phone also
requires that LAN origin in Google Cloud's authorized JavaScript origins.
