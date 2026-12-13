-- Hono's server-side connection (the table owner, which has BYPASSRLS on Supabase) is the only
-- data path into schema app, so authorization is enforced in Hono's queries. Supabase's API roles
-- get nothing here. Together with RLS enabled and no policies, an accidental Data API exposure of
-- this schema returns nothing.
REVOKE ALL ON SCHEMA app FROM PUBLIC, anon, authenticated, service_role;
--> statement-breakpoint
REVOKE ALL ON ALL TABLES IN SCHEMA app FROM PUBLIC, anon, authenticated, service_role;
--> statement-breakpoint
REVOKE ALL ON ALL SEQUENCES IN SCHEMA app FROM PUBLIC, anon, authenticated, service_role;
--> statement-breakpoint
REVOKE ALL ON ALL FUNCTIONS IN SCHEMA app FROM PUBLIC, anon, authenticated, service_role;
--> statement-breakpoint
-- Future objects created by later migrations: undo any per-schema default grants for app (the
-- Supabase custom-schema guide adds them). Per-schema rules cannot remove Postgres's built-in
-- PUBLIC EXECUTE on new functions; the revoked USAGE on schema app keeps those unreachable.
ALTER DEFAULT PRIVILEGES FOR ROLE postgres IN SCHEMA app
  REVOKE ALL ON TABLES FROM PUBLIC, anon, authenticated, service_role;
--> statement-breakpoint
ALTER DEFAULT PRIVILEGES FOR ROLE postgres IN SCHEMA app
  REVOKE ALL ON SEQUENCES FROM PUBLIC, anon, authenticated, service_role;
--> statement-breakpoint
ALTER DEFAULT PRIVILEGES FOR ROLE postgres IN SCHEMA app
  REVOKE ALL ON FUNCTIONS FROM PUBLIC, anon, authenticated, service_role;
