import { Card, Group, Stack, Table, Text, Title } from '@mantine/core'
import { Activity, CalendarClock } from 'lucide-react'
import { formatAmount } from '@/features/meals/meal-values'
import type { ActivityEntry } from '@/features/tracking/tracking'

/**
 * The selected day's workouts. null: NouriPilot does not track them yet. No link, because no workout
 * view exists.
 */
export function ActivityCard({ activity }: { activity: readonly ActivityEntry[] | null }) {
  return (
    <Card withBorder padding="lg">
      <Stack gap="md">
        <Title order={2} size="h4">
          Activity
        </Title>
        <ActivityList activity={activity} />
      </Stack>
    </Card>
  )
}

function ActivityList({ activity }: { activity: readonly ActivityEntry[] | null }) {
  if (activity === null) {
    return (
      <Group gap="xs" wrap="nowrap" c="gray.7">
        <CalendarClock size={16} />
        <Text size="sm">Workout tracking is planned.</Text>
      </Group>
    )
  }
  if (activity.length === 0) {
    return (
      <Text size="sm" c="gray.7">
        No activity recorded on this day.
      </Text>
    )
  }

  const minutes = activity.reduce((sum, entry) => sum + entry.minutes, 0)
  const energyKcal = activity.reduce((sum, entry) => sum + entry.energyKcal, 0)

  return (
    // A table, so durations and energy line up in columns. Each row is named by its workout.
    <Table tabularNums horizontalSpacing="xs">
      <Table.Tbody>
        {activity.map((entry) => (
          <Table.Tr key={entry.id}>
            <Table.Th scope="row" fw={500}>
              <Group gap="xs" wrap="nowrap">
                <Text span c="gray.7" lh={0}>
                  <Activity size={16} />
                </Text>
                {entry.name}
              </Group>
            </Table.Th>
            <Table.Td ta="right" c="gray.7">
              {formatAmount(entry.minutes, 'min')}
            </Table.Td>
            <Table.Td ta="right">{formatAmount(entry.energyKcal, 'kcal')}</Table.Td>
          </Table.Tr>
        ))}
      </Table.Tbody>
      {/* One cell across the row: the sum is wider than the columns above it, and spread over
          them it would squeeze the workout names. */}
      <Table.Tfoot>
        <Table.Tr>
          <Table.Td colSpan={3}>
            <Group justify="space-between" gap="xs">
              <Text span inherit c="gray.7">
                Total
              </Text>
              <Text span inherit fw={500}>
                {formatAmount(minutes, 'min')} · {formatAmount(energyKcal, 'kcal')} burned
              </Text>
            </Group>
          </Table.Td>
        </Table.Tr>
      </Table.Tfoot>
    </Table>
  )
}
