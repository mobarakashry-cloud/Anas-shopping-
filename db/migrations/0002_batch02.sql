begin;
create extension if not exists pg_trgm;
create table if not exists schema_migrations(version text primary key, checksum text, applied_at timestamptz default now());
-- constraints on existing tables (idempotent guards)
do $$ begin
 alter table listings add constraint listings_price_positive check(price_pi>0);
exception when duplicate_object then null; end $$;
do $$ begin alter table listings add constraint listings_quantity_positive check(quantity>0); exception when duplicate_object then null; end $$;
do $$ begin alter table listings add constraint listings_status_check check(status in('draft','review','active','reserved','sold','suspended','expired')); exception when duplicate_object then null; end $$;
do $$ begin alter table listings add constraint listings_condition_check check(condition is null or condition in('new','used','handmade')); exception when duplicate_object then null; end $$;
do $$ begin alter table orders add constraint orders_total_nonneg check(total_pi>=0); exception when duplicate_object then null; end $$;
do $$ begin alter table orders add constraint orders_status_check check(status in('placed','awaiting_payment','paid','accepted','shipped','delivered','completed','cancelled','disputed','resolved')); exception when duplicate_object then null; end $$;
do $$ begin alter table payments add constraint payments_status_check check(status in('created','approved','completed','cancelled','failed')); exception when duplicate_object then null; end $$;
do $$ begin alter table payments add constraint payments_direction_check check(direction is null or direction in('u2a','a2u')); exception when duplicate_object then null; end $$;
alter table orders add column if not exists fee_pi numeric(20,7) not null default 0 check(fee_pi>=0);
alter table listings add column if not exists search_tsv tsvector generated always as (to_tsvector('arabic', coalesce(title,'')||' '||coalesce(description,''))) stored;
create index if not exists listings_search_gin on listings using gin(search_tsv);
create index if not exists listings_title_trgm on listings using gin(title gin_trgm_ops);
create table if not exists listing_media(id uuid primary key default gen_random_uuid(), listing_id uuid not null references listings(id) on delete cascade, url text not null, position int not null check(position between 0 and 2), status text not null default 'active' check(status in('active','removed')), created_at timestamptz default now(), unique(listing_id,position));
create table if not exists favorites(user_id uuid references users(id) on delete cascade, listing_id uuid references listings(id) on delete cascade, created_at timestamptz default now(), primary key(user_id,listing_id));
create table if not exists order_items(id uuid primary key default gen_random_uuid(), order_id uuid not null references orders(id) on delete restrict, listing_id uuid references listings(id) on delete restrict, title_snapshot text not null, unit_price_pi numeric(20,7) not null check(unit_price_pi>0), quantity int not null default 1 check(quantity>0), created_at timestamptz default now());
create table if not exists payment_events(id uuid primary key default gen_random_uuid(), payment_id uuid references payments(id) on delete restrict, pi_payment_id text, event text not null check(event in('approve','complete','cancel','verify')), response jsonb, created_at timestamptz default now());
create table if not exists reviews(id uuid primary key default gen_random_uuid(), order_id uuid not null unique references orders(id) on delete restrict, reviewer_id uuid references users(id), seller_id uuid references users(id), rating int not null check(rating between 1 and 5), body text, status text not null default 'published' check(status in('published','hidden')), created_at timestamptz default now());
create table if not exists reports(id uuid primary key default gen_random_uuid(), reporter_id uuid references users(id), listing_id uuid references listings(id), reason text not null, status text not null default 'open' check(status in('open','reviewing','resolved','rejected')), created_at timestamptz default now());
create table if not exists feedback(id uuid primary key default gen_random_uuid(), kind text not null check(kind in('complaint','suggestion')), user_id uuid references users(id), subject text, body text not null, status text not null default 'open' check(status in('open','reviewing','resolved')), created_at timestamptz default now());
create table if not exists order_messages(id uuid primary key default gen_random_uuid(), order_id uuid not null references orders(id) on delete restrict, sender_id uuid references users(id), body text not null, created_at timestamptz default now());
create table if not exists admin_actions(id uuid primary key default gen_random_uuid(), admin_id uuid references users(id), action text not null, target_type text, target_id uuid, detail jsonb, created_at timestamptz default now());
-- RLS deny-by-default + revoke grants on every public table
do $$ declare r record; begin for r in select tablename from pg_tables where schemaname='public' loop execute format('alter table public.%I enable row level security',r.tablename); end loop; end $$;
revoke all on all tables in schema public from anon, authenticated;
revoke all on all sequences in schema public from anon, authenticated;
insert into schema_migrations(version,checksum) values('0002_batch02','batch02-v1') on conflict(version) do nothing;
commit;
