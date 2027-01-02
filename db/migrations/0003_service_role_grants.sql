-- 0003: record the service_role grants that were applied live by the owner
-- (2027-01-02) when login succeeded only after these grants were run by hand.
-- Idempotent: safe to re-run; the owner does NOT need to run it again.
-- The app talks to Supabase only from the server with the service_role key;
-- anon/authenticated must have no direct table access.
-- DELETE is deliberately NOT granted: no code path deletes rows today
-- (soft-delete via deleted_at), so least-privilege wins. If an admin
-- hard-delete is ever built, add delete in its own reviewed migration.
grant usage on schema public to service_role;
grant select, insert, update on all tables in schema public to service_role;
grant usage, select on all sequences in schema public to service_role;
alter default privileges in schema public grant select, insert, update on tables to service_role;
alter default privileges in schema public grant usage, select on sequences to service_role;
revoke all on all tables in schema public from anon, authenticated;
revoke all on all sequences in schema public from anon, authenticated;
notify pgrst, 'reload schema';
