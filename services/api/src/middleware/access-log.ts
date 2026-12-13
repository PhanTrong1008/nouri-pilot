import type { MiddlewareHandler } from 'hono'
import { routePath } from 'hono/route'
import type { AppEnv } from '../lib/app-env'
import type { Logger } from '../lib/logger'

/**
 * One `request` line per request: requestId, method, route, status and durationMs; level error for
 * 5xx. `route` is the matched route pattern (such as /items/:id), never the URL, so path parameters
 * and query strings stay out of logs. Bodies and headers are never read.
 */
export function accessLog(logger: Logger): MiddlewareHandler<AppEnv> {
  return async (c, next) => {
    const start = performance.now()
    await next()
    const { status } = c.res
    const fields = {
      requestId: c.get('requestId'),
      method: c.req.method,
      // After next() this is the route that answered; a 404 reports the last middleware pattern.
      route: routePath(c),
      status,
      durationMs: Math.round(performance.now() - start),
    }
    if (status >= 500) logger.error('request', fields)
    else logger.info('request', fields)
  }
}
