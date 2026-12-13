import type { QueryClient } from '@tanstack/react-query'
import { createRootRouteWithContext, Outlet } from '@tanstack/react-router'
import { AppShell } from '@/features/shell/app-shell'

export const Route = createRootRouteWithContext<{ queryClient: QueryClient }>()({
  component: RootLayout,
})

// Each page renders its own h1 through PageHeader; an unknown path gets the not-found page's own.
function RootLayout() {
  return (
    <AppShell>
      <Outlet />
    </AppShell>
  )
}
