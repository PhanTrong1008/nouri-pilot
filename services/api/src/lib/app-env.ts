import type { RequestIdVariables } from 'hono/request-id'

/** Hono context variables. createApp registers requestId() before every route and handler. */
export type AppEnv = { Variables: RequestIdVariables }
