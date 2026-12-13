import type { QueryClient } from '@tanstack/react-query'
import { createRootRouteWithContext, Link, Outlet, useMatches } from '@tanstack/react-router'
import { Leaf } from 'lucide-react'

export const Route = createRootRouteWithContext<{ queryClient: QueryClient }>()({
  component: RootLayout,
})

function RootLayout() {
  // The deepest match that declares a title names the page. An unknown path matches only this
  // root, so there is no title and the not-found component renders its own h1.
  // shortcut: a not-found inside a titled layout route would show two h1s; read the not-found
  // state from the matches here once routes nest.
  const title = useMatches({
    select: (matches) => matches.findLast((match) => match.staticData.title)?.staticData.title,
  })

  return (
    <div className="flex min-h-svh flex-col">
      <header className="border-b">
        <div className="mx-auto w-full max-w-3xl px-4 py-4">
          <Link
            to="/"
            className="flex w-fit items-center gap-2 text-lg font-semibold tracking-tight"
          >
            <Leaf className="size-5 text-primary" />
            NouriPilot
          </Link>
          <p className="mt-1 text-sm text-muted-foreground">
            Your personal guide to smarter nutrition and fitness.
          </p>
        </div>
      </header>
      <main className="mx-auto w-full max-w-3xl flex-1 px-4 py-8">
        {title && <h1 className="mb-6 text-2xl font-semibold tracking-tight">{title}</h1>}
        <Outlet />
      </main>
      <footer className="border-t">
        <p className="mx-auto w-full max-w-3xl px-4 py-4 text-sm text-muted-foreground">
          NouriPilot foundation build. Not a substitute for medical or dietary advice.
        </p>
      </footer>
    </div>
  )
}
