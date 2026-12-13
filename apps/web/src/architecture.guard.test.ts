import { describe, expect, it } from 'vitest'
import envExample from '../.env.example?raw'
import manifest from '../package.json'
import vercel from '../vercel.json'
import { WebEnvSchema } from './lib/env-schema'

// The text of every non-test source file, keyed by its path under src/. Vite's raw glob import
// keeps this guard free of Node APIs, so it typechecks with the app's browser-only types.
const sources = Object.entries(
  import.meta.glob<string>(['./**/*.{ts,tsx}', '!./**/*.test.{ts,tsx}'], {
    query: '?raw',
    import: 'default',
    eager: true,
  }),
).map(([path, text]) => ({ path: path.replace(/^\.\//, ''), text }))

describe('web architecture', () => {
  it('depends on no workspace package except contracts', () => {
    const dependencies = Object.keys({ ...manifest.dependencies, ...manifest.devDependencies })
    expect(dependencies.length).toBeGreaterThan(0)

    const offenders = dependencies.filter(
      (name) => name.startsWith('@nouri-pilot/') && name !== '@nouri-pilot/contracts',
    )
    expect(offenders).toEqual([])
  })

  it('imports no server packages or Node built-ins', () => {
    const serverModule =
      /^(?:(?:@nouri-pilot\/(?:db|nutrition)|hono|drizzle-orm|postgres)(?:\/|$)|node:)/
    const imports = sources.flatMap(({ path, text }) =>
      [...text.matchAll(/\b(?:from|import)\s*\(?\s*['"]([^'"]+)['"]/g)].map(
        ([, specifier = '']) => ({ path, specifier }),
      ),
    )
    expect(imports.length).toBeGreaterThan(0)

    const offenders = imports
      .filter(({ specifier }) => serverModule.test(specifier))
      .map(({ path, specifier }) => `${path} imports ${specifier}`)
    expect(offenders).toEqual([])
  })

  it('names no server-only environment variables', () => {
    expect(sources.length).toBeGreaterThan(0)

    const serverEnvName =
      /\w*(?:AI_SERVICE_|DATABASE_|OPENAI_|USDA_|OPEN_FOOD_FACTS_|SUPABASE_SECRET|SERVICE_ROLE|LANGSMITH_|LANGCHAIN_)\w*/g
    const offenders = sources.flatMap(({ path, text }) =>
      [...text.matchAll(serverEnvName)].map(([name]) => `${path}: ${name}`),
    )
    expect(offenders).toEqual([])
  })

  it('lists exactly the WebEnvSchema keys in .env.example', () => {
    const exampleKeys = [...envExample.matchAll(/^(\w+)=/gm)].map(([, key]) => key)
    expect(exampleKeys.length).toBeGreaterThan(0)

    expect(exampleKeys.sort()).toEqual(Object.keys(WebEnvSchema.shape).sort())
  })

  it('calls fetch only from the API client', () => {
    const allowed = [
      'lib/api-client.ts', // the one HTTP client: base URL, error envelope, abort handling
    ]
    const callers = sources.filter(({ text }) => /\bfetch\s*\(/.test(text)).map(({ path }) => path)
    expect(callers.length).toBeGreaterThan(0)

    expect(callers.filter((path) => !allowed.includes(path))).toEqual([])
  })

  it('gives every route a title and renders it with PageHeader', () => {
    const exempt = [
      'routes/__root.tsx', // the layout around every page: it declares no title and renders no h1
    ]
    const routes = sources.filter(
      ({ path }) => path.startsWith('routes/') && !exempt.includes(path),
    )
    expect(routes.length).toBeGreaterThan(0)

    // A declared title becomes the page's h1 and document title only through PageHeader, which a
    // route renders itself or through a component that renders it, such as the day pages' header.
    const headers = sources
      .filter(({ path, text }) => !path.startsWith('routes/') && /<PageHeader\b/.test(text))
      .flatMap(({ text }) => text.match(/(?<=^export function )\w+/gm) ?? [])
    const rendersHeader = new RegExp(`<(?:${['PageHeader', ...headers].join('|')})\\b`)
    const offenders = routes
      .filter(
        ({ text }) => !/staticData:\s*\{[^}]*\btitle:/.test(text) || !rendersHeader.test(text),
      )
      .map(({ path }) => path)
    expect(offenders).toEqual([])
  })
})

describe('vercel.json', () => {
  it('sends the security headers on every path', () => {
    const rule = vercel.headers.find(({ source }) => source === '/(.*)')

    // CSP is frame-ancestors only: a script-src/connect-src policy needs the API origin, which is a
    // build-time variable this static file cannot see.
    expect(Object.fromEntries(rule?.headers.map(({ key, value }) => [key, value]) ?? [])).toEqual({
      'Content-Security-Policy': "frame-ancestors 'none'",
      'X-Frame-Options': 'DENY',
      'X-Content-Type-Options': 'nosniff',
      'Referrer-Policy': 'strict-origin-when-cross-origin',
      'Strict-Transport-Security': 'max-age=63072000; includeSubDomains',
      'Permissions-Policy': 'camera=(), microphone=(), geolocation=()',
    })
  })

  it('serves index.html on every path for client-side routing', () => {
    expect(vercel.rewrites).toEqual([{ source: '/(.*)', destination: '/index.html' }])
  })
})
