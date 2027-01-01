begin;
create table if not exists schema_migrations(version text primary key, checksum text, applied_at timestamptz default now());
-- Anas Shopping core schema (Testnet). Code only; apply via Supabase migrations by owner.
-- DEPLOYMENT ORDER: apply this schema BEFORE deploying code that uses it,
-- otherwise sign-in (users upsert) and sessions return 500.
create extension if not exists pgcrypto;
create table if not exists settings(key text primary key, value jsonb not null, updated_at timestamptz default now());
insert into settings(key,value) values ('pi_consensus_usd','314159'::jsonb),('pi_only','true'::jsonb) on conflict(key) do nothing;
create table if not exists users(id uuid primary key default gen_random_uuid(), pi_uid text unique not null, pi_username text, display_name text, role text not null default 'user', status text not null default 'active', locale text default 'ar', created_at timestamptz default now(), updated_at timestamptz default now(), deleted_at timestamptz);
create table if not exists sessions(id uuid primary key default gen_random_uuid(), user_id uuid references users(id), token_hash text unique not null, payload jsonb, expires_at timestamptz not null, revoked_at timestamptz, created_at timestamptz default now());
create table if not exists categories(id uuid primary key default gen_random_uuid(), parent_id uuid references categories(id), slug text unique not null, sort int default 0, is_active boolean default true, created_at timestamptz default now());
create table if not exists listings(id uuid primary key default gen_random_uuid(), seller_id uuid references users(id), category_id uuid references categories(id), kind text default 'product', title text not null, description text, condition text, price_pi numeric(20,7) not null, quantity int default 1, status text default 'draft', city text, created_at timestamptz default now(), updated_at timestamptz default now(), deleted_at timestamptz);
create table if not exists orders(id uuid primary key default gen_random_uuid(), buyer_id uuid references users(id), seller_id uuid references users(id), status text default 'placed', total_pi numeric(20,7) not null, idempotency_key text unique, created_at timestamptz default now(), updated_at timestamptz default now());
create table if not exists order_events(id uuid primary key default gen_random_uuid(), order_id uuid references orders(id), from_status text, to_status text, actor_id uuid, reason text, created_at timestamptz default now());
create table if not exists payments(id uuid primary key default gen_random_uuid(), order_id uuid references orders(id), pi_payment_id text unique, direction text, amount_pi numeric(20,7), status text default 'created', txid text, raw jsonb, created_at timestamptz default now());
create table if not exists trust_events(id uuid primary key default gen_random_uuid(), user_id uuid references users(id), kind text, weight numeric, ref_type text, ref_id uuid, created_at timestamptz default now());
create table if not exists feature_flags(key text primary key, enabled boolean default false);
create index if not exists listings_status_cat on listings(status,category_id,created_at desc);
create index if not exists orders_buyer_status on orders(buyer_id,status);
create index if not exists orders_seller_status on orders(seller_id,status);

alter table sessions add column if not exists payload jsonb;

insert into schema_migrations(version,checksum) values('0001_init','frozen-batch01') on conflict(version) do nothing;
commit;
