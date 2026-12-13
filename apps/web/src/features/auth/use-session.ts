import type { Session } from '@supabase/auth-js'
import { useEffect, useState } from 'react'
import { auth } from '@/lib/auth'

/**
 * The signed-in session: null when signed out, undefined while the stored session loads, so callers
 * can render nothing instead of flashing the wrong state.
 */
export function useSession(): Session | null | undefined {
  const [session, setSession] = useState<Session | null | undefined>(auth ? undefined : null)

  useEffect(() => {
    // Reports the stored session at once (INITIAL_SESSION), then every sign-in, refresh and sign-out.
    const subscription = auth?.onAuthStateChange((_event, next) => setSession(next)).data
      .subscription
    return () => subscription?.unsubscribe()
  }, [])

  return session
}
