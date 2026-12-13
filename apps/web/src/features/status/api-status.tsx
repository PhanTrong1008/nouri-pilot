import { useQuery } from '@tanstack/react-query'
import { CircleAlert, CircleCheck, LoaderCircle, RotateCw } from 'lucide-react'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { statusQueries } from '@/features/status/status.queries'
import { ApiRequestError } from '@/lib/api-client'

/** TanStack Query status -> the data-state the e2e smoke test waits for. */
const dataState = { pending: 'loading', error: 'error', success: 'connected' } as const

/** Live result of the API health check, with a manual retry when it fails. */
export function ApiStatus() {
  const health = useQuery(statusQueries.health())

  return (
    <Card data-testid="api-status" data-state={dataState[health.status]}>
      <CardHeader>
        <CardTitle>
          <h2>System status</h2>
        </CardTitle>
        <CardDescription>
          Live result of <code>GET /api/v1/health</code> on the NouriPilot API.
        </CardDescription>
      </CardHeader>
      <CardContent aria-live="polite" className="grid justify-items-start gap-3">
        {health.isPending && (
          <p className="flex items-center gap-2 text-muted-foreground">
            <LoaderCircle className="size-4 motion-safe:animate-spin" />
            Checking…
          </p>
        )}
        {health.isSuccess && (
          <>
            <Badge>
              <CircleCheck />
              Connected
            </Badge>
            <dl className="grid grid-cols-[auto_1fr] gap-x-4">
              <dt className="text-muted-foreground">Service</dt>
              <dd>
                <code>{health.data.service}</code>
              </dd>
            </dl>
          </>
        )}
        {health.isError && (
          <Unreachable
            error={health.error}
            retrying={health.isFetching}
            onRetry={() => health.refetch()}
          />
        )}
      </CardContent>
    </Card>
  )
}

type UnreachableProps = { error: Error; retrying: boolean; onRetry: () => void }

function Unreachable({ error, retrying, onRetry }: UnreachableProps) {
  const apiError = error instanceof ApiRequestError ? error : undefined

  return (
    <>
      <Badge variant="destructive">
        <CircleAlert />
        Unreachable
      </Badge>
      <p>{error.message}</p>
      <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1">
        <dt className="text-muted-foreground">Error code</dt>
        <dd>
          <code>{apiError?.code ?? error.name}</code>
        </dd>
        {apiError?.requestId && (
          <>
            <dt className="text-muted-foreground">Request ID</dt>
            <dd>
              <code>{apiError.requestId}</code>
            </dd>
          </>
        )}
      </dl>
      {/* focusableWhenDisabled keeps keyboard focus on the button while the retry runs. */}
      <Button variant="outline" onClick={onRetry} disabled={retrying} focusableWhenDisabled>
        <RotateCw className={retrying ? 'motion-safe:animate-spin' : undefined} />
        Retry
      </Button>
    </>
  )
}
