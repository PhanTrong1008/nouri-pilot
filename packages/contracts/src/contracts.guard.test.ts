import ts from 'typescript'
import { expect, it } from 'vitest'
import { z } from 'zod'
import pkg from '../package.json'
import * as contracts from './index'

/**
 * The browser bundle imports this package, so it may depend on zod and nothing else. Files are read
 * through ts.sys because the package has no Node types; paths resolve from the package directory,
 * where `bun run test` runs.
 */
const sources = ts.sys
  .readDirectory('src', ['.ts'])
  .filter((file) => !file.endsWith('.test.ts')) // tests run only in Vitest and never ship
  .map((file) => ({
    file,
    text: ts.sys.readFile(file) ?? expect.unreachable(`unreadable ${file}`),
  }))

it('depends on zod only', () => {
  expect(Object.keys(pkg.dependencies)).toEqual(['zod'])
})

it('imports only zod and relative paths', () => {
  const offending = sources.flatMap(({ file, text }) =>
    ts
      .preProcessFile(text, true, true)
      .importedFiles.map(({ fileName }) => fileName)
      .filter((specifier) => specifier !== 'zod' && !specifier.startsWith('.'))
      .map((specifier) => `${file} imports ${specifier}`),
  )

  expect(sources.length).toBeGreaterThan(0)
  expect(offending).toEqual([])
})

it('exports a Zod schema under every *Schema name', () => {
  const schemas = Object.entries(contracts).filter(([name]) => name.endsWith('Schema'))
  const notZod = schemas.filter(([, value]) => !(value instanceof z.ZodType)).map(([name]) => name)

  expect(schemas.length).toBeGreaterThan(0)
  expect(notZod).toEqual([])
})
