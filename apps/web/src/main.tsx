// Mantine's core styles first: the dates and notifications styles build on them.
import '@mantine/core/styles.css'
import '@mantine/dates/styles.css'
import '@mantine/notifications/styles.css'
import { MantineProvider } from '@mantine/core'
import { DatesProvider } from '@mantine/dates'
import { Notifications } from '@mantine/notifications'
import { QueryClientProvider } from '@tanstack/react-query'
import { RouterProvider } from '@tanstack/react-router'
import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { createAppRouter } from '@/app/router'
import { auth } from '@/lib/auth'
import { createQueryClient } from '@/lib/query-client'
import { theme } from '@/theme'

const rootElement = document.getElementById('root')
if (!rootElement) throw new Error('index.html is missing the #root element')

const queryClient = createQueryClient()
const router = createAppRouter(queryClient)

// Query keys carry no user id, so the cached data goes whenever the user changes. SIGNED_OUT covers
// the Sign out button, a sign-out in another tab and a refresh token that Supabase rejects. Another
// tab signing in as someone else arrives as SIGNED_IN with no SIGNED_OUT first, so the user id is
// compared too. The first event (INITIAL_SESSION) only records who is signed in.
let userId: string | undefined
auth?.onAuthStateChange((event, session) => {
  const previous = userId
  userId = session?.user.id
  if (event !== 'SIGNED_OUT' && (previous === undefined || previous === userId)) return
  // Signed out: drop everything. Re-running the route guards then sends an open account page
  // (/overview, /meals, /account) to /sign-in; demo pages stay.
  if (!session) queryClient.clear()
  // Deferred, because Supabase advises against calling its auth methods inside this callback, and
  // the guards (beforeLoad) and the API client both call getSession.
  setTimeout(() => {
    // Another user: the guards pass and the page stays mounted. clear() would leave it on the old
    // user's data, because a removed query keeps its observers; a reset drops every query's data
    // and refetches what is on screen as the new user.
    if (session) void queryClient.resetQueries()
    void router.invalidate()
  })
})

createRoot(rootElement).render(
  <StrictMode>
    <MantineProvider theme={theme}>
      {/* Weeks start on Monday, as the week strip's ISO weeks do. */}
      <DatesProvider settings={{ firstDayOfWeek: 1 }}>
        <Notifications />
        <QueryClientProvider client={queryClient}>
          <RouterProvider router={router} />
        </QueryClientProvider>
      </DatesProvider>
    </MantineProvider>
  </StrictMode>,
)
