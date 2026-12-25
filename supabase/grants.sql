-- INSAF: give the app (anon / authenticated) and the backend (service_role) access to the tables.
-- Needed in the NEW Supabase project: complete.sql creates the tables but has no GRANT lines.
-- Row Level Security still decides which rows each user can see or change.
-- Supabase > SQL Editor > New query > paste > Run. Safe to run more than once.

grant usage on schema public to anon, authenticated, service_role;

grant select, insert, update, delete on all tables in schema public to anon, authenticated, service_role;
grant usage, select on all sequences in schema public to anon, authenticated, service_role;
grant execute on all functions in schema public to anon, authenticated, service_role;

-- tables / functions made later (FYP-2) get the same access automatically
alter default privileges in schema public grant select, insert, update, delete on tables to anon, authenticated, service_role;
alter default privileges in schema public grant usage, select on sequences to anon, authenticated, service_role;
alter default privileges in schema public grant execute on functions to anon, authenticated, service_role;
