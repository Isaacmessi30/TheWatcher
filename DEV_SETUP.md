# The Watcher - Developer Setup Guide

This guide explains how to set up all third-party integrations for The Watcher.

## Environment Variables

Create a `.env.local` file in the root directory with the following variables:

```bash
# Authentication
JWT_SECRET=your-super-secret-key-change-in-production
NEXT_PUBLIC_APP_URL=http://localhost:3000

# Google OAuth
NEXT_PUBLIC_GOOGLE_CLIENT_ID=your-google-client-id
GOOGLE_CLIENT_SECRET=your-google-client-secret

# Stripe Payment Processing
STRIPE_PUBLIC_KEY=pk_test_your_stripe_public_key
STRIPE_SECRET_KEY=sk_test_your_stripe_secret_key

# Email Service (Resend, SendGrid, Mailgun, etc.)
EMAIL_PROVIDER=resend # or sendgrid, mailgun
RESEND_API_KEY=your-resend-api-key
SENDGRID_API_KEY=your-sendgrid-api-key
MAILGUN_API_KEY=your-mailgun-api-key
MAILGUN_DOMAIN=your-mailgun-domain

# SMS Service (Twilio)
TWILIO_ACCOUNT_SID=your-twilio-account-sid
TWILIO_AUTH_TOKEN=your-twilio-auth-token
TWILIO_PHONE_NUMBER=your-twilio-phone-number

# Web Scraping (for product checking)
CHEERIO_API_KEY=your-cheerio-api-key # For parsing product pages
```

## 1. Google OAuth Setup

### Steps:

1. Go to [Google Cloud Console](https://console.cloud.google.com)
2. Create a new project
3. Enable the "Google+ API"
4. Create OAuth 2.0 credentials (Web application)
5. Add authorized JavaScript origins: `http://localhost:3000`
6. Add authorized redirect URIs: `http://localhost:3000/api/auth/google/callback`
7. Copy the Client ID and Client Secret to `.env.local`

### Frontend Integration:

The authentication form is located in `components/app-ui.tsx`. To add a Google sign-in button, install the Google OAuth package:

```bash
npm install @react-oauth/google
```

Then add to your auth form:

```typescript
import { GoogleOAuthProvider, GoogleLogin } from '@react-oauth/google';

// In your login form:
<GoogleOAuthProvider clientId={process.env.NEXT_PUBLIC_GOOGLE_CLIENT_ID}>
  <GoogleLogin
    onSuccess={async (credentialResponse) => {
      const response = await fetch("/api/auth/google", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          googleId: credentialResponse.clientId,
          email: credentialResponse.email,
          name: credentialResponse.name,
        }),
      });
      const { token } = await response.json();
      localStorage.setItem("auth-token", token);
      router.push("/dashboard");
    }}
    onError={() => setError("Login Failed")}
  />
</GoogleOAuthProvider>
```

## 2. Stripe Payment Setup

### Steps:

1. Sign up at [Stripe.com](https://stripe.com)
2. Get your API keys from the dashboard
3. Copy `Publishable Key` to `STRIPE_PUBLIC_KEY`
4. Copy `Secret Key` to `STRIPE_SECRET_KEY`
5. Create a Premium subscription product in Stripe dashboard

### Backend Integration:

The checkout endpoint is already created at `app/api/checkout/route.ts`. It:
- Creates a Stripe customer
- Initializes a checkout session
- Redirects to Stripe's checkout page

The payment is processed automatically. To handle subscription events (payment success, cancellation), set up webhooks:

```bash
# Install Stripe CLI
# https://stripe.com/docs/stripe-cli

stripe login
stripe listen --forward-to localhost:3000/api/webhooks/stripe
```

Then create the webhook handler at `app/api/webhooks/stripe/route.ts`.

## 3. Email Service Setup

### Using Resend (Recommended):

1. Sign up at [resend.com](https://resend.com)
2. Get your API key
3. Set `EMAIL_PROVIDER=resend` in `.env.local`
4. Set `RESEND_API_KEY=your-key`

Install the package:

```bash
npm install resend
```

Create email helper at `lib/email.ts`:

```typescript
import { Resend } from 'resend';

const resend = new Resend(process.env.RESEND_API_KEY);

export async function sendPasswordResetEmail(email: string, resetLink: string) {
  return await resend.emails.send({
    from: 'noreply@thewatcher.app',
    to: email,
    subject: 'Reset your password',
    html: `<p>Click <a href="${resetLink}">here</a> to reset your password.</p>`,
  });
}

export async function sendNotificationEmail(email: string, title: string, description: string) {
  return await resend.emails.send({
    from: 'alerts@thewatcher.app',
    to: email,
    subject: title,
    html: `<p>${description}</p>`,
  });
}
```

Update the forgot password API at `app/api/auth/forgot-password/route.ts` to send email:

```typescript
import { sendPasswordResetEmail } from "@/lib/email";

// After creating the reset token:
await sendPasswordResetEmail(user.email, resetLink);
```

### Alternative: SendGrid

1. Sign up at [sendgrid.com](https://sendgrid.com)
2. Create API key
3. Set `EMAIL_PROVIDER=sendgrid`
4. Set `SENDGRID_API_KEY=your-key`

Install package:

```bash
npm install @sendgrid/mail
```

## 4. SMS Service Setup (Twilio)

### Steps:

1. Sign up at [Twilio.com](https://www.twilio.com)
2. Get your Account SID and Auth Token
3. Create a phone number for sending SMS
4. Set the credentials in `.env.local`

Create SMS helper at `lib/sms.ts`:

```typescript
import twilio from 'twilio';

const client = twilio(
  process.env.TWILIO_ACCOUNT_SID,
  process.env.TWILIO_AUTH_TOKEN
);

export async function sendSMS(phoneNumber: string, message: string) {
  return await client.messages.create({
    body: message,
    from: process.env.TWILIO_PHONE_NUMBER,
    to: phoneNumber,
  });
}

export async function sendNotificationSMS(phoneNumber: string, title: string) {
  return sendSMS(phoneNumber, `Alert: ${title}`);
}
```

## 5. Push Notifications Setup

Push notifications are already set up via the Web Service Worker (`public/service-worker.js`).

To send push notifications from your backend:

```typescript
export async function sendPushNotification(userId: string, title: string, message: string) {
  const subscription = await dbGet(
    "SELECT pushSubscription FROM users WHERE id = ?",
    [userId]
  );

  if (subscription) {
    const webpush = require('web-push');
    try {
      await webpush.sendNotification(
        JSON.parse(subscription.pushSubscription),
        JSON.stringify({ title, message })
      );
    } catch (err) {
      console.error("Push notification error:", err);
    }
  }
}
```

## 6. Product Checking API Setup

To check product availability and prices:

### Using Cheerio (Web Scraping):

```bash
npm install cheerio axios
```

Create at `lib/product-checker.ts`:

```typescript
import axios from 'axios';
import cheerio from 'cheerio';

export async function checkProduct(url: string) {
  try {
    const response = await axios.get(url);
    const $ = cheerio.load(response.data);

    return {
      title: $('h1.product-title').text(),
      price: $('[data-testid="product-price"]').text(),
      stock: $('[data-testid="stock-status"]').text(),
      sizes: $('select[name="size"] option').map((_, el) => $(el).text()).get(),
    };
  } catch (err) {
    return null;
  }
}
```

### Alternative: Use Puppeteer for JavaScript-heavy sites:

```bash
npm install puppeteer
```

## 7. Ad System Setup

The ad system is implemented in the database. Users can watch ads to unlock extra features.

View count is tracked in `ad_views` table. The rewards are:
- Extra watchlist slots: `config.adRewardExtraWatchlistSlots`
- Extra notification slots: `config.adRewardExtraNotifications`
- Limit: `config.maxAdRewardsPerDay` per day

To add ads, integrate an ad network like Google AdSense or Adsterra:

```typescript
// In your ad display component
<div id="adContainer">
  <script async src="https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js"></script>
  <ins className="adsbygoogle" data-ad-client="ca-pub-xxxxxxxxxxxxxxxx" data-ad-slot="xxxxxxxxxx"></ins>
  <script>
    (adsbygoogle = window.adsbygoogle || []).push({});
  </script>
</div>

// After ad closes
await fetch("/api/ads/view", {
  method: "POST",
  headers: { Authorization: `Bearer ${token}` },
  body: JSON.stringify({ adId: "ad-unit-id" }),
});
```

## 8. Background Jobs & Product Monitoring

For monitoring products and sending notifications, set up a cron job service.

### Using Vercel Cron Jobs:

Create at `app/api/cron/check-products/route.ts`:

```typescript
import { NextRequest, NextResponse } from "next/server";
import { dbAll, dbRun, initializeDatabase } from "@/lib/db";
import { checkProduct } from "@/lib/product-checker";
import { sendPushNotification } from "@/lib/push";

export async function GET(req: NextRequest) {
  // Verify the request is from Vercel
  if (req.headers.get("authorization") !== `Bearer ${process.env.CRON_SECRET}`) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  await initializeDatabase();

  const watchlistItems = await dbAll(
    "SELECT id, userId, productLink, targetPrice FROM watchlist_items WHERE status = 'active'",
    []
  );

  for (const item of watchlistItems) {
    const productData = await checkProduct(item.productLink);
    if (productData) {
      // Check if price matches target
      if (item.targetPrice && parseFloat(productData.price) < item.targetPrice) {
        await sendPushNotification(
          item.userId,
          "Price drop!",
          `${productData.title} is now ${productData.price}`
        );

        // Add to notification history
        await dbRun(
          `INSERT INTO notification_history (id, userId, type, title, status)
           VALUES (?, ?, ?, ?, ?)`,
          [generateId(), item.userId, "price_drop", `Price dropped to ${productData.price}`, "sent"]
        );
      }
    }
  }

  return NextResponse.json({ success: true });
}
```

Add to `vercel.json`:

```json
{
  "crons": [
    {
      "path": "/api/cron/check-products",
      "schedule": "*/15 * * * *"
    }
  ]
}
```

## 9. Database

The app uses SQLite. The database file is created automatically at `watcher.db`.

To inspect the database:

```bash
# Install sqlite3 CLI
sqlite3 watcher.db

# View tables
.tables

# View schema
.schema

# Query data
SELECT * FROM users;
```

## 10. Installation & Running

```bash
# Install dependencies
npm install

# Run development server
npm run dev

# Build for production
npm run build
npm run start
```

## 11. Security Checklist

- [ ] Change `JWT_SECRET` in production
- [ ] Use HTTPS in production
- [ ] Set secure cookies (`secure: true`)
- [ ] Add rate limiting to auth endpoints
- [ ] Validate all user inputs
- [ ] Use CORS properly
- [ ] Hash and salt passwords (bcryptjs is already integrated)
- [ ] Keep dependencies updated

## 12. Testing

```bash
# Run tests
npm test

# Run linter
npm run lint

# Type check
npm run typecheck
```

## Support

For issues with third-party services:
- Google: https://developers.google.com/identity
- Stripe: https://stripe.com/docs
- Twilio: https://www.twilio.com/docs
- Resend: https://resend.com/docs
- Cheerio: https://cheerio.js.org

Good luck! 🚀
