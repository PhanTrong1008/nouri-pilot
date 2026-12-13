/**
 * `bun run smoke` (or `just smoke`): probes the RUNNING web app, API and AI service, then the
 * authenticated API-to-AI call through the API's typed client (imported from services/api, so the
 * smoke exercises the same code the API runs). The root script passes --env-file=services/api/.env.
 * Prints one PASS/FAIL line per check and exits 1 if any check fails.
 */
import { randomBytes, randomUUID } from 'node:crypto'
import { HealthResponseSchema } from '@nouri-pilot/contracts'
import { loadConfig } from '../services/api/src/config/env'
import { AppError } from '../services/api/src/lib/errors'
import { createAiClient } from '../services/api/src/modules/ai/client'

const TIMEOUT_MS = 5_000

const config = loadConfigOrExit()
const apiUrl = `http://localhost:${config.port}`
const aiClient = (serviceToken: string) =>
  createAiClient({
    baseUrl: config.aiServiceUrl,
    serviceToken,
    timeoutMs: config.aiServiceTimeoutMs,
  })

let failed = false
let refused = false

await check(`web app ${config.webUrl}`, () => get(config.webUrl))
await check(`API health ${apiUrl}/api/v1/health`, async () => {
  HealthResponseSchema.parse(await (await get(`${apiUrl}/api/v1/health`)).json())
})
await check('API OpenAPI document /api/v1/openapi.json', async () => {
  const response = await get(`${apiUrl}/api/v1/openapi.json`)
  const { openapi } = (await response.json()) as { openapi?: unknown }
  if (openapi !== '3.1.0') throw new Error(`unexpected openapi version ${String(openapi)}`)
})
await check('API docs /api/v1/docs', async () => {
  const type = (await get(`${apiUrl}/api/v1/docs`)).headers.get('Content-Type') ?? ''
  if (!type.includes('text/html')) throw new Error(`unexpected Content-Type ${type}`)
})
await check(`AI health ${config.aiServiceUrl}/health`, () => get(`${config.aiServiceUrl}/health`))
await check('AI status with the service token', async () => {
  const status = await aiClient(config.aiServiceToken).getStatus({
    requestId: `smoke-${randomUUID()}`,
  })
  return `environment=${status.environment}, llm_configured=${status.llm_configured} (whether OPENAI_API_KEY and OPENAI_MODEL are set; never verified against OpenAI)`
})
await check('AI rejects a wrong service token', async () => {
  const error = await aiClient(randomBytes(32).toString('base64url'))
    .getStatus()
    .then(
      () => new Error('a random token was accepted'),
      (caught: unknown) => caught,
    )
  if (!(error instanceof AppError && error.code === 'ai_service_error')) throw error
  return 'ai_service_error'
})

if (refused) console.log('\nA connection was refused: start everything with `just dev`.')
process.exit(failed ? 1 : 0)

async function check(name: string, run: () => Promise<unknown>): Promise<void> {
  try {
    const detail = await run()
    console.log(`PASS ${name}${typeof detail === 'string' ? `: ${detail}` : ''}`)
  } catch (error) {
    failed = true
    refused ||= isConnectionRefused(error)
    console.log(`FAIL ${name}: ${describeError(error)}`)
  }
}

async function get(url: string): Promise<Response> {
  const response = await fetch(url, { signal: AbortSignal.timeout(TIMEOUT_MS) })
  if (!response.ok) throw new Error(`HTTP ${response.status}`)
  return response
}

function isConnectionRefused(error: unknown): boolean {
  if (!(error instanceof Error)) return false
  return ('code' in error && error.code === 'ECONNREFUSED') || isConnectionRefused(error.cause)
}

/** The error's message plus its cause; AI client errors never contain the service token. */
function describeError(error: unknown): string {
  if (!(error instanceof Error)) return String(error)
  const cause = error.cause instanceof Error ? ` (${error.cause.message})` : ''
  return error instanceof AppError
    ? `${error.code}: ${error.message}${cause}`
    : `${error.message}${cause}`
}

function loadConfigOrExit() {
  try {
    return loadConfig(process.env)
  } catch (error) {
    console.error(error instanceof Error ? error.message : error)
    console.error('Run `just setup` to create services/api/.env.')
    process.exit(1)
  }
}
