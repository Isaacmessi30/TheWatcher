-- PostgreSQL/Supabase starter schema. Enable RLS and add project-specific policies before production use.
create table users (
  id uuid primary key,
  email text unique not null,
  username text not null,
  plan text not null default 'free' check (plan in ('free','premium')),
  created_at timestamptz not null default now()
);

create table watchlist_items (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references users(id) on delete cascade,
  product_url text not null,
  product_title text not null,
  product_image text,
  store_name text,
  current_price numeric(12,2),
  previous_price numeric(12,2),
  target_price numeric(12,2),
  notify_on_any_price_drop boolean not null default false,
  wanted_size text,
  notify_back_in_stock boolean not null default false,
  current_stock_status text,
  previous_stock_status text,
  last_checked_at timestamptz,
  active boolean not null default true,
  created_at timestamptz not null default now()
);

create index watchlist_active_check_idx on watchlist_items(active, last_checked_at);
create index watchlist_user_idx on watchlist_items(user_id);

create table notifications (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references users(id) on delete cascade,
  title text not null,
  description text,
  scheduled_for timestamptz not null,
  repeat_rule text not null default 'none',
  delivery_method text not null default 'push',
  active boolean not null default true,
  created_at timestamptz not null default now()
);

create table notification_history (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references users(id) on delete cascade,
  watchlist_item_id uuid references watchlist_items(id) on delete set null,
  notification_id uuid references notifications(id) on delete set null,
  title text not null,
  type text not null,
  status text not null check (status in ('sent','failed','completed')),
  sent_at timestamptz not null default now()
);

create table push_subscriptions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references users(id) on delete cascade,
  endpoint text unique not null,
  p256dh text not null,
  auth text not null,
  enabled boolean not null default true,
  created_at timestamptz not null default now()
);

create table premium_subscriptions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references users(id) on delete cascade,
  provider_subscription_id text unique,
  status text not null,
  coupon_code text,
  started_at timestamptz not null default now(),
  ends_at timestamptz
);

create table coupon_codes (
  code text primary key,
  discount_percent integer not null check (discount_percent between 1 and 100),
  active boolean not null default true,
  expires_at timestamptz not null,
  max_uses integer not null check (max_uses >= 0),
  uses integer not null default 0 check (uses >= 0)
);

create table ad_rewards (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references users(id) on delete cascade,
  reward_type text not null check (reward_type in ('notification','watchlist')),
  awarded_at timestamptz not null default now()
);

create index ad_rewards_daily_idx on ad_rewards(user_id, awarded_at);
