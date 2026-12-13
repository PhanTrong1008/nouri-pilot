import { Button, Stack, Text, Title } from '@mantine/core'
import type { QueryClient } from '@tanstack/react-query'
import { createRouter, Link } from '@tanstack/react-router'
import { useEffect } from 'react'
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
     * The page's h1 and document title, both set by PageHeader. Every route file declares one and
     * renders PageHeader (the architecture guard checks). Optional only because the root layout
     * itself has none.
     */
    title?: string
  }
}

/**
 * No route declares a title here, so PageHeader would find none: this page renders its own h1 and
 * names itself in the document title, as PageHeader does for every other page.
 */
function NotFound() {
  useEffect(() => {
    document.title = 'Page not found · NouriPilot'
  }, [])

  return (
    <Stack align="flex-start" gap="md">
      <Stack gap={4}>
        <Title order={1}>Page not found</Title>
        <Text size="sm" c="gray.7">
          Nothing lives at this address.
        </Text>
      </Stack>
      <Button component={Link} to="/" variant="default">
        Back to the home page
      </Button>
    </Stack>
  )
}
