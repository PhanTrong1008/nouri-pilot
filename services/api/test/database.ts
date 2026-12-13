// Vitest global setup: the disposable, migrated Supabase Postgres that packages/db's integration
// suite uses too. Tests read its URL with inject('databaseUrl').
export { default } from '@nouri-pilot/db/testing'
