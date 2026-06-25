# API Reference

All requests should include the `Authorization: Bearer {token}` header (except for auth endpoints).

## Authentication

### POST `/api/auth/signup`
Create a new account.

**Request:**
```json
{
  "email": "user@example.com",
  "password": "secure-password",
  "name": "John Doe"
}
```

**Response:**
```json
{
  "success": true,
  "userId": "user-id",
  "token": "jwt-token",
  "name": "John Doe"
}
```

**Validation:**
- Email must be unique
- Password must be ≥8 characters
- Name is required

---

### POST `/api/auth/login`
Login with email and password.

**Request:**
```json
{
  "email": "user@example.com",
  "password": "secure-password"
}
```

**Response:**
```json
{
  "success": true,
  "userId": "user-id",
  "name": "John Doe",
  "token": "jwt-token"
}
```

**Errors:**
- `401` - Invalid email or password

---

### POST `/api/auth/forgot-password`
Request a password reset email.

**Request:**
```json
{
  "email": "user@example.com"
}
```

**Response:**
```json
{
  "success": true,
  "message": "Reset link sent"
}
```

**Note:** Returns success regardless of email existence for security. Check console for reset link in development.

---

### POST `/api/auth/reset-password`
Reset password with a reset token.

**Request:**
```json
{
  "token": "reset-token-from-email",
  "password": "new-password"
}
```

**Response:**
```json
{
  "success": true,
  "message": "Password updated"
}
```

**Validation:**
- Token must be valid and not expired
- Password must be ≥8 characters

---

### POST `/api/auth/google`
Login/signup with Google OAuth.

**Request:**
```json
{
  "googleId": "google-user-id",
  "email": "user@example.com",
  "name": "John Doe"
}
```

**Response:**
```json
{
  "success": true,
  "userId": "user-id",
  "name": "John Doe",
  "token": "jwt-token"
}
```

---

## User Profile

### GET `/api/user`
Get current user profile with usage stats.

**Response:**
```json
{
  "user": {
    "id": "user-id",
    "email": "user@example.com",
    "name": "John Doe",
    "plan": "free",
    "createdAt": "2024-01-15T10:30:00Z",
    "watchlistUsed": 3,
    "watchlistLimit": 10,
    "notificationsUsed": 2,
    "notificationsLimit": 5
  }
}
```

---

### PUT `/api/user`
Update user profile.

**Request:**
```json
{
  "name": "Jane Doe",
  "email": "newemail@example.com"
}
```

**Response:**
```json
{
  "user": {
    "id": "user-id",
    "email": "newemail@example.com",
    "name": "Jane Doe",
    "plan": "free"
  }
}
```

**Validation:**
- Email must be unique
- Both fields optional

---

### DELETE `/api/user`
Delete entire account and all associated data.

**Response:**
```json
{
  "success": true,
  "message": "Account deleted"
}
```

**Warning:** This action is permanent and cannot be undone.

---

## Watchlist

### GET `/api/watchlist`
Get all watchlist items.

**Response:**
```json
{
  "items": [
    {
      "id": "item-id",
      "userId": "user-id",
      "productLink": "https://example.com/product",
      "productTitle": "Cool Product",
      "productStore": "Example Store",
      "productPrice": "1500",
      "targetPrice": "1000",
      "targetSize": "M",
      "status": "active",
      "createdAt": "2024-01-15T10:30:00Z"
    }
  ]
}
```

---

### POST `/api/watchlist`
Add product to watchlist.

**Request:**
```json
{
  "productLink": "https://example.com/product",
  "productTitle": "Cool Product",
  "productStore": "Example Store",
  "productPrice": "1500",
  "targetPrice": "1000",
  "targetSize": "M"
}
```

**Response:**
```json
{
  "item": {
    "id": "new-item-id",
    "productTitle": "Cool Product",
    "status": "active",
    "createdAt": "2024-01-15T10:30:00Z"
  }
}
```

**Limits:**
- Free plan: 10 items max
- Premium plan: 100 items max

---

### PUT `/api/watchlist/[id]`
Update watchlist item.

**Request:**
```json
{
  "productTitle": "Updated Title",
  "productStore": "New Store",
  "productPrice": "1200",
  "targetPrice": "999",
  "targetSize": "L",
  "status": "paused"
}
```

**Response:**
```json
{
  "item": {
    "id": "item-id",
    "productTitle": "Updated Title",
    "status": "paused"
  }
}
```

**Status values:** `"active"` or `"paused"`

---

### DELETE `/api/watchlist/[id]`
Remove product from watchlist.

**Response:**
```json
{
  "success": true,
  "message": "Item deleted"
}
```

---

## Notifications

### GET `/api/notifications`
Get all user notifications.

**Response:**
```json
{
  "notifications": [
    {
      "id": "notification-id",
      "userId": "user-id",
      "title": "Check back soon",
      "description": "Product should be available",
      "notifyDate": "2024-01-20",
      "notifyTime": "14:30",
      "repeatPattern": "never",
      "method": "push",
      "active": true,
      "createdAt": "2024-01-15T10:30:00Z"
    }
  ]
}
```

---

### POST `/api/notifications`
Create new notification.

**Request:**
```json
{
  "title": "Check back soon",
  "description": "Product should be available",
  "notifyDate": "2024-01-20",
  "notifyTime": "14:30",
  "repeatPattern": "never",
  "method": "push"
}
```

**Response:**
```json
{
  "notification": {
    "id": "new-notification-id",
    "title": "Check back soon",
    "active": true
  }
}
```

**Repeat patterns:** `"never"`, `"daily"`, `"weekly"`
**Methods:** `"push"`, `"email"`, `"sms"`

**Limits:**
- Free plan: 5 notifications max
- Premium plan: 50 notifications max

---

### PUT `/api/notifications/[id]`
Update notification.

**Request:**
```json
{
  "title": "Updated title",
  "description": "Updated description",
  "notifyDate": "2024-01-21",
  "notifyTime": "15:00",
  "repeatPattern": "daily",
  "method": "email",
  "active": false
}
```

**Response:**
```json
{
  "notification": {
    "id": "notification-id",
    "title": "Updated title",
    "active": false
  }
}
```

---

### DELETE `/api/notifications/[id]`
Delete notification.

**Response:**
```json
{
  "success": true,
  "message": "Notification deleted"
}
```

---

### GET `/api/notifications/history`
Get notification delivery history.

**Response:**
```json
{
  "history": [
    {
      "id": "history-id",
      "userId": "user-id",
      "type": "manual",
      "title": "Notification title",
      "status": "sent",
      "sentAt": "2024-01-15T14:30:00Z"
    }
  ]
}
```

---

## Snipe Settings

### POST `/api/snipe`
Create snipe setting (custom price alert).

**Request:**
```json
{
  "productLink": "https://example.com/product",
  "targetSize": "M",
  "targetPrice": "999",
  "notifyOnPriceDrop": true,
  "notifyOnStock": true,
  "priceDirection": "below",
  "notificationMethods": ["push", "email"]
}
```

**Response:**
```json
{
  "snipeSetting": {
    "id": "snipe-id",
    "productLink": "https://example.com/product",
    "targetPrice": "999",
    "createdAt": "2024-01-15T10:30:00Z"
  }
}
```

**Price direction:** `"below"` (price drops) or `"above"` (price increases)

---

## Payments

### POST `/api/checkout`
Create Stripe checkout session for premium subscription.

**Response:**
```json
{
  "sessionId": "cs_test_xxxxx",
  "url": "https://checkout.stripe.com/pay/cs_test_xxxxx"
}
```

**Next step:** Redirect user to `url`

---

## Ads

### POST `/api/ads/view`
Track ad view and reward user.

**Request:**
```json
{
  "adId": "ad-unit-id"
}
```

**Response:**
```json
{
  "success": true,
  "reward": {
    "notificationSlots": 1,
    "watchlistSlots": 1
  }
}
```

**Note:** Limited to `maxAdRewardsPerDay` per day (configured in config.json)

---

## Product Checking

### POST `/api/check-products`
Fetch product details (price, stock, sizes).

**Request:**
```json
{
  "link": "https://example.com/product"
}
```

**Response:**
```json
{
  "title": "Product Title",
  "store": "Example Store",
  "price": "1500",
  "stock": "In Stock",
  "sizes": ["S", "M", "L", "XL"]
}
```

**Note:** This endpoint needs implementation. See DEV_SETUP.md for web scraping setup.

---

## Error Responses

All error responses follow this format:

```json
{
  "error": "Error message"
}
```

**Common HTTP Status Codes:**
- `200` - Success
- `400` - Bad request (validation error)
- `401` - Unauthorized (invalid/missing token)
- `404` - Not found
- `500` - Server error

---

## Authentication Headers

Include this header with every request (except auth endpoints):

```
Authorization: Bearer YOUR_JWT_TOKEN
```

Example with curl:
```bash
curl -H "Authorization: Bearer eyJhbGciOiJIUzI1NiIs..." https://localhost:3000/api/user
```

---

## Rate Limiting

Currently no rate limiting. Recommended to add in production:
- Auth endpoints: 5 requests per minute per IP
- API endpoints: 100 requests per minute per user
- Ad endpoints: 10 requests per hour per user

---

## CORS

CORS is configured to allow requests from your app domain.

For local development: `http://localhost:3000`
For production: Set `NEXT_PUBLIC_APP_URL` in `.env.local`

---

## Testing

### Postman Collection

Import this to test all endpoints:

```json
{
  "info": { "name": "The Watcher API" },
  "item": [
    {
      "name": "Signup",
      "request": {
        "method": "POST",
        "url": "{{baseUrl}}/api/auth/signup",
        "body": {
          "email": "test@example.com",
          "password": "password123",
          "name": "Test User"
        }
      }
    }
  ]
}
```

---

## Support

See detailed guides in:
- `DEV_SETUP.md` - Integration instructions
- `README.md` - Full documentation
- `IMPLEMENTATION_SUMMARY.md` - Architecture overview
