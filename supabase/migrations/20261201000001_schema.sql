-- Innovista EduMarket: core schema
-- Money is whole Tanzanian shillings in bigint columns. No balance column exists anywhere:
-- seller balances are always the sum of ledger_entries.

-- ---------------------------------------------------------------- types
create type public.app_role as enum ('buyer', 'seller', 'admin');
create type public.seller_type as enum ('individual', 'business');
create type public.seller_status as enum ('pending', 'approved', 'rejected', 'suspended');
create type public.division as enum ('digital', 'physical_teaching', 'stationery');
create type public.product_status as enum ('draft', 'pending_review', 'published', 'rejected', 'archived');
create type public.order_status as enum ('awaiting_payment', 'paid', 'fulfilled', 'payment_failed', 'expired', 'cancelled', 'partially_refunded', 'refunded');
create type public.payment_status as enum ('initiated', 'pending', 'succeeded', 'failed', 'expired', 'under_review', 'refunded');
create type public.fulfilment_type as enum ('digital', 'physical');
create type public.shipment_status as enum ('pending', 'packed', 'dispatched', 'delivered', 'returned');
create type public.ledger_type as enum ('sale', 'commission', 'delivery_fee', 'refund', 'payout', 'adjustment');
create type public.payout_status as enum ('requested', 'approved', 'paid', 'rejected', 'failed');
create type public.refund_status as enum ('requested', 'approved', 'rejected', 'processed');
create type public.complaint_status as enum ('received', 'under_review', 'upheld', 'rejected');
create type public.review_status as enum ('visible', 'hidden');

create or replace function public.set_updated_at() returns trigger
language plpgsql set search_path = '' as $$
begin
  new.updated_at := now();
  return new;
end $$;

-- ---------------------------------------------------------------- identity
create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  email text,
  full_name text not null default '',
  phone text,
  locale text not null default 'sw' check (locale in ('sw', 'en')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.user_roles (
  user_id uuid not null references public.profiles (id) on delete cascade,
  role public.app_role not null,
  granted_by uuid references public.profiles (id),
  created_at timestamptz not null default now(),
  primary key (user_id, role)
);

create table public.seller_profiles (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null unique references public.profiles (id) on delete restrict,
  seller_type public.seller_type not null,
  display_name text not null check (char_length(display_name) between 2 and 80),
  slug text not null unique check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
  status public.seller_status not null default 'pending',
  business_name text,
  tin text,
  phone text not null,
  region text not null,
  bio text check (char_length(bio) <= 1000),
  divisions public.division[] not null default '{}',
  rejection_reason text,
  approved_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.seller_documents (
  id uuid primary key default gen_random_uuid(),
  seller_id uuid not null references public.seller_profiles (id) on delete cascade,
  doc_type text not null check (doc_type in ('national_id', 'business_registration', 'tin_certificate', 'other')),
  storage_path text not null,
  created_at timestamptz not null default now()
);

create table public.seller_payout_accounts (
  id uuid primary key default gen_random_uuid(),
  seller_id uuid not null references public.seller_profiles (id) on delete restrict,
  method text not null check (method in ('mobile_money', 'bank')),
  provider text not null,
  account_name text not null,
  account_number text not null,
  is_default boolean not null default false,
  created_at timestamptz not null default now()
);

create table public.addresses (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (id) on delete cascade,
  recipient_name text not null,
  phone text not null,
  region text not null,
  district text not null,
  ward text,
  street text,
  landmark text,
  is_default boolean not null default false,
  created_at timestamptz not null default now()
);

-- ---------------------------------------------------------------- catalog
create table public.categories (
  id uuid primary key default gen_random_uuid(),
  parent_id uuid references public.categories (id) on delete restrict,
  division public.division not null,
  slug text not null unique,
  name_en text not null,
  name_sw text not null,
  sort_order int not null default 0
);

create table public.education_levels (
  id uuid primary key default gen_random_uuid(),
  code text not null unique,
  name_en text not null,
  name_sw text not null,
  sort_order int not null default 0
);

create table public.subjects (
  id uuid primary key default gen_random_uuid(),
  code text not null unique,
  name_en text not null,
  name_sw text not null
);

create table public.products (
  id uuid primary key default gen_random_uuid(),
  seller_id uuid not null references public.seller_profiles (id) on delete restrict,
  category_id uuid not null references public.categories (id) on delete restrict,
  division public.division not null,
  title text not null check (char_length(title) between 3 and 160),
  slug text not null unique,
  description text not null default '' check (char_length(description) <= 8000),
  price_tzs bigint not null check (price_tzs > 0),
  status public.product_status not null default 'draft',
  language text not null default 'en' check (language in ('en', 'sw', 'both')),
  education_level_id uuid references public.education_levels (id) on delete set null,
  subject_id uuid references public.subjects (id) on delete set null,
  resource_type text,
  rejection_reason text,
  rating_avg numeric(3, 2) not null default 0,
  rating_count int not null default 0,
  sales_count int not null default 0,
  published_at timestamptz,
  search_vector tsvector generated always as (
    setweight(to_tsvector('simple'::regconfig, coalesce(title, '')), 'A') ||
    setweight(to_tsvector('simple'::regconfig, coalesce(description, '')), 'B')
  ) stored,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index products_search_idx on public.products using gin (search_vector);
create index products_listing_idx on public.products (status, division, published_at desc);
create index products_seller_idx on public.products (seller_id);
create index products_category_idx on public.products (category_id);

create table public.product_images (
  id uuid primary key default gen_random_uuid(),
  product_id uuid not null references public.products (id) on delete cascade,
  storage_path text not null,
  alt_text text not null default '',
  sort_order int not null default 0,
  created_at timestamptz not null default now()
);

create table public.product_previews (
  id uuid primary key default gen_random_uuid(),
  product_id uuid not null references public.products (id) on delete cascade,
  storage_path text not null,
  file_name text not null,
  created_at timestamptz not null default now()
);

create table public.digital_assets (
  id uuid primary key default gen_random_uuid(),
  product_id uuid not null references public.products (id) on delete restrict,
  storage_path text not null,
  file_name text not null,
  mime_type text not null,
  size_bytes bigint not null check (size_bytes > 0),
  version int not null default 1,
  is_current boolean not null default true,
  created_at timestamptz not null default now()
);
create unique index digital_assets_one_current on public.digital_assets (product_id) where is_current;

create table public.product_variants (
  id uuid primary key default gen_random_uuid(),
  product_id uuid not null references public.products (id) on delete restrict,
  sku text,
  option_label text not null default 'Standard',
  price_tzs bigint check (price_tzs > 0),
  stock_qty int not null default 0 check (stock_qty >= 0),
  reserved_qty int not null default 0 check (reserved_qty >= 0),
  low_stock_threshold int not null default 5 check (low_stock_threshold >= 0),
  created_at timestamptz not null default now(),
  constraint stock_covers_reservations check (reserved_qty <= stock_qty)
);
create index product_variants_product_idx on public.product_variants (product_id);

create table public.inventory_movements (
  id uuid primary key default gen_random_uuid(),
  variant_id uuid not null references public.product_variants (id) on delete restrict,
  delta int not null,
  reason text not null check (reason in ('restock', 'sale', 'adjustment', 'refund')),
  order_item_id uuid,
  actor_id uuid,
  created_at timestamptz not null default now()
);

-- ---------------------------------------------------------------- shopping
create table public.carts (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null unique references public.profiles (id) on delete cascade,
  updated_at timestamptz not null default now()
);

create table public.cart_items (
  id uuid primary key default gen_random_uuid(),
  cart_id uuid not null references public.carts (id) on delete cascade,
  product_id uuid not null references public.products (id) on delete cascade,
  variant_id uuid references public.product_variants (id) on delete cascade,
  quantity int not null check (quantity between 1 and 999),
  created_at timestamptz not null default now(),
  constraint cart_items_unique unique nulls not distinct (cart_id, product_id, variant_id)
);

create table public.wishlist_items (
  user_id uuid not null references public.profiles (id) on delete cascade,
  product_id uuid not null references public.products (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (user_id, product_id)
);

-- ---------------------------------------------------------------- orders and payments
create table public.orders (
  id uuid primary key default gen_random_uuid(),
  order_number bigint generated always as identity (start with 100001) unique,
  buyer_id uuid not null references public.profiles (id) on delete restrict,
  status public.order_status not null default 'awaiting_payment',
  subtotal_tzs bigint not null default 0 check (subtotal_tzs >= 0),
  delivery_fee_tzs bigint not null default 0 check (delivery_fee_tzs >= 0),
  total_tzs bigint not null default 0 check (total_tzs >= 0),
  currency text not null default 'TZS',
  delivery_address jsonb,
  expires_at timestamptz not null,
  paid_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index orders_buyer_idx on public.orders (buyer_id, created_at desc);
create index orders_status_idx on public.orders (status, expires_at);

create table public.order_items (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references public.orders (id) on delete restrict,
  seller_id uuid not null references public.seller_profiles (id) on delete restrict,
  product_id uuid not null references public.products (id) on delete restrict,
  variant_id uuid references public.product_variants (id) on delete restrict,
  title_snapshot text not null,
  fulfilment_type public.fulfilment_type not null,
  unit_price_tzs bigint not null check (unit_price_tzs > 0),
  quantity int not null check (quantity > 0),
  line_total_tzs bigint not null check (line_total_tzs > 0),
  commission_rate_bps int not null check (commission_rate_bps between 0 and 10000),
  commission_tzs bigint not null check (commission_tzs >= 0),
  seller_net_tzs bigint not null check (seller_net_tzs >= 0),
  created_at timestamptz not null default now()
);
create index order_items_order_idx on public.order_items (order_id);
create index order_items_seller_idx on public.order_items (seller_id, created_at desc);

create table public.payments (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references public.orders (id) on delete restrict,
  provider text not null,
  provider_reference text unique,
  idempotency_key text not null unique,
  msisdn text,
  channel text,
  amount_tzs bigint not null check (amount_tzs > 0),
  currency text not null default 'TZS',
  status public.payment_status not null default 'initiated',
  failure_reason text,
  verified_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index payments_status_idx on public.payments (status, created_at);

create table public.payment_events (
  id uuid primary key default gen_random_uuid(),
  payment_id uuid references public.payments (id) on delete restrict,
  provider text not null,
  provider_event_id text not null,
  source text not null check (source in ('webhook', 'status_query')),
  signature_valid boolean not null,
  payload jsonb not null,
  created_at timestamptz not null default now(),
  unique (provider, provider_event_id)
);

-- The sandbox provider's own records: stands in for a real aggregator's database.
-- Service role only. Never used when a real provider is configured.
create table public.sandbox_payments (
  provider_reference text primary key,
  payment_id uuid not null references public.payments (id) on delete cascade,
  amount_tzs bigint not null,
  currency text not null default 'TZS',
  msisdn text not null,
  status text not null default 'pending' check (status in ('pending', 'succeeded', 'failed')),
  updated_at timestamptz not null default now()
);

create table public.entitlements (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (id) on delete restrict,
  product_id uuid not null references public.products (id) on delete restrict,
  order_item_id uuid not null references public.order_items (id) on delete restrict,
  granted_at timestamptz not null default now(),
  revoked_at timestamptz,
  unique (user_id, product_id)
);

create table public.download_logs (
  id uuid primary key default gen_random_uuid(),
  entitlement_id uuid not null references public.entitlements (id) on delete restrict,
  asset_id uuid not null references public.digital_assets (id) on delete restrict,
  created_at timestamptz not null default now()
);

-- ---------------------------------------------------------------- delivery
create table public.delivery_zones (
  id uuid primary key default gen_random_uuid(),
  seller_id uuid not null references public.seller_profiles (id) on delete cascade,
  region text not null, -- a region name, or 'ALL' for the seller's default fee
  fee_tzs bigint not null check (fee_tzs >= 0),
  eta_days_min int not null default 1 check (eta_days_min >= 0),
  eta_days_max int not null default 5 check (eta_days_max >= eta_days_min),
  unique (seller_id, region)
);

create table public.shipments (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references public.orders (id) on delete restrict,
  seller_id uuid not null references public.seller_profiles (id) on delete restrict,
  status public.shipment_status not null default 'pending',
  delivery_fee_tzs bigint not null default 0 check (delivery_fee_tzs >= 0),
  carrier text,
  tracking_ref text,
  delivered_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (order_id, seller_id)
);

create table public.shipment_events (
  id uuid primary key default gen_random_uuid(),
  shipment_id uuid not null references public.shipments (id) on delete cascade,
  status public.shipment_status not null,
  note text,
  actor_id uuid,
  created_at timestamptz not null default now()
);

-- ---------------------------------------------------------------- reviews
create table public.reviews (
  id uuid primary key default gen_random_uuid(),
  product_id uuid not null references public.products (id) on delete restrict,
  user_id uuid not null references public.profiles (id) on delete restrict,
  order_item_id uuid not null unique references public.order_items (id) on delete restrict,
  reviewer_name text not null default '',
  rating smallint not null check (rating between 1 and 5),
  body text not null default '' check (char_length(body) <= 2000),
  status public.review_status not null default 'visible',
  seller_reply text check (char_length(seller_reply) <= 1000),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index reviews_product_idx on public.reviews (product_id, created_at desc);

-- ---------------------------------------------------------------- money
create table public.commission_rules (
  id uuid primary key default gen_random_uuid(),
  scope text not null check (scope in ('global', 'division', 'category', 'seller')),
  scope_key text not null, -- '*' for global, a division name, a category id or a seller id
  rate_bps int not null check (rate_bps between 0 and 10000),
  created_at timestamptz not null default now(),
  unique (scope, scope_key)
);

create table public.payouts (
  id uuid primary key default gen_random_uuid(),
  seller_id uuid not null references public.seller_profiles (id) on delete restrict,
  payout_account_id uuid not null references public.seller_payout_accounts (id) on delete restrict,
  amount_tzs bigint not null check (amount_tzs > 0),
  status public.payout_status not null default 'requested',
  provider_reference text,
  note text,
  decided_by uuid references public.profiles (id),
  decided_at timestamptz,
  created_at timestamptz not null default now()
);

create table public.refunds (
  id uuid primary key default gen_random_uuid(),
  order_item_id uuid not null references public.order_items (id) on delete restrict,
  requested_by uuid not null references public.profiles (id) on delete restrict,
  reason text not null check (char_length(reason) between 5 and 1000),
  amount_tzs bigint not null check (amount_tzs > 0),
  status public.refund_status not null default 'requested',
  decision_note text,
  provider_reference text,
  decided_by uuid references public.profiles (id),
  decided_at timestamptz,
  created_at timestamptz not null default now()
);

create table public.ledger_entries (
  id uuid primary key default gen_random_uuid(),
  seller_id uuid not null references public.seller_profiles (id) on delete restrict,
  entry_type public.ledger_type not null,
  amount_tzs bigint not null, -- signed: credits positive, debits negative
  order_item_id uuid references public.order_items (id) on delete restrict,
  shipment_id uuid references public.shipments (id) on delete restrict,
  payout_id uuid references public.payouts (id) on delete restrict,
  refund_id uuid references public.refunds (id) on delete restrict,
  available_at timestamptz, -- null = not yet cleared
  memo text,
  created_at timestamptz not null default now()
);
create index ledger_seller_idx on public.ledger_entries (seller_id, created_at desc);

-- ---------------------------------------------------------------- trust and admin
create table public.copyright_complaints (
  id uuid primary key default gen_random_uuid(),
  product_id uuid not null references public.products (id) on delete restrict,
  complainant_name text not null check (char_length(complainant_name) between 2 and 120),
  complainant_email text not null check (complainant_email ~ '^[^@\s]+@[^@\s]+\.[^@\s]+$'),
  claim_details text not null check (char_length(claim_details) between 20 and 4000),
  status public.complaint_status not null default 'received',
  product_status_before public.product_status,
  resolution_note text,
  decided_at timestamptz,
  created_at timestamptz not null default now()
);

create table public.audit_logs (
  id uuid primary key default gen_random_uuid(),
  actor_id uuid,
  action text not null,
  entity_type text not null,
  entity_id text,
  details jsonb not null default '{}',
  created_at timestamptz not null default now()
);
create index audit_logs_created_idx on public.audit_logs (created_at desc);

create table public.platform_settings (
  key text primary key,
  value jsonb not null,
  updated_at timestamptz not null default now()
);

-- ---------------------------------------------------------------- updated_at triggers
create trigger profiles_updated before update on public.profiles for each row execute function public.set_updated_at();
create trigger seller_profiles_updated before update on public.seller_profiles for each row execute function public.set_updated_at();
create trigger products_updated before update on public.products for each row execute function public.set_updated_at();
create trigger orders_updated before update on public.orders for each row execute function public.set_updated_at();
create trigger payments_updated before update on public.payments for each row execute function public.set_updated_at();
create trigger shipments_updated before update on public.shipments for each row execute function public.set_updated_at();
create trigger reviews_updated before update on public.reviews for each row execute function public.set_updated_at();
