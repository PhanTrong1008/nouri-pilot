import type { FoodSource } from '@nouri-pilot/contracts'
import type { NormalizedFood } from './food'

export interface FoodSearchQuery {
  text: string
  limit: number
}

export interface FoodProviderContext {
  /** Authenticated user from Hono's request context. Scopes the custom catalog; public providers ignore it. */
  userId: string
  /** Cancels the lookup when the originating request is aborted. */
  signal?: AbortSignal
}

/**
 * Common contract for USDA FoodData Central, Open Food Facts and the database-backed Custom Food
 * Catalog. Adapters are composed by the Hono API; each returns normalized records or `null` when a
 * record does not exist, and throws for transport failures so the API can map them to errors.
 */
export interface FoodProvider {
  readonly source: FoodSource
  search(query: FoodSearchQuery, context: FoodProviderContext): Promise<NormalizedFood[]>
  /** Look up one record by its provider ID: FDC ID, barcode, or custom catalog UUID. */
  getById(id: string, context: FoodProviderContext): Promise<NormalizedFood | null>
}
