import type { QueryClient } from '@tanstack/react-query'
import { createRouter, Link } from '@tanstack/react-router'
import { routeTree } from '@/routeTree.gen'

export function createAppRouter(queryClient: QueryClient) {
  return createRouter({
    routeTree,
    context: { queryClient },
    defaultPreload: 'intent',
    // TanStack Query decides freshness, so preloads must not be served from the router's own cache.
    defaultPreloadStaleTime: 0,
    scrollRestoration: true,
    defaultNotFoundComponent: NotFound,
  })
}

declare module '@tanstack/react-router' {
  interface Register {
    router: ReturnType<typeof createAppRouter>
  }

  interface StaticDataRouteOption {
    /**
     * The page's h1, rendered by the root layout. Every route file declares one (the architecture
     * guard checks). Optional only because the root layout itself has none.
     */
    title?: string
  }
}

/** No route declares a title here, so the root renders no h1 and this page supplies its own. */
function NotFound() {
  return (
    <div className="grid justify-items-start gap-2">
      <h1 className="text-2xl font-semibold tracking-tight">Page not found</h1>
      <p className="text-muted-foreground">Nothing lives at this address.</p>
      <Link to="/" className="font-medium text-primary underline underline-offset-4">
        Back to the home page
      </Link>
    </div>
  )
}
