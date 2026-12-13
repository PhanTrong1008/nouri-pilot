import { drizzle } from 'drizzle-orm/postgres-js'
import postgres from 'postgres'
import * as schema from './schema'

export interface DbOptions {
  url: string
  /** Maximum pooled connections. */
  max?: number
  /**
   * Named prepared statements. Pass false for Supabase's transaction pooler (port 6543): it cannot
   * keep prepared statements across transactions, and postgres.js 3.x can HANG on them instead of
   * failing.
   */
  prepare?: boolean
}

/**
 * Creates a connection pool and a Drizzle client. postgres.js connects lazily on the first query.
 * Defaults are applied here because postgres.js treats an explicit `undefined` option as a value.
 */
export function createDb({ url, max = 10, prepare = true }: DbOptions) {
  const client = postgres(url, { max, prepare, onnotice: () => {} })
  return { db: drizzle({ client, schema }), close: () => client.end() }
}

export type Database = ReturnType<typeof createDb>['db']
/** The `tx` that a `db.transaction()` callback receives. */
export type Tx = Parameters<Parameters<Database['transaction']>[0]>[0]
/** Lets a query helper run on the pool or inside a caller's transaction. */
export type DbExecutor = Database | Tx
