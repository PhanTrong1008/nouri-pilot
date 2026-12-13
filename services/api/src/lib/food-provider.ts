/**
 * What the food search adapters (modules/usda, modules/open-food-facts) share: the text they send,
 * and one request under a timeout with one public error.
 * - Every failure is food_provider_unavailable (503): the web shows one message whatever failed.
 *   `cause` names the failure for the server log. It never holds a key, the search text or an
 *   upstream body. A caller's abort is rethrown unchanged.
 * - No retries. modules/ai/client.ts times its calls the same way, but maps failures to its own
 *   codes (502, 503 and 504), so it keeps its own helper.
 */
import { AppError } from './errors'

/**
 * Under Bun's shortest idleTimeout (6 s, server.ts), so the browser gets the 503 envelope, not a
 * dropped connection. The providers are called side by side, so this bounds the whole search.
 * Searches took about 1 s (USDA) and 0.5 s (Open Food Facts) when measured.
 */
export const PROVIDER_TIMEOUT_MS = 5_000

export interface ProviderRequest {
  /** Names the provider in causes, such as "USDA". */
  provider: string
  send: (request: Request) => Promise<Response>
  /** Covers the call and reading the body. */
  timeoutMs: number
  /** The caller's signal, from FoodProviderContext. */
  signal: AbortSignal | undefined
  /** The cause for a non-2xx status: only the status is kept, never the body. */
  statusCause: (status: number) => string
}

/**
 * Sends the request `build` makes with the signal to use, and returns its parsed JSON body, or
 * undefined when the body is not JSON.
 */
export async function fetchProviderJson(
  build: (signal: AbortSignal) => Request,
  { provider, send, timeoutMs, signal, statusCause }: ProviderRequest,
): Promise<unknown> {
  const timeout = AbortSignal.timeout(timeoutMs)
  try {
    const response = await send(build(signal ? AbortSignal.any([signal, timeout]) : timeout))
    if (!response.ok) {
      await response.body?.cancel()
      throw providerUnavailable(statusCause(response.status))
    }
    // Read here, so the timeout covers the body too.
    return parseJson(await response.text())
  } catch (error) {
    // Classified by WHICH signal aborted: error names differ between Bun, Node and browsers.
    if (signal?.aborted || error instanceof AppError) throw error
    if (timeout.aborted)
      throw providerUnavailable(`${provider} did not answer within ${timeoutMs} ms`)
    // A network TypeError. Its message holds no secret: Node says "fetch failed" and Bun
    // "ECONNREFUSED: Unable to connect…"; neither names a key or the search text.
    throw providerUnavailable(error)
  }
}

export const providerUnavailable = (cause: unknown) =>
  new AppError('food_provider_unavailable', 503, 'Food search is unavailable right now', {
    cause: typeof cause === 'string' ? new Error(cause) : cause,
  })

/**
 * The text a provider is sent. Both read Lucene-style syntax, where `" + - * ( ) : ~ ^ [ ] { } ! / \`
 * are operators and an unmatched parenthesis or quote fails the whole search; `'`, `,`, `.` and
 * `%` are kept for "ben & jerry's" and "2% milk". Lowercase because uppercase AND, OR and NOT are
 * operators, and a trailing one can fail the search; lowercase words never are, and matching
 * ignores case.
 */
export function searchText(text: string): string {
  return text
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\s',.%]/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim()
}

/**
 * undefined when the body is not JSON. The SyntaxError is dropped: V8 puts a snippet of the body in
 * its message.
 */
function parseJson(text: string): unknown {
  try {
    return JSON.parse(text)
  } catch {
    return undefined
  }
}
