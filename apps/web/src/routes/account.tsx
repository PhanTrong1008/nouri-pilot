import { Button, Card, Code, DataList, Stack, Text, Title } from '@mantine/core'
import { useQuery } from '@tanstack/react-query'
import { createFileRoute, redirect, useNavigate } from '@tanstack/react-router'
import { LogOut } from 'lucide-react'
import { accountQueries } from '@/features/account/account.queries'
import { PageHeader } from '@/features/shell/page-header'
import { getSession, signOut } from '@/lib/auth'

export const Route = createFileRoute('/account')({
  staticData: { title: 'Settings' },
  beforeLoad: async () => {
    if (!(await getSession())) throw redirect({ to: '/sign-in' })
  },
  component: Settings,
})

function Settings() {
  const me = useQuery(accountQueries.me())
  const navigate = useNavigate()

  return (
    <Stack gap="lg">
      <PageHeader subtitle="Your NouriPilot account" />
      <Card withBorder padding="lg" maw={672}>
        <Stack gap="md">
          <Stack gap={4}>
            <Title order={2} size="h4">
              Account
            </Title>
            <Text size="sm" c="gray.7">
              Who the NouriPilot API says you are, from <Code>GET /api/v1/me</Code>.
            </Text>
          </Stack>
          <Stack aria-live="polite" gap="md" align="flex-start">
            {me.isPending && <Text c="gray.7">Loading…</Text>}
            {me.isError && <Text c="red.9">{me.error.message}</Text>}
            {me.isSuccess && (
              // Label above value: an email address or ID beside its label would overflow a phone.
              <DataList orientation="vertical" gap="sm">
                <DataList.Item>
                  <DataList.ItemLabel c="gray.7">Email</DataList.ItemLabel>
                  <DataList.ItemValue>{me.data.email ?? 'None'}</DataList.ItemValue>
                </DataList.Item>
                <DataList.Item>
                  <DataList.ItemLabel c="gray.7">User ID</DataList.ItemLabel>
                  <DataList.ItemValue>
                    <Code>{me.data.id}</Code>
                  </DataList.ItemValue>
                </DataList.Item>
              </DataList>
            )}
            <Button
              variant="default"
              leftSection={<LogOut size={16} />}
              onClick={async () => {
                await signOut()
                await navigate({ to: '/sign-in' })
              }}
            >
              Sign out
            </Button>
          </Stack>
        </Stack>
      </Card>
    </Stack>
  )
}
