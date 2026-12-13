import { ApiErrorSchema, MeResponseSchema } from '@nouri-pilot/contracts'
import {
  createLocalJWKSet,
  exportJWK,
  generateKeyPair,
  type JWTHeaderParameters,
  type JWTPayload,
  SignJWT,
} from 'jose'
import { expect, test } from 'vitest'
import { createApp } from '../app'
import { loadConfig } from '../config/env'
import { createLogger } from '../lib/logger'
import { createAccessTokenVerifier } from '../middleware/auth'

// Fixture project: a key pair made for this file stands in for the Supabase JWKS, so no test touches
// the network. Tokens carry the claims Supabase puts in a real access token.
const SUPABASE_URL = 'http://supabase.test'
const USER_ID = '0b5c3f9e-6a1d-4c2b-9e8f-7a6d5c4b3a21'

const signingKey = await generateKeyPair('ES256')
const otherKey = await generateKeyPair('ES256')
const publicJwk = { ...(await exportJWK(signingKey.publicKey)), kid: 'fixture', alg: 'ES256' }

const config = loadConfig({
  NODE_ENV: 'test',
  WEB_URL: 'http://localhost:3000',
  AI_SERVICE_URL: 'http://127.0.0.1:8000',
  AI_SERVICE_TOKEN: 'fixture-service-token-0123456789abcdef',
  SUPABASE_URL,
})

const appWithKeys = (keys: Parameters<typeof createAccessTokenVerifier>[1]) =>
  createApp({
    config,
    logger: createLogger(() => {}),
    verifyAccessToken: createAccessTokenVerifier(SUPABASE_URL, keys),
  })
const app = appWithKeys(createLocalJWKSet({ keys: [publicJwk] }))

/** A valid access token unless `claims`, `key` or `header` say otherwise. */
function accessToken(
  claims: JWTPayload = {},
  key: CryptoKey | Uint8Array = signingKey.privateKey,
  header: Partial<JWTHeaderParameters> = {},
) {
  const now = Math.floor(Date.now() / 1000)
  return new SignJWT({
    sub: USER_ID,
    iss: `${SUPABASE_URL}/auth/v1`,
    aud: 'authenticated',
    role: 'authenticated',
    email: 'ada@example.com',
    iat: now,
    exp: now + 3600,
    ...claims,
  })
    .setProtectedHeader({ alg: 'ES256', kid: 'fixture', ...header })
    .sign(key)
}

const getMe = (authorization?: string) =>
  app.request('/api/v1/me', { headers: authorization ? { Authorization: authorization } : {} })

test('GET /api/v1/me returns the user of a valid access token', async () => {
  const res = await getMe(`Bearer ${await accessToken()}`)

  expect(res.status).toBe(200)
  expect(MeResponseSchema.parse(await res.json())).toEqual({
    id: USER_ID,
    email: 'ada@example.com',
  })
})

test('an account without an email address gets email null', async () => {
  const res = await getMe(`Bearer ${await accessToken({ email: '' })}`)

  expect(MeResponseSchema.parse(await res.json()).email).toBeNull()
})

test('a request without a token gets the unauthorized envelope and a Bearer challenge', async () => {
  const res = await getMe()

  expect(res.status).toBe(401)
  expect(res.headers.get('WWW-Authenticate')).toBe('Bearer')
  expect(ApiErrorSchema.parse(await res.json()).error).toEqual({
    code: 'unauthorized',
    message: 'Sign in to continue',
    requestId: res.headers.get('X-Request-Id'),
  })
})

test.each([
  ['another scheme', async () => `Basic ${await accessToken()}`],
  ['a value that is not a JWT', async () => 'Bearer not-a-jwt'],
  [
    'another issuer',
    async () => `Bearer ${await accessToken({ iss: 'http://other.test/auth/v1' })}`,
  ],
  ['another audience', async () => `Bearer ${await accessToken({ aud: 'anon' })}`],
  [
    'an expired token',
    async () => `Bearer ${await accessToken({ exp: Math.floor(Date.now() / 1000) - 60 })}`,
  ],
  [
    'a token signed by another key',
    async () => `Bearer ${await accessToken({}, otherKey.privateKey)}`,
  ],
  [
    'a token signed with a shared secret (HS256)',
    async () =>
      `Bearer ${await accessToken({}, new TextEncoder().encode('fixture-legacy-jwt-secret-0123456789'), { alg: 'HS256' })}`,
  ],
  ['a subject that is not a user ID', async () => `Bearer ${await accessToken({ sub: 'anon' })}`],
])('%s is rejected with 401 unauthorized', async (_case, authorization) => {
  const res = await getMe(await authorization())

  expect(res.status).toBe(401)
  expect(ApiErrorSchema.parse(await res.json()).error.code).toBe('unauthorized')
})

test('a token without kid is a 401 while the key set holds two keys, as during a rotation', async () => {
  const standbyJwk = { ...(await exportJWK(otherKey.publicKey)), kid: 'standby', alg: 'ES256' }
  const rotating = appWithKeys(createLocalJWKSet({ keys: [publicJwk, standbyJwk] }))

  const res = await rotating.request('/api/v1/me', {
    headers: { Authorization: `Bearer ${await accessToken({}, undefined, { kid: undefined })}` },
  })

  expect(res.status).toBe(401)
  expect(ApiErrorSchema.parse(await res.json()).error.code).toBe('unauthorized')
})

test('an unreachable key set is a 500, not a 401', async () => {
  const offline = appWithKeys(async () => {
    throw new TypeError('fetch failed')
  })

  const res = await offline.request('/api/v1/me', {
    headers: { Authorization: `Bearer ${await accessToken()}` },
  })

  expect(res.status).toBe(500)
  expect(ApiErrorSchema.parse(await res.json()).error.code).toBe('internal_error')
})

test('the OpenAPI document marks /api/v1/me as needing a Supabase bearer token', async () => {
  const res = await app.request('/api/v1/openapi.json')

  expect(await res.json()).toMatchObject({
    paths: { '/api/v1/me': { get: { security: [{ supabaseAuth: [] }] } } },
    components: {
      schemas: { MeResponse: expect.any(Object) },
      securitySchemes: { supabaseAuth: { type: 'http', scheme: 'bearer', bearerFormat: 'JWT' } },
    },
  })
})
