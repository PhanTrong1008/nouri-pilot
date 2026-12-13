import ts from 'typescript'
import { expect, it } from 'vitest'
import pkg from '../package.json'

/**
 * Nutrition stays pure: provider adapters that do HTTP or database access live in services/api and
 * implement FoodProvider there. Files are read through ts.sys because the package has no Node types;
 * paths resolve from the package directory, where `bun run test` runs.
 */
const sources = ts.sys
  .readDirectory('src', ['.ts'])
  .filter((file) => !file.endsWith('.test.ts')) // tests run only in Vitest and never ship
  .map((file) => ({
    file,
    text: ts.sys.readFile(file) ?? expect.unreachable(`unreadable ${file}`),
  }))

it('depends on @nouri-pilot/contracts only', () => {
  expect(Object.keys(pkg.dependencies)).toEqual(['@nouri-pilot/contracts'])
})

// An allowlist, so node:http(s), drizzle-orm, postgres and every other module are refused.
it('imports only @nouri-pilot/contracts and relative paths', () => {
  const offending = sources.flatMap(({ file, text }) =>
    ts
      .preProcessFile(text, true, true)
      .importedFiles.map(({ fileName }) => fileName)
      .filter((specifier) => specifier !== '@nouri-pilot/contracts' && !specifier.startsWith('.'))
      .map((specifier) => `${file} imports ${specifier}`),
  )

  expect(sources.length).toBeGreaterThan(0)
  expect(offending).toEqual([])
})

it('calls no fetch and reads no environment variables', () => {
  const printer = ts.createPrinter({ removeComments: true }) // prose may mention fetch or process.env
  const offending = sources.flatMap(({ file, text }) => {
    const code = printer.printFile(ts.createSourceFile(file, text, ts.ScriptTarget.Latest))
    const uses = code.match(/\bfetch\b|\b(?:process|Bun)\.env\b|\bimport\.meta\.env\b/g) ?? []
    return uses.map((use) => `${file} uses ${use}`)
  })

  expect(sources.length).toBeGreaterThan(0)
  expect(offending).toEqual([])
})
