/**
 * Recorded from FoodData Central on 2026-12-06 with USDA's public demo key, which is not stored:
 * the POST for "chicken breast" (requireAllWords, three data types, pageSize 10), with `foods`
 * trimmed to two verbatim hits. Public domain (CC0). It tests our request, validation and mapping,
 * not FDC's live behavior.
 */
import { expect, test, vi } from 'vitest'
import { AppError } from '../../lib/errors'
import { createUsdaSearch } from './search'
import fixture from './search.fixture.json' with { type: 'json' }

// Recorded from FDC on 2026-12-06 for the query "zzqxvw": the whole zero-hit body, verbatim.
const ZERO_HITS =
  '{"totalHits":0,"currentPage":1,"totalPages":0,"pageList":[],"foodSearchCriteria":{"dataType":["Foundation","SR Legacy","Survey (FNDDS)"],"query":"zzqxvw","generalSearchInput":"zzqxvw","pageNumber":1,"numberOfResultsPerPage":50,"pageSize":10,"requireAllWords":true,"foodTypes":["Foundation","SR Legacy","Survey (FNDDS)"]},"foods":[],"aggregations":{"dataType":{},"nutrients":{}}}'

const apiKey = 'fixture-usda-key'
const context = { userId: '0b5c3f9e-6a1d-4c2b-9e8f-7a6d5c4b3a21' }
/** The text every failing search sends: no error message may repeat it. */
const SEARCH_TEXT = 'secret lentils'
const UNAVAILABLE = 'Food search is unavailable right now'

function searchWith(fetch: (request: Request) => Promise<Response>, timeoutMs?: number) {
  return createUsdaSearch({ apiKey, fetch, timeoutMs })
}

// Held the way a real network stack holds in-flight requests. Node's Request forwards aborts
// through a WeakRef, so an unreferenced fake request can be garbage-collected and never abort.
const inFlight = new Set<Request>()

/** A fetch that never answers and, like a real one, rejects with the abort reason. */
function neverResponds(request: Request): Promise<Response> {
  return new Promise((_resolve, reject) => {
    request.signal.throwIfAborted()
    inFlight.add(request)
    request.signal.addEventListener(
      'abort',
      () => {
        inFlight.delete(request)
        reject(request.signal.reason)
      },
      { once: true },
    )
  })
}

/** The error's message, then every message down its cause chain. */
function messages(error: unknown): string[] {
  return error instanceof Error ? [error.message, ...messages(error.cause)] : []
}

/**
 * Runs a search that must fail and returns its error, after checking the rule every failure keeps:
 * no message in the cause chain holds the key or the search text.
 */
async function failure(fetch: (request: Request) => Promise<Response>, timeoutMs?: number) {
  const error = await searchWith(fetch, timeoutMs)({ text: SEARCH_TEXT, limit: 10 }, context).catch(
    (caught: unknown) => caught,
  )

  expect(error).toBeInstanceOf(AppError)
  expect(error).toMatchObject({ code: 'food_provider_unavailable', status: 503 })
  for (const message of messages(error)) {
    expect(message).not.toContain(apiKey)
    expect(message).not.toContain(SEARCH_TEXT)
  }
  return error
}

test('one POST with the key in a header and the search in the body, never in the URL', async () => {
  const fetch = vi.fn(async (_request: Request) => Response.json(fixture))

  await searchWith(fetch)({ text: 'chicken breast', limit: 10 }, context)

  expect(fetch).toHaveBeenCalledTimes(1)
  const request = fetch.mock.calls[0]?.[0] ?? expect.unreachable('fetch was called')
  expect(request.method).toBe('POST')
  expect(request.url).toBe('https://api.nal.usda.gov/fdc/v1/foods/search')
  expect(new URL(request.url).search).toBe('')
  expect(request.headers.get('X-Api-Key')).toBe('fixture-usda-key')
  expect(request.headers.get('Content-Type')).toBe('application/json')
  expect(request.headers.get('Accept')).toBe('application/json')
  expect(await request.json()).toEqual({
    query: 'chicken breast',
    dataType: ['Foundation', 'SR Legacy', 'Survey (FNDDS)'],
    pageSize: 10,
    requireAllWords: true,
  })
})

test('the recorded response maps to foods per 100 g, in USDA order', async () => {
  const foods = await searchWith(async () => Response.json(fixture))(
    { text: 'chicken breast', limit: 10 },
    context,
  )

  const per100g = { source: 'usda', basis: { amount: 100, unit: 'g' } }
  expect(foods).toMatchObject([
    {
      ...per100g,
      externalId: '2705964',
      name: 'Chicken breast, rotisserie, skin not eaten',
      // Survey: food code 24122171.
      category: 'poultry',
      nutrients: { energyKcal: 144, proteinG: 28.04, carbohydrateG: 0, fatG: 3.57 },
    },
    {
      ...per100g,
      externalId: '2646170',
      name: 'Chicken, breast, boneless, skinless, raw',
      // Foundation: "Poultry Products".
      category: 'poultry',
      nutrients: { energyKcal: 112, proteinG: 22.5, carbohydrateG: 0, fatG: 1.93 },
    },
  ])
})

test('zero hits is an empty list, not an error', async () => {
  const search = searchWith(async () => new Response(ZERO_HITS))

  await expect(search({ text: 'zzqxvw', limit: 10 }, context)).resolves.toEqual([])
})

test.each([
  ['"chicken" +breast (raw)', 'chicken breast raw'],
  ['chicken AND', 'chicken and'],
  ['Apple, RAW', 'apple, raw'],
  ['2% milk', '2% milk'],
])('the text %j is sent as %j', async (text, query) => {
  const fetch = vi.fn(async (_request: Request) => new Response(ZERO_HITS))

  await searchWith(fetch)({ text, limit: 10 }, context)

  const request = fetch.mock.calls[0]?.[0] ?? expect.unreachable('fetch was called')
  expect(await request.json()).toMatchObject({ query })
})

test.each(['()', '+-'])('the text %j finds nothing without calling USDA', async (text) => {
  const fetch = vi.fn(async (_request: Request) => new Response(ZERO_HITS))

  await expect(searchWith(fetch)({ text, limit: 10 }, context)).resolves.toEqual([])
  expect(fetch).not.toHaveBeenCalled()
})

test('a hit that cannot be read is skipped, and none readable is a failure', async () => {
  const recorded = fixture.foods[0] ?? expect.unreachable('the fixture has hits')
  const branded = { ...recorded, dataType: 'Branded' }
  const { fdcId: _fdcId, ...withoutFdcId } = recorded

  const foods = await searchWith(async () =>
    Response.json({ foods: [branded, recorded, withoutFdcId] }),
  )({ text: 'chicken breast', limit: 10 }, context)
  expect(foods.map((food) => food.externalId)).toEqual(['2705964'])

  const error = await failure(async () => Response.json({ foods: [branded, withoutFdcId] }))
  expect(messages(error)).toEqual([UNAVAILABLE, 'none of 2 USDA hits could be read'])
})

test('a group in an unexpected shape drops the group, never the food', async () => {
  const recorded = fixture.foods[0] ?? expect.unreachable('the fixture has hits')
  const odd = { ...recorded, foodCode: String(recorded.foodCode), foodCategory: 2202 }

  const foods = await searchWith(async () => Response.json({ foods: [odd] }))(
    { text: 'chicken breast', limit: 10 },
    context,
  )

  expect(foods).toMatchObject([{ externalId: '2705964', category: null }])
})

test.each([
  [403, 'USDA rejected the key (HTTP 403): check USDA_API_KEY'],
  [429, 'USDA rate limit reached (HTTP 429): the key is blocked for up to an hour'],
  [500, 'USDA responded with HTTP 500'],
  [400, 'USDA responded with HTTP 400'],
])('an upstream %i keeps only the status: %s', async (status, cause) => {
  const upstream = '{"error":{"code":"UPSTREAM_DETAIL","message":"secret lentils"}}'

  const error = await failure(async () => new Response(upstream, { status }))

  expect(messages(error)).toEqual([UNAVAILABLE, cause])
})

test.each([403, 429, 500])('an upstream %i is one call: never retried', async (status) => {
  const fetch = vi.fn(async (_request: Request) => new Response('{}', { status }))

  await failure(fetch)

  expect(fetch).toHaveBeenCalledTimes(1)
})

test.each(['<html>', '{}'])('a 2xx body %j is not readable', async (body) => {
  const error = await failure(async () => new Response(body))

  expect(messages(error)).toEqual([UNAVAILABLE, 'USDA search response was not readable'])
})

test('no answer within the timeout is a failure, and the request is aborted', async () => {
  const error = await failure(neverResponds, 20)

  expect(messages(error)).toEqual([UNAVAILABLE, 'USDA did not answer within 20 ms'])
  expect(inFlight.size).toBe(0)
})

test('a body that stalls after the headers is a timeout too', async () => {
  // Headers at once, then no byte; like a real body, it errors when the request aborts.
  async function stalledBody(request: Request): Promise<Response> {
    inFlight.add(request)
    const body = new ReadableStream<Uint8Array>({
      start(controller) {
        request.signal.addEventListener(
          'abort',
          () => {
            inFlight.delete(request)
            controller.error(request.signal.reason)
          },
          { once: true },
        )
      },
    })
    return new Response(body)
  }

  const error = await failure(stalledBody, 20)

  expect(messages(error)).toEqual([UNAVAILABLE, 'USDA did not answer within 20 ms'])
  expect(inFlight.size).toBe(0)
})

test('a network failure keeps its TypeError as the cause', async () => {
  const refused = new TypeError('fetch failed')

  const error = await failure(async () => {
    throw refused
  })

  expect((error as AppError).cause).toBe(refused)
})

test('a network failure is one call: never retried', async () => {
  const fetch = vi.fn(async (_request: Request): Promise<Response> => {
    throw new TypeError('fetch failed')
  })

  await failure(fetch)

  expect(fetch).toHaveBeenCalledTimes(1)
})

test('a caller abort is rethrown unchanged', async () => {
  const controller = new AbortController()
  const reason = new Error('the caller gave up')

  const pending = searchWith(neverResponds)(
    { text: 'chicken breast', limit: 10 },
    { ...context, signal: controller.signal },
  )
  controller.abort(reason)

  await expect(pending).rejects.toBe(reason)
})
