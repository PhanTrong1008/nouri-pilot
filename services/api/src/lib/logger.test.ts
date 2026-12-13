import { expect, test } from 'vitest'
import { createLogger } from './logger'

function capturingLogger() {
  const lines: string[] = []
  return { lines, logger: createLogger((_level, line) => lines.push(line)) }
}

test('one JSON line per event, with errors serialized down their cause chain', () => {
  const { lines, logger } = capturingLogger()
  const error = new Error('outer', { cause: new Error('inner') })

  logger.error('request_failed', { requestId: 'req-1', error })

  expect(lines).toHaveLength(1)
  expect(lines[0]).not.toContain('\n')
  expect(JSON.parse(lines[0] ?? '')).toEqual({
    level: 'error',
    time: expect.any(String),
    event: 'request_failed',
    requestId: 'req-1',
    error: {
      name: 'Error',
      message: 'outer',
      stack: expect.stringContaining('outer'),
      cause: { name: 'Error', message: 'inner', stack: expect.any(String) },
    },
  })
})

test('a failed query logs its SQL and cause but never its bound parameters', () => {
  const { lines, logger } = capturingLogger()
  // The shape of drizzle-orm's DrizzleQueryError: the parameters are in the message and the stack.
  const error = Object.assign(
    new Error('Failed query: insert into meals (description) values ($1)\nparams: secret-meal', {
      cause: new Error('connection refused'),
    }),
    { query: 'insert into meals (description) values ($1)', params: ['secret-meal'] },
  )

  logger.error('request_failed', { error })

  expect(lines[0]).not.toContain('secret-meal')
  expect(JSON.parse(lines[0] ?? '').error).toEqual({
    name: 'DrizzleQueryError',
    query: 'insert into meals (description) values ($1)',
    cause: { name: 'Error', message: 'connection refused', stack: expect.any(String) },
  })
})

test('a field that cannot be serialized still logs the event instead of throwing', () => {
  const { lines, logger } = capturingLogger()
  const cyclic: Record<string, unknown> = {}
  cyclic.self = cyclic

  logger.info('cyclic', { cyclic })

  expect(JSON.parse(lines[0] ?? '')).toMatchObject({ level: 'info', event: 'cyclic' })
})
