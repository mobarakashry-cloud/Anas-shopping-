# Batch 02 agreed proposal (Instinct amendments, issue #3)
Testnet only, U2A only, no seller transfer/custody; fee stored as simulation number only. Design/logo locked.
Tables: existing core plus listing_media, favorites(table only), reviews, reports, feedback(one table), order_messages, order_items(price/title snapshot), payment_events, admin_actions, schema_migrations. listings.search_tsv arabic + GIN.
Constraints: explicit status/direction/condition checks; price>0 quantity>0 total>=0 rating 1..5; unique pi_payment_id/idempotency_key/media position; FK restrict orders/payments, cascade media.
Migrations: numbered folder, no Drizzle; schema_migrations(version,checksum,applied_at); transaction + version row; applied files never edited; 0001 frozen init, 0002 batch02.
Security: RLS all tables no policies + revoke anon/authenticated; service_role server-only via import 'server-only'; no NEXT_PUBLIC_SUPABASE_*; anon test empty/401.
Path: Pi login -> publish 1-3 images -> search/filters -> listing -> single-item order -> Testnet U2A server handshake (server amount; paid only after complete + GET payment) -> seller delivered -> buyer confirms -> review -> trust.
Deferred: multi-cart, shipping calc, disputes/refunds, free chat, favorites screen, external notifications, agents, reservations.
