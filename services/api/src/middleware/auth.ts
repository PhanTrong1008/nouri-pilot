import { createMiddleware } from 'hono/factory'
import { createRemoteJWKSet, errors, type JWTVerifyGetKey, jwtVerify } from 'jose'
import { z } from 'zod'
import type { AppEnv } from '../lib/app-env'
import { apiError } from '../lib/errors'

/** The user behind a verified Supabase access token. */
export type AuthUser = { id: string; email: string | null }

/** Resolves to the token's user, or to undefined when the token is not a valid access token. */
export type AccessTokenVerifier = (token: string) => Promise<AuthUser | undefined>

/** Context of a route behind requireUser: `c.var.user` is set. */
export type AuthEnv = AppEnv & { Variables: { user: AuthUser } }

const ClaimsSchema = z.object({ sub: z.uuid(), email: z.string().optional() })

/**
 * jose error codes that mean "this token is not acceptable". Anything else, such as an unreachable
 * key set (ERR_JWKS_TIMEOUT, ERR_JOSE_GENERIC or a network TypeError), is a server problem: it is
 * rethrown and becomes a logged 500 instead of a 401 that would look like a bad token.
 */
const INVALID_TOKEN_CODES = new Set([
  'ERR_JWS_INVALID',
  'ERR_JWT_INVALID',
  'ERR_JWT_EXPIRED',
  'ERR_JWT_CLAIM_VALIDATION_FAILED',
  'ERR_JWS_SIGNATURE_VERIFICATION_FAILED',
  'ERR_JOSE_ALG_NOT_ALLOWED',
  'ERR_JOSE_NOT_SUPPORTED',
  'ERR_JWKS_NO_MATCHING_KEY',
  // A header without `kid` while the JWKS holds two keys, as during a Supabase key rotation. Real
  // Supabase tokens always name their key, so this is a bad token, not a server fault.
  'ERR_JWKS_MULTIPLE_MATCHING_KEYS',
])

/**
 * Verifies Supabase access tokens locally: the signature
 * against the project's JWKS, which jose caches and refetches when keys rotate; the exact issuer; the
 * `authenticated` audience; the expiry; and asymmetric algorithms only, so a token signed with the
 * legacy shared JWT secret is refused. `keys` is injectable so tests can use a local key set.
 */
export function createAccessTokenVerifier(
  supabaseUrl: string,
  keys: JWTVerifyGetKey = createRemoteJWKSet(
    new URL(`${supabaseUrl}/auth/v1/.well-known/jwks.json`),
  ),
): AccessTokenVerifier {
  const options = {
    issuer: `${supabaseUrl}/auth/v1`,
    audience: 'authenticated',
    algorithms: ['ES256', 'RS256'],
  }

  return async (token) => {
    try {
      const { payload } = await jwtVerify(token, keys, options)
      const claims = ClaimsSchema.safeParse(payload)
      // Supabase sends an empty email for accounts without one, such as phone sign-ins.
      return claims.success ? { id: claims.data.sub, email: claims.data.email || null } : undefined
    } catch (error) {
      if (error instanceof errors.JOSEError && INVALID_TOKEN_CODES.has(error.code)) return undefined
      throw error
    }
  }
}

/**
 * Route middleware: requires `Authorization: Bearer <Supabase access token>` and sets `c.var.user`.
 * A missing or invalid token gets the 401 `unauthorized` envelope with `WWW-Authenticate: Bearer`.
 */
export function requireUser(verify: AccessTokenVerifier) {
  return createMiddleware<AuthEnv>(async (c, next) => {
    const token = /^Bearer +(\S+)$/i.exec(c.req.header('Authorization') ?? '')?.[1]
    const user = token === undefined ? undefined : await verify(token)
    if (!user) {
      return c.json(apiError('unauthorized', 'Sign in to continue', c.get('requestId')), 401, {
        'WWW-Authenticate': 'Bearer',
      })
    }
    c.set('user', user)
    await next()
  })
}
