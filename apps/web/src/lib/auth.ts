import { AuthClient, type Session } from '@supabase/auth-js'
import { env } from '@/lib/env'

/**
 * Supabase Auth, used for sign-in only: data requests go to the NouriPilot API, which verifies the
 * access token. That is why this is the auth package rather than supabase-js, whose database,
 * storage and realtime clients the browser must not use. Undefined while VITE_SUPABASE_URL or
 * VITE_SUPABASE_PUBLISHABLE_KEY is unset, so the app still runs without a Supabase project (CI's
 * browser tests do).
 */
export const auth =
  env.VITE_SUPABASE_URL && env.VITE_SUPABASE_PUBLISHABLE_KEY
    ? new AuthClient({
        url: `${env.VITE_SUPABASE_URL}/auth/v1`,
        // The headers supabase-js sends to Supabase Auth.
        headers: {
          apikey: env.VITE_SUPABASE_PUBLISHABLE_KEY,
          Authorization: `Bearer ${env.VITE_SUPABASE_PUBLISHABLE_KEY}`,
        },
        storageKey: 'nouri-pilot-auth',
        // A session in a URL (an email-confirmation link) is accepted only with the code verifier this
        // browser stored, so a crafted link cannot sign someone into another account (login CSRF).
        flowType: 'pkce',
      })
    : undefined

/** The stored session, refreshed first if its access token has expired; null when signed out. */
export async function getSession(): Promise<Session | null> {
  if (!auth) return null
  const { data } = await auth.getSession()
  return data.session
}

/** Signs this browser out. Callers navigate to /sign-in afterwards. */
export async function signOut(): Promise<void> {
  // 'local' drops this browser's session before calling Supabase, so signing out works offline;
  // an error only means the server could not revoke the refresh token. main.tsx clears the cache.
  await auth?.signOut({ scope: 'local' })
}
