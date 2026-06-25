# The Watcher - Premium Mobile-First Product Tracking App

A beautiful, fast, and powerful web app for tracking product prices, stock levels, sizes, and personal reminders across your favorite stores.

## ✨ Features

### Core Features
- **Product Watchlist**: Track unlimited products (with premium)
- **Price Monitoring**: Get alerts when prices drop
- **Stock Alerts**: Know instantly when items come back in stock
- **Size Tracking**: Monitor specific sizes
- **Snipe Settings**: Set custom alerts with price targets and size preferences
- **Personal Reminders**: Schedule notifications for anything

### Premium Features
- **Unlimited Watchlist**: Up to 100 products (vs 10 free)
- **Faster Checks**: 15-minute intervals (vs 60 free)
- **Multiple Channels**: Email, SMS, and push notifications
- **No Ads**: Enjoy an ad-free experience
- **Advanced Settings**: 2FA, data export, and more

### Tech Stack
- **Frontend**: React 19, Next.js 15, TypeScript, Lucide Icons
- **Backend**: Node.js, Next.js API Routes
- **Database**: SQLite
- **Auth**: JWT + bcrypt
- **Payments**: Stripe
- **Notifications**: Push, Email (Resend), SMS (Twilio)
- **Styling**: CSS Grid/Flexbox, Mobile-first design

## 🚀 Quick Start

### Prerequisites
- Node.js 18+
- npm or yarn

### Installation

```bash
# Clone the repository
git clone <your-repo-url>
cd The-Watcher

# Install dependencies
npm install

# Create .env.local with your credentials
cp .env.example .env.local

# Start the development server
npm run dev
```

Open [http://localhost:3000](http://localhost:3000) in your browser.

## 📋 Environment Setup

See [DEV_SETUP.md](./DEV_SETUP.md) for detailed instructions on setting up:
- Google OAuth
- Stripe Payment Processing
- Email Services (Resend, SendGrid)
- SMS Services (Twilio)
- Product Checking
- Push Notifications

## 🏗️ Project Structure

```
The-Watcher/
├── app/
│   ├── api/                    # Backend API routes
│   │   ├── auth/              # Authentication endpoints
│   │   ├── watchlist/         # Watchlist management
│   │   ├── notifications/     # Notification management
│   │   ├── snipe/             # Snipe settings
│   │   ├── user/              # User profile
│   │   ├── checkout/          # Stripe checkout
│   │   ├── ads/               # Ad tracking
│   │   └── check-products/    # Product checking
│   ├── layout.tsx             # Root layout with AuthProvider
│   ├── page.tsx               # Home/Dashboard page
│   ├── login/                 # Login page
│   ├── signup/                # Signup page
│   ├── forgot-password/       # Password reset
│   ├── dashboard/             # Main dashboard
│   ├── watchlist/             # Watchlist page
│   ├── snipe/                 # Snipe page
│   ├── notifications/         # Notification pages
│   ├── premium/               # Premium page
│   ├── account/               # Account page
│   └── globals.css            # Global styles
├── components/
│   └── app-ui.tsx             # All UI components
├── lib/
│   ├── db.ts                  # Database utilities
│   ├── auth.ts                # Authentication helpers
│   ├── auth-context.tsx       # React auth context
│   ├── types.ts               # TypeScript types
│   └── product-checker.ts     # Product scraping
├── public/
│   ├── service-worker.js      # PWA service worker
│   ├── manifest.json          # PWA manifest
│   └── icons/                 # App icons
├── config.json                # App configuration
├── package.json               # Dependencies
├── tsconfig.json              # TypeScript config
├── next.config.ts             # Next.js config
└── DEV_SETUP.md              # Developer setup guide
```

## 🔐 Authentication

The app supports two authentication methods:

### Email/Password
```typescript
// Login
POST /api/auth/login
{ email, password }

// Signup
POST /api/auth/signup
{ email, password, name }

// Forgot Password
POST /api/auth/forgot-password
{ email }

// Reset Password
POST /api/auth/reset-password
{ token, password }
```

### Google OAuth
```typescript
POST /api/auth/google
{ googleId, email, name }
```

## 💳 Payment

The app uses Stripe for recurring subscriptions.

```typescript
// Create checkout session
POST /api/checkout
Authorization: Bearer {token}

// Returns: { sessionId, url }
// Redirects to Stripe checkout
```

## 📢 Notifications

Three types of notifications are supported:

### Push Notifications
Real-time browser notifications (enabled by default)

### Email Notifications
Send alerts via Resend or SendGrid

### SMS Notifications
Send alerts via Twilio

All can be toggled in notification settings.

## 📊 Watchlist Management

```typescript
// Get watchlist
GET /api/watchlist
Authorization: Bearer {token}

// Add product
POST /api/watchlist
{ productLink, productTitle, productStore, productPrice, targetPrice, targetSize }

// Update product
PUT /api/watchlist/[id]
{ productTitle, productStore, productPrice, targetPrice, targetSize, status }

// Delete product
DELETE /api/watchlist/[id]
```

## 🎯 Snipe Settings

```typescript
// Create snipe
POST /api/snipe
{
  productLink,
  targetSize,
  targetPrice,
  notifyOnPriceDrop,
  notifyOnStock,
  priceDirection,    // "below" or "above"
  notificationMethods
}
```

## 📝 Notifications Management

```typescript
// Get notifications
GET /api/notifications
Authorization: Bearer {token}

// Create notification
POST /api/notifications
{ title, description, notifyDate, notifyTime, repeatPattern, method }

// Update notification
PUT /api/notifications/[id]
{ title, description, notifyDate, notifyTime, repeatPattern, method, active }

// Delete notification
DELETE /api/notifications/[id]

// Get notification history
GET /api/notifications/history
```

## 👤 User Management

```typescript
// Get user profile
GET /api/user
Authorization: Bearer {token}

// Update profile
PUT /api/user
{ name, email }

// Delete account
DELETE /api/user
Authorization: Bearer {token}
```

## 🎬 Ad System

Users can watch ads to unlock extra features:

```typescript
POST /api/ads/view
{ adId }

// Returns: { success: true, reward: { notificationSlots, watchlistSlots } }
```

Max ads per day: configured in `config.json`

## 🗄️ Database Schema

### Tables
- `users` - User accounts
- `watchlist_items` - Products being tracked
- `snipe_settings` - Custom snipe rules
- `notifications` - User-created notifications
- `notification_history` - Sent notifications log
- `ad_views` - Ad view tracking
- `subscription` - Stripe subscription data
- `password_reset_tokens` - Password reset tokens
- `sessions` - User sessions

See `lib/db.ts` for the complete schema.

## 🧪 Testing

```bash
# Run tests
npm test

# Run with coverage
npm test -- --coverage

# Run specific test file
npm test -- watchlist.test.ts
```

## 📱 Mobile & PWA

The app is fully mobile-responsive and works as a Progressive Web App (PWA).

To install on home screen:
1. Open on mobile
2. Tap share menu
3. Select "Add to Home Screen"

Or on desktop:
1. Click the install icon in the address bar
2. Click "Install"

## 🔒 Security

- ✅ Passwords hashed with bcryptjs
- ✅ JWT tokens for authentication
- ✅ Secure HTTP-only cookies
- ✅ Input validation on all endpoints
- ✅ CORS configured
- ✅ Rate limiting ready (add middleware)
- ✅ Database queries parameterized (no SQL injection)

## 📈 Performance

- ⚡ Server-side rendering with Next.js
- ⚡ Optimized CSS with minimal bundle
- ⚡ Lazy-loaded components
- ⚡ Service worker for offline support
- ⚡ Image optimization
- ⚡ Code splitting

## 🐛 Troubleshooting

### Database Issues
```bash
# Inspect database
sqlite3 watcher.db ".schema"

# Reset database (development only)
rm watcher.db
npm run dev  # Will recreate on startup
```

### Authentication Issues
- Check `JWT_SECRET` is set in `.env.local`
- Clear cookies and localStorage
- Verify token hasn't expired

### Payment Issues
- Ensure `STRIPE_SECRET_KEY` is set
- Check Stripe dashboard for test data
- Verify webhook URLs if using webhooks

### Email/SMS Issues
- Verify API keys in `.env.local`
- Check service quotas
- Review service docs in DEV_SETUP.md

## 📚 Documentation

- [Developer Setup Guide](./DEV_SETUP.md) - Detailed integration instructions
- [API Documentation](#-api-reference) - All endpoints and payloads
- [Database Schema](./lib/db.ts) - Complete database structure
- [Component Reference](./components/app-ui.tsx) - All UI components

## 🤝 Contributing

1. Create a feature branch (`git checkout -b feature/amazing-feature`)
2. Commit your changes (`git commit -m 'Add amazing feature'`)
3. Push to the branch (`git push origin feature/amazing-feature`)
4. Open a Pull Request

## 📄 License

This project is licensed under the MIT License - see the LICENSE file for details.

## 🚀 Deployment

### Vercel (Recommended)
```bash
# Push to GitHub
git push origin main

# Deploy on Vercel dashboard
# Set environment variables in Vercel settings
```

### Other Platforms
```bash
npm run build
npm run start
```

## 💡 Tips & Tricks

### Development
- Use `npm run dev` for hot reload
- Check `watcher.db` with `sqlite3` CLI
- Use browser DevTools for debugging
- Check console for helpful error messages

### Best Practices
- Always validate user input
- Use TypeScript for type safety
- Test edge cases
- Keep components small and focused
- Document complex logic

## 🎯 Roadmap

- [ ] Email and SMS integration
- [ ] Advanced product scraping
- [ ] Scheduled background jobs
- [ ] Analytics dashboard
- [ ] API for third-party integrations
- [ ] Mobile app (React Native)
- [ ] Dark mode
- [ ] Internationalization (i18n)

## 📞 Support

For support, please:
1. Check the [DEV_SETUP.md](./DEV_SETUP.md)
2. Review the code comments
3. Check GitHub issues
4. Contact support@thewatcher.app

## 🙏 Acknowledgments

- Built with [Next.js](https://nextjs.org/)
- Icons from [Lucide](https://lucide.dev/)
- Payments powered by [Stripe](https://stripe.com/)
- Designed with mobile-first approach

---

**Made with ❤️ for smart shoppers**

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
# TheWatcher
