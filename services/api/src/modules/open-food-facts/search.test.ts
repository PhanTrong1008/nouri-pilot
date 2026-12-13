/**
 * Recorded from search-a-licious (search.openfoodfacts.org) on 2026-12-09: the POST this adapter
 * sends for "coca cola", with `hits` trimmed to three verbatim hits. Open Food Facts data is ODbL,
 * its contents DbCL. It tests our request, validation and mapping, not Open Food Facts' live
 * behavior. The failures this adapter shares with USDA's (timeouts, network errors, aborts) are
 * tested in modules/usda/search.test.ts; here, once each where the wording is this provider's.
 */
import { expect, test, vi } from 'vitest'
import { createOpenFoodFactsSearch } from './search'
import fixture from './search.fixture.json' with { type: 'json' }

// Recorded on 2026-12-09 for the query "zzqxvw": the whole zero-hit body, verbatim.
const ZERO_HITS =
  '{"hits":[],"aggregations":null,"facets":{},"charts":{},"page":1,"page_size":10,"page_count":0,"debug":null,"took":4,"timed_out":false,"count":0,"is_count_exact":true,"warnings":null}'

const contact = 'nouri-pilot@example.com'
const context = { userId: '0b5c3f9e-6a1d-4c2b-9e8f-7a6d5c4b3a21' }
/** The text every failing search sends: no error message may repeat it. */
const SEARCH_TEXT = 'secret lentils'
const UNAVAILABLE = 'Food search is unavailable right now'

function searchWith(fetch: (request: Request) => Promise<Response>, timeoutMs?: number) {
  return createOpenFoodFactsSearch({ contact, fetch, timeoutMs })
}

/** The error's message, then every message down its cause chain. */
function messages(error: unknown): string[] {
  return error instanceof Error ? [error.message, ...messages(error.cause)] : []
}

/** Runs a search that must fail, checks no message holds the search text, and returns the error. */
async function failure(fetch: (request: Request) => Promise<Response>, timeoutMs?: number) {
  const error = await searchWith(fetch, timeoutMs)({ text: SEARCH_TEXT, limit: 10 }, context).catch(
    (caught: unknown) => caught,
  )

  expect(error).toMatchObject({ code: 'food_provider_unavailable', status: 503 })
  for (const message of messages(error)) expect(message).not.toContain(SEARCH_TEXT)
  return error
}

test('one POST naming the app and its contact, with the search in the body, never in the URL', async () => {
  const fetch = vi.fn(async (_request: Request) => Response.json(fixture))

  await searchWith(fetch)({ text: 'coca cola', limit: 10 }, context)

  expect(fetch).toHaveBeenCalledTimes(1)
  const request = fetch.mock.calls[0]?.[0] ?? expect.unreachable('fetch was called')
  expect(request.method).toBe('POST')
  expect(request.url).toBe('https://search.openfoodfacts.org/search')
  expect(new URL(request.url).search).toBe('')
  expect(request.headers.get('User-Agent')).toBe('NouriPilot/0.1 (nouri-pilot@example.com)')
  expect(request.headers.get('Content-Type')).toBe('application/json')
  expect(request.headers.get('Accept')).toBe('application/json')
  expect(await request.json()).toEqual({
    q: 'coca cola',
    langs: ['en'],
    page_size: 10,
    fields: [
      'code',
      'product_name',
      'product_name_en',
      'generic_name',
      'generic_name_en',
      'brands',
      'nutrition_data_per',
      'product_quantity_unit',
      'serving_quantity_unit',
      'nutriments',
      'image_front_small_url',
    ],
  })
})

test('the recorded response maps to products in search order, leaving out one without energy', async () => {
  const foods = await searchWith(async () => Response.json(fixture))(
    { text: 'coca cola', limit: 10 },
    context,
  )

  const product = { source: 'open_food_facts', category: null, basis: { amount: 100, unit: 'ml' } }
  expect(foods).toMatchObject([
    // 6954767410494 has no nutrients. This one says per 100 ml.
    {
      ...product,
      externalId: '8901764012914',
      name: 'Coca-Cola',
      brand: 'The Coca-Cola Company',
      imageUrl:
        'https://images.openfoodfacts.org/images/products/890/176/401/2914/front_en.29.200.jpg',
      nutrients: { energyKcal: 44, proteinG: 0, carbohydrateG: 10.9, fatG: 0 },
    },
    // Entered per 100 g, but sold and served in ml.
    {
      ...product,
      externalId: '5449000054227',
      name: 'Coca-Cola Original Taste',
      brand: 'Coca-Cola',
      imageUrl:
        'https://images.openfoodfacts.org/images/products/544/900/005/4227/front_en.563.200.jpg',
      nutrients: { energyKcal: 42, proteinG: 0, carbohydrateG: 10.6, fatG: 0 },
    },
  ])
})

test('zero hits is an empty list, not an error', async () => {
  const search = searchWith(async () => new Response(ZERO_HITS))

  await expect(search({ text: 'zzqxvw', limit: 10 }, context)).resolves.toEqual([])
})

test.each([
  // Recorded on 2026-12-09: this text as sent failed search with HTTP 400.
  ['half & half (coffee: creamer', 'half half coffee creamer'],
  ['Ben & Jerry’s OR', 'ben jerry s or'],
  ["2% milk, l'oreal", "2% milk, l'oreal"],
])('the text %j is sent as %j', async (text, q) => {
  const fetch = vi.fn(async (_request: Request) => new Response(ZERO_HITS))

  await searchWith(fetch)({ text, limit: 10 }, context)

  const request = fetch.mock.calls[0]?.[0] ?? expect.unreachable('fetch was called')
  expect(await request.json()).toMatchObject({ q })
})

test('text with nothing left finds nothing without calling Open Food Facts', async () => {
  const fetch = vi.fn(async (_request: Request) => new Response(ZERO_HITS))

  await expect(searchWith(fetch)({ text: '()', limit: 10 }, context)).resolves.toEqual([])
  expect(fetch).not.toHaveBeenCalled()
})

test('a hit that cannot be read is skipped, and none readable is a failure', async () => {
  const [, recorded] = fixture.hits
  if (!recorded) return expect.unreachable('the fixture has hits')
  const { code: _code, ...withoutCode } = recorded
  const lettered = { ...recorded, code: 'abc' }

  const foods = await searchWith(async () =>
    Response.json({ hits: [withoutCode, recorded, lettered] }),
  )({ text: 'coca cola', limit: 10 }, context)
  expect(foods.map((food) => food.externalId)).toEqual(['8901764012914'])

  const error = await failure(async () => Response.json({ hits: [withoutCode, lettered] }))
  expect(messages(error)).toEqual([UNAVAILABLE, 'none of 2 Open Food Facts hits could be read'])
})

test('a field in an unexpected shape drops the field, never the product', async () => {
  const [, recorded] = fixture.hits
  if (!recorded) return expect.unreachable('the fixture has hits')
  const odd = { ...recorded, brands: 'xx:The Coca-Cola Company', image_front_small_url: 7 }

  const foods = await searchWith(async () => Response.json({ hits: [odd] }))(
    { text: 'coca cola', limit: 10 },
    context,
  )

  expect(foods).toMatchObject([{ externalId: '8901764012914', brand: null, imageUrl: null }])
})

test.each([
  [429, 'Open Food Facts rate limit reached (HTTP 429)'],
  [400, 'Open Food Facts responded with HTTP 400'],
  [503, 'Open Food Facts responded with HTTP 503'],
])('an upstream %i keeps only the status: %s', async (status, cause) => {
  // Recorded on 2026-12-09: search's answer to an unmatched parenthesis.
  const upstream =
    '{"debug":{"lucene_query":null,"es_query":null,"aggregations":null},"errors":[{"title":"InvalidLuceneQueryError","description":"Request could not be analyzed by luqum","status":400}]}'

  const error = await failure(async () => new Response(upstream, { status }))

  expect(messages(error)).toEqual([UNAVAILABLE, cause])
})

test.each(['<html>', '{}'])('a 2xx body %j is not readable', async (body) => {
  const error = await failure(async () => new Response(body))

  expect(messages(error)).toEqual([UNAVAILABLE, 'Open Food Facts search response was not readable'])
})

// Held the way a real network stack holds in-flight requests, at module level so the hold is a GC
// root: Node forwards aborts to a Request through a WeakRef, and AbortSignal.timeout holds its
// signal weakly, so an unreferenced fake request could be collected and never abort.
const inFlight = new Set<Request>()

test('no answer within the timeout is a failure, and the request is aborted', async () => {
  const neverResponds = (request: Request) =>
    new Promise<Response>((_resolve, reject) => {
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

  const error = await failure(neverResponds, 20)

  expect(messages(error)).toEqual([UNAVAILABLE, 'Open Food Facts did not answer within 20 ms'])
  expect(inFlight.size).toBe(0)
})
