/**
 * JSON logger: one line per event, `{ level, time, event, ...fields }`. This file is the only console
 * sink in services/api (Biome's noConsole allows it alone). Everything else receives a Logger, so
 * tests inject a sink that captures or drops lines.
 *
 * Fields must never carry request or response bodies, headers, tokens or personal data.
 */
type Level = 'info' | 'error'
type LogSink = (level: Level, line: string) => void
export type Logger = ReturnType<typeof createLogger>

export function createLogger(sink: LogSink = writeToConsole) {
  const log =
    (level: Level) =>
    (event: string, fields?: Record<string, unknown>): void => {
      const time = new Date().toISOString()
      let line: string
      try {
        line = JSON.stringify({ level, time, event, ...fields }, withErrors)
      } catch {
        // A cycle or a BigInt in a field must not make logging throw, least of all in the error handler.
        line = JSON.stringify({ level, time, event, logError: 'fields could not be serialized' })
      }
      sink(level, line)
    }
  return { info: log('info'), error: log('error') }
}

function writeToConsole(level: Level, line: string): void {
  if (level === 'error') console.error(line)
  else console.log(line)
}

/** JSON.stringify drops an Error's message, stack and cause (they are not enumerable). */
function withErrors(_key: string, value: unknown): unknown {
  if (!(value instanceof Error)) return value
  // Drizzle's DrizzleQueryError embeds every bound parameter (user data such as meal text) in its
  // message and stack. Keep the SQL and the driver's cause (which carries the call site); drop the rest.
  if ('query' in value && 'params' in value) {
    return { name: 'DrizzleQueryError', query: value.query, cause: value.cause }
  }
  return { name: value.name, message: value.message, stack: value.stack, cause: value.cause }
}
