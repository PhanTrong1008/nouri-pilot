import { ApiErrorSchema } from '@nouri-pilot/contracts'
import type { Database } from '@nouri-pilot/db'
import { AppError } from './errors'

/**
 * Shared by the routes that read or write Postgres (meals, goals, body measurements). Without
 * DATABASE_URL they are still registered and documented, and a signed-in request fails here.
 */
export function requireDatabase(db: Database | undefined): Database {
  if (db) return db
  throw new AppError('internal_error', 500, 'Internal server error', {
    cause: new Error('DATABASE_URL is not set: this route needs the database'),
  })
}

export const errorContent = { 'application/json': { schema: ApiErrorSchema } }

/** The errors every signed-in database route can answer. */
export const commonErrors = {
  401: { description: 'Missing, invalid or expired access token', content: errorContent },
  500: {
    description: 'Unexpected server error, including a missing database',
    content: errorContent,
  },
}

/** The error of a route that validates a query, a path value or a body. */
export const inputErrors = {
  400: {
    description: 'Invalid request (validation_failed) or malformed JSON (bad_request)',
    content: errorContent,
  },
}

/** The errors of a route with a JSON body. */
export const bodyErrors = {
  413: { description: 'Request body over 1 MiB', content: errorContent },
  415: { description: 'Request body that is not JSON (bad_request)', content: errorContent },
}
