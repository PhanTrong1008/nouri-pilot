/**
 * The food search route, as the API runs without a provider set up or with injected searches:
 * authentication first, then validation, then the answer. No test calls a provider: adapters get a
 * fake fetch, and the global fetch is mocked wherever the route could reach it. The fakes' foods
 * copy FDC record 2709215, "Apple, raw" (public domain, CC0), and Open Food Facts product
 * 5449000054227, Coca-Cola (ODbL).
 */
import { ApiErrorSchema, FoodSearchResponseSchema } from '@nouri-pilot/contracts'
import type { FoodProvider, NormalizedFood } from '@nouri-pilot/nutrition'
import { describe, expect, it, vi } from 'vitest'
import { createApp } from '../app'
import { loadConfig } from '../config/env'
import { providerUnavailable } from '../lib/food-provider'
import { createLogger } from '../lib/logger'
import offFixture from '../modules/open-food-facts/search.fixture.json' with { type: 'json' }
import { createUsdaSearch } from '../modules/usda/search'
import usdaFixture from '../modules/usda/search.fixture.json' with { type: 'json' }

const USER_ID = '0b5c3f9e-6a1d-4c2b-9e8f-7a6d5c4b3a21'
const env = {
  NODE_ENV: 'test',
  WEB_URL: 'http://localhost:3000',
  AI_SERVICE_URL: 'http://127.0.0.1:8000',
  AI_SERVICE_TOKEN: 'fixture-service-token-0123456789abcdef',
  SUPABASE_URL: 'http://127.0.0.1:54321',
}
const signedIn = { Authorization: 'Bearer valid' }

/** A provider's record: a full NormalizedFood, with fields the route must not send. */
const apple: NormalizedFood = {
  source: 'usda',
  externalId: '2709215',
  name: 'Apple, raw',
  category: 'fruit',
  brand: null,
  imageUrl: null,
  preparation: null,
  serving: null,
  basis: { amount: 100, unit: 'g' },
  reference: { amount: 100, unit: 'g' },
  nutrients: { energyKcal: 61, proteinG: 0.17, carbohydrateG: 14.8, fatG: 0.15 },
}
const cocaCola: NormalizedFood = {
  source: 'open_food_facts',
  externalId: '5449000054227',
  name: 'Coca-Cola Original Taste',
  category: null,
  brand: 'Coca-Cola',
  imageUrl:
    'https://images.openfoodfacts.org/images/products/544/900/005/4227/front_en.563.200.jpg',
  preparation: null,
  serving: null,
  basis: { amount: 100, unit: 'ml' },
  reference: { amount: 100, unit: 'ml' },
  nutrients: { energyKcal: 42, proteinG: 0, carbohydrateG: 10.6, fatG: 0 },
}

/** The whole app, logging into `lines`. Without `foodSearches`, config builds them, as in server.ts. */
function appWith(foodSearches?: FoodProvider['search'][], config = loadConfig(env)) {
  const lines: string[] = []
  const app = createApp({
    config,
    logger: createLogger((_level, line) => lines.push(line)),
    verifyAccessToken: async (token) =>
      token === 'valid' ? { id: USER_ID, email: null } : undefined,
    foodSearches,
  })
  return { app, lines }
}

/** The log lines of one event, parsed. */
const events = (lines: string[], event: string) =>
  lines.map((line) => JSON.parse(line)).filter((line) => line.event === event)
const failures = (lines: string[]) => events(lines, 'request_failed')

async function expectError(res: Response, status: number, code: string, message?: string) {
  expect(res.status).toBe(status)
  expect(ApiErrorSchema.parse(await res.json()).error).toEqual({
    code,
    message: message ?? expect.any(String),
    requestId: res.headers.get('X-Request-Id'),
  })
}

describe('without a token', () => {
  const { app } = appWith()

  it.each([
    '/api/v1/foods/search?query=apple',
    '/api/v1/foods/search', // no query
  ])('GET %s is a 401 before any validation', async (path) => {
    const res = await app.request(path)

    expect(res.headers.get('WWW-Authenticate')).toBe('Bearer')
    await expectError(res, 401, 'unauthorized', 'Sign in to continue')
  })
})

describe('the query', () => {
  const { app } = appWith()

  it.each([
    ['no query', ''],
    ['one character', '?query=a'],
    ['one character after trimming', '?query=%20%20a%20%20'],
    ['201 characters', `?query=${'a'.repeat(201)}`],
  ])('%s is a 400 validation_failed', async (_case, search) => {
    const res = await app.request(`/api/v1/foods/search${search}`, { headers: signedIn })

    await expectError(res, 400, 'validation_failed', 'Invalid request query')
  })

  it('200 characters are accepted', async () => {
    const res = await app.request(`/api/v1/foods/search?query=${'a'.repeat(200)}`, {
      headers: signedIn,
    })

    expect(res.status).toBe(200)
  })
})

it('without a provider set up it answers configured: false and calls nothing', async () => {
  const fetch = vi.spyOn(globalThis, 'fetch').mockRejectedValue(new Error('no network in tests'))
  const { app, lines } = appWith()

  const res = await app.request('/api/v1/foods/search?query=apple', { headers: signedIn })

  expect(res.status).toBe(200)
  expect(await res.json()).toEqual({ configured: false, foods: [] })
  expect(fetch).not.toHaveBeenCalled()
  expect(failures(lines)).toEqual([])
})

/** The contract's fields of a provider's record, the only ones the route may send. */
function sent({
  source,
  externalId,
  name,
  category,
  brand,
  imageUrl,
  basis,
  nutrients,
}: NormalizedFood) {
  return { source, externalId, name, category, brand, imageUrl, basis, nutrients }
}

it('answers with the contract fields only, and passes each search no abort signal', async () => {
  const usda = vi.fn<FoodProvider['search']>(async () => [apple])
  const openFoodFacts = vi.fn<FoodProvider['search']>(async () => [cocaCola])
  const { app } = appWith([usda, openFoodFacts])

  const res = await app.request('/api/v1/foods/search?query=%20apple%20', { headers: signedIn })

  expect(res.status).toBe(200)
  // The raw body: FoodSearchResponseSchema is not strict, so parsing would drop extra keys.
  const body = await res.json()
  expect(FoodSearchResponseSchema.parse(body)).toEqual(body)
  // The searches' order, whichever answers first.
  expect(body).toStrictEqual({ configured: true, foods: [sent(apple), sent(cocaCola)] })
  // Exactly these arguments: trimmed text, the contract's limit, and a context without a signal.
  for (const search of [usda, openFoodFacts]) {
    expect(search.mock.calls).toStrictEqual([[{ text: 'apple', limit: 10 }, { userId: USER_ID }]])
  }
})

it('lists the searches in order, whichever answers first', async () => {
  const slow = async () => {
    await new Promise((resolve) => setTimeout(resolve, 20))
    return [apple]
  }
  const { app } = appWith([slow, async () => [cocaCola]])

  const res = await app.request('/api/v1/foods/search?query=apple', { headers: signedIn })

  expect(await res.json()).toMatchObject({
    foods: [{ externalId: '2709215' }, { externalId: '5449000054227' }],
  })
})

it("one failing provider leaves the other's foods, and its failure is logged without the text", async () => {
  const { app, lines } = appWith([
    async () => {
      throw providerUnavailable('Open Food Facts responded with HTTP 503')
    },
    async () => [apple],
  ])

  const res = await app.request('/api/v1/foods/search?query=secret%20lentils', {
    headers: signedIn,
  })

  expect(res.status).toBe(200)
  expect(await res.json()).toStrictEqual({ configured: true, foods: [sent(apple)] })
  expect(failures(lines)).toEqual([])
  expect(events(lines, 'food_provider_failed')).toMatchObject([
    {
      level: 'error',
      requestId: res.headers.get('X-Request-Id'),
      error: { cause: { message: 'Open Food Facts responded with HTTP 503' } },
    },
  ])
  for (const line of lines) expect(line).not.toContain('lentils')
})

it('a failing USDA is a 503 logged with its status, never the search text or key', async () => {
  const { app, lines } = appWith([
    createUsdaSearch({
      apiKey: 'fixture-usda-key',
      fetch: async () => new Response('oops', { status: 500 }),
    }),
  ])

  const res = await app.request('/api/v1/foods/search?query=secret%20lentils', {
    headers: signedIn,
  })

  await expectError(res, 503, 'food_provider_unavailable', 'Food search is unavailable right now')
  expect(failures(lines)).toMatchObject([
    {
      code: 'food_provider_unavailable',
      error: { cause: { message: 'USDA responded with HTTP 500' } },
    },
  ])
  expect(lines.length).toBeGreaterThan(1) // the access line too
  for (const line of lines) {
    expect(line).not.toContain('lentils')
    expect(line).not.toContain('fixture-usda-key')
  }
})

it('every provider failing is a 503, with each failure logged once', async () => {
  const { app, lines } = appWith([
    async () => {
      throw providerUnavailable('USDA responded with HTTP 500')
    },
    async () => {
      throw providerUnavailable('Open Food Facts responded with HTTP 503')
    },
  ])

  const res = await app.request('/api/v1/foods/search?query=apple', { headers: signedIn })

  await expectError(res, 503, 'food_provider_unavailable', 'Food search is unavailable right now')
  expect(failures(lines)).toMatchObject([
    { error: { cause: { message: 'USDA responded with HTTP 500' } } },
  ])
  expect(events(lines, 'food_provider_failed')).toMatchObject([
    { error: { cause: { message: 'Open Food Facts responded with HTTP 503' } } },
  ])
})

it('with USDA_API_KEY set, the app searches USDA with that key', async () => {
  const fetch = vi
    .spyOn(globalThis, 'fetch')
    .mockImplementation(async () => Response.json({ foods: [] }))
  const { app } = appWith(undefined, loadConfig({ ...env, USDA_API_KEY: 'fixture-usda-key' }))

  const res = await app.request('/api/v1/foods/search?query=apple', { headers: signedIn })

  expect(await res.json()).toEqual({ configured: true, foods: [] })
  expect(fetch).toHaveBeenCalledTimes(1)
  const request = fetch.mock.calls[0]?.[0]
  expect(request instanceof Request && request.headers.get('X-Api-Key')).toBe('fixture-usda-key')
})

it('with OPEN_FOOD_FACTS_CONTACT set too, it searches both and lists USDA first', async () => {
  const fetch = vi.spyOn(globalThis, 'fetch').mockImplementation(async (input) => {
    const { hostname } = new URL(input instanceof Request ? input.url : String(input))
    return Response.json(hostname === 'api.nal.usda.gov' ? usdaFixture : offFixture)
  })
  const { app } = appWith(
    undefined,
    loadConfig({
      ...env,
      USDA_API_KEY: 'fixture-usda-key',
      OPEN_FOOD_FACTS_CONTACT: 'a@example.com',
    }),
  )

  const res = await app.request('/api/v1/foods/search?query=chicken', { headers: signedIn })

  const body = FoodSearchResponseSchema.parse(await res.json())
  expect(body.foods.map(({ source, externalId }) => `${source} ${externalId}`)).toEqual([
    'usda 2705964',
    'usda 2646170',
    'open_food_facts 8901764012914',
    'open_food_facts 5449000054227',
  ])
  const agents = fetch.mock.calls.map(([input]) =>
    input instanceof Request ? input.headers.get('User-Agent') : null,
  )
  expect(agents).toContain('NouriPilot/0.1 (a@example.com)')
})

it('the OpenAPI document lists searchFoods behind supabaseAuth', async () => {
  const doc = (await (await appWith().app.request('/api/v1/openapi.json')).json()) as {
    components: { schemas: Record<string, unknown> }
  }

  expect(doc).toMatchObject({
    paths: {
      '/api/v1/foods/search': {
        get: {
          operationId: 'searchFoods',
          tags: ['Foods'],
          security: [{ supabaseAuth: [] }],
          responses: { 503: expect.any(Object) },
        },
      },
    },
  })
  expect(Object.keys(doc.components.schemas)).toEqual(
    expect.arrayContaining(['FoodSearchResult', 'FoodSearchResponse']),
  )
})
