# The Watcher

A mobile-first Next.js PWA for product price, size and stock alerts plus personal reminders.

## Run locally

```bash
npm install
npm run dev
```

Open `http://localhost:3000`. The production checks are:

```bash
npm run typecheck
npm run build
```

For an extracted release zip, run `node start.js`. The launcher installs missing
dependencies, builds the production app, and serves it at `http://127.0.0.1:3000`.
Use `node start.js --dev` for development mode.

## Configuration

- `config.json` controls plan limits, pricing, check intervals, rewards and theme values.
- `couponCodes.json` contains editable development coupon data.
- `lib/schema.sql` is the PostgreSQL/Supabase starter schema.
- `lib/product-checker.ts` contains provider-neutral product comparison logic.
- `app/api/check-products/route.ts` is the authenticated cron entry point.
- `public/service-worker.js` implements the offline cache and Web Push event handling.

The frontend uses realistic local state. Production wiring still requires an auth provider, database client, payment provider, VAPID-backed Web Push sender, and store-specific product parsers.
