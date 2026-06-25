export type DeliveryMethod = "Push" | "Email" | "SMS";

export interface WatchlistItem {
  id: string;
  userId: string;
  productUrl: string;
  productTitle: string;
  productImage: string;
  storeName: string;
  currentPrice: number;
  previousPrice: number;
  targetPrice?: number;
  notifyOnAnyPriceDrop: boolean;
  wantedSize?: string;
  notifyBackInStock: boolean;
  currentStockStatus: "in-stock" | "out-of-stock";
  previousStockStatus: "in-stock" | "out-of-stock";
  lastCheckedAt: string;
  active: boolean;
}

export interface PersonalNotification {
  id: string;
  userId: string;
  title: string;
  description: string;
  date: string;
  time: string;
  repeat: "None" | "Daily" | "Weekly" | "Monthly";
  deliveryMethod: DeliveryMethod;
  active: boolean;
}

export interface PushSubscriptionRecord {
  id: string;
  userId: string;
  endpoint: string;
  p256dh: string;
  auth: string;
  createdAt: string;
  enabled: boolean;
}

export interface User { id: string; email: string; username: string; plan: "free" | "premium"; }
export interface NotificationHistory { id: string; userId: string; title: string; type: string; status: "sent" | "failed" | "completed"; sentAt: string; }
export interface PremiumSubscription { id: string; userId: string; status: string; couponCode?: string; startedAt: string; }
export interface CouponCode { code: string; discountPercent: number; active: boolean; expiresAt: string; maxUses: number; uses: number; }
export interface AdReward { id: string; userId: string; rewardType: "notification" | "watchlist"; awardedAt: string; }
