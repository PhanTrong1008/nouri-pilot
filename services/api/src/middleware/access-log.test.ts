import { expect, test } from 'vitest'
import { createApp } from '../app'
import { loadConfig } from '../config/env'
import { createLogger } from '../lib/logger'

const config = loadConfig({
  NODE_ENV: 'test',
  WEB_URL: 'http://localhost:3000',
  AI_SERVICE_URL: 'http://127.0.0.1:8000',
  AI_SERVICE_TOKEN: 'fixture-service-token-0123456789abcdef',
  SUPABASE_URL: 'http://127.0.0.1:54321',
})

/** Fixture: the real app with a capturing logger, plus a parameterized route and a failing one. */
function appWithAccessLog() {
  const lines: string[] = []
  const app = createApp({ config, logger: createLogger((_level, line) => lines.push(line)) })
  app.post('/fixture/items/:id', (c) => c.json({ ok: true }))
  app.get('/fixture/broken', () => {
    throw new Error('boom')
  })
  const requestLines = () =>
    lines.map((line) => JSON.parse(line)).filter((entry) => entry.event === 'request')
  return { app, lines, requestLines }
}

test('one request line with the route pattern, never the URL, query, headers or body', async () => {
  const { app, lines, requestLines } = appWithAccessLog()

  const res = await app.request('/fixture/items/secret-path?token=secret-query', {
    method: 'POST',
    headers: { Authorization: 'Bearer secret-header', 'Content-Type': 'application/json' },
    body: JSON.stringify({ note: 'secret-body' }),
  })

  expect(requestLines()).toEqual([
    {
      level: 'info',
      time: expect.any(String),
      event: 'request',
      requestId: res.headers.get('X-Request-Id'),
      method: 'POST',
      route: '/fixture/items/:id',
      status: 200,
      durationMs: expect.any(Number),
    },
  ])
  expect(lines.join('\n')).not.toContain('secret')
})

test('a 5xx request line is level error', async () => {
  const { app, requestLines } = appWithAccessLog()

  await app.request('/fixture/broken')

  expect(requestLines()).toMatchObject([{ level: 'error', route: '/fixture/broken', status: 500 }])
})
