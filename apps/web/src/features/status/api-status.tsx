import {
  Badge,
  Button,
  Card,
  Code,
  DataList,
  Group,
  Loader,
  Stack,
  Text,
  Title,
} from '@mantine/core'
import { useQuery } from '@tanstack/react-query'
import { CircleAlert, CircleCheck, RotateCw } from 'lucide-react'
import { statusQueries } from '@/features/status/status.queries'
import { ApiRequestError } from '@/lib/api-client'

/** TanStack Query status -> the data-state the e2e smoke test waits for. */
const dataState = { pending: 'loading', error: 'error', success: 'connected' } as const

/** Live result of the API health check, with a manual retry when it fails. */
export function ApiStatus() {
  const health = useQuery(statusQueries.health())

  return (
    <Card withBorder padding="lg" data-testid="api-status" data-state={dataState[health.status]}>
      <Stack gap="md">
        <Stack gap={4}>
          <Title order={2} size="h4">
            System status
          </Title>
          <Text size="sm" c="gray.7">
            Live result of <Code>GET /api/v1/health</Code> on the NouriPilot API.
          </Text>
        </Stack>
        <Stack aria-live="polite" gap="sm" align="flex-start">
          {health.isPending && (
            <Group gap="xs" c="gray.7">
              <Loader size={16} color="gray.7" />
              Checking…
            </Group>
          )}
          {health.isSuccess && (
            <>
              <Badge variant="light" color="green" leftSection={<CircleCheck size={14} />}>
                Connected
              </Badge>
              <DataList>
                <DataList.Item>
                  <DataList.ItemLabel c="gray.7">Service</DataList.ItemLabel>
                  <DataList.ItemValue>
                    <Code>{health.data.service}</Code>
                  </DataList.ItemValue>
                </DataList.Item>
              </DataList>
            </>
          )}
          {health.isError && (
            <Unreachable
              error={health.error}
              retrying={health.isFetching}
              onRetry={() => health.refetch()}
            />
          )}
        </Stack>
      </Stack>
    </Card>
  )
}

type UnreachableProps = { error: Error; retrying: boolean; onRetry: () => void }

function Unreachable({ error, retrying, onRetry }: UnreachableProps) {
  const apiError = error instanceof ApiRequestError ? error : undefined

  return (
    <>
      <Badge variant="light" color="red" leftSection={<CircleAlert size={14} />}>
        Unreachable
      </Badge>
      <Text>{error.message}</Text>
      <DataList gap={4}>
        <DataList.Item>
          <DataList.ItemLabel c="gray.7">Error code</DataList.ItemLabel>
          <DataList.ItemValue>
            <Code>{apiError?.code ?? error.name}</Code>
          </DataList.ItemValue>
        </DataList.Item>
        {apiError?.requestId && (
          <DataList.Item>
            <DataList.ItemLabel c="gray.7">Request ID</DataList.ItemLabel>
            <DataList.ItemValue>
              <Code>{apiError.requestId}</Code>
            </DataList.ItemValue>
          </DataList.Item>
        )}
      </DataList>
      {/* data-disabled, not disabled, keeps keyboard focus on the button while the retry runs. */}
      <Button
        variant="default"
        leftSection={<RotateCw size={16} />}
        data-disabled={retrying || undefined}
        aria-disabled={retrying || undefined}
        onClick={() => {
          if (!retrying) onRetry()
        }}
      >
        Retry
      </Button>
    </>
  )
}
