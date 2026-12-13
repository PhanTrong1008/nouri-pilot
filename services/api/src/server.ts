/**
 * Bun entry point: validates the environment, serves the app and drains in-flight requests on
 * SIGINT/SIGTERM. Bun loads .env* from the working directory (services/api) before this runs.
 */
import { createApp, MAX_BODY_BYTES } from './app'
import { type AppConfig, loadConfig } from './config/env'
import { createLogger } from './lib/logger'

const logger = createLogger()
const config = loadConfigOrExit()
const app = createApp({ config, logger })

const server = Bun.serve({
  port: config.port,
  fetch: app.fetch,
  // Seconds. Bun's 10 s default also closes connections whose handler has not responded yet, which
  // would cut off AI calls before AI_SERVICE_TIMEOUT_MS (at most 120 s). Bun caps this at 255.
  idleTimeout: Math.ceil(config.aiServiceTimeoutMs / 1000) + 5,
  // Hard cap (Bun's default is 128 MiB). Bun answers a larger body itself with a bare 413, before the
  // app runs: no envelope, request id or access log. The 1 MiB of headroom over the app's limit lets
  // ordinary oversized requests reach bodyLimit and get the payload_too_large envelope.
  maxRequestBodySize: MAX_BODY_BYTES + 1024 * 1024,
})
logger.info('server_started', { url: server.url.href })

async function shutdown(signal: NodeJS.Signals): Promise<void> {
  // No longer accepting connections; in-flight requests finish first.
  logger.info('server_stopping', { signal })
  await server.stop()
  process.exit(0)
}
// once: a second Ctrl+C falls back to the default handler and exits immediately.
process.once('SIGINT', shutdown)
process.once('SIGTERM', shutdown)

function loadConfigOrExit(): AppConfig {
  try {
    return loadConfig(process.env)
  } catch (error) {
    // The message names each invalid variable and its issue, never a value.
    logger.error('config_invalid', { message: error instanceof Error ? error.message : error })
    process.exit(1)
  }
}
