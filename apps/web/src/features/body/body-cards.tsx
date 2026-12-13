import {
  ActionIcon,
  Button,
  Card,
  DataList,
  Group,
  Menu,
  SimpleGrid,
  Skeleton,
  Stack,
  Table,
  Text,
  Title,
  VisuallyHidden,
} from '@mantine/core'
import type { BodyMeasurement } from '@nouri-pilot/contracts'
import { ChartLine, EllipsisVertical, Pencil, Target, Trash2 } from 'lucide-react'
import { lazy, type ReactNode, Suspense, useRef } from 'react'
import {
  BODY_METRICS,
  changeLabel,
  formatMeasure,
  formatShortDay,
  goalGapLabel,
  latestValue,
  series,
} from '@/features/body/body-values'
import { CHECK_INS_HEADING_ID } from '@/features/body/use-body-editor'
import { formatDay } from '@/features/meals/meal-values'

// @mantine/charts is the app's largest dependency: only lazy modules import it (see
// week-nutrition.tsx).
const WeightChart = lazy(() =>
  import('@/features/body/weight-chart').then(({ WeightChart }) => ({ default: WeightChart })),
)

type WeightCardProps = {
  /** Newest first. */
  measurements: readonly BodyMeasurement[]
  goalKg: number | null
  disabled: boolean
  onEditGoal: (trigger: HTMLElement) => void
}

/** The latest weight against the goal, the change since the first weigh-in, and the chart. */
export function WeightCard({ measurements, goalKg, disabled, onEditGoal }: WeightCardProps) {
  const weights = series(measurements, 'weightKg')
  const first = weights[0]
  const current = weights.at(-1)

  return (
    <Card withBorder padding="lg">
      <Stack gap="lg">
        <Group justify="space-between" align="flex-start" wrap="nowrap">
          <Stack gap={4}>
            <Title order={2} size="h4">
              Weight
            </Title>
            <Text size="sm" c="gray.7">
              {current ? `Last weighed on ${formatShortDay(current.date)}` : 'No weigh-ins yet'}
            </Text>
          </Stack>
          <Button
            variant="default"
            size="xs"
            leftSection={<Target size={14} />}
            disabled={disabled}
            onClick={(event) => onEditGoal(event.currentTarget)}
          >
            {goalKg === null ? 'Set goal' : 'Edit goal'}
          </Button>
        </Group>
        <SimpleGrid
          component="dl"
          cols={{ base: 2, sm: 3 }}
          spacing="lg"
          verticalSpacing="md"
          m={0}
        >
          <Figure label="Current">
            {current ? formatMeasure(current.value, 'kg') : <Unset>Not weighed</Unset>}
          </Figure>
          <Figure
            label="Goal"
            note={goalKg !== null && current ? goalGapLabel(current.value, goalKg) : undefined}
          >
            {goalKg === null ? <Unset>Not set</Unset> : formatMeasure(goalKg, 'kg')}
          </Figure>
          {first && current && first !== current && (
            <Figure label="Change" note={`since ${formatShortDay(first.date)}`}>
              {changeLabel(first.value, current.value)}
            </Figure>
          )}
        </SimpleGrid>
        {weights.length === 0 ? (
          <Stack h={224} align="center" justify="center" gap="xs" bg="gray.0" bdrs="md" c="gray.7">
            <ChartLine size={20} />
            <Text>Log a weigh-in to start the chart</Text>
          </Stack>
        ) : (
          <Suspense fallback={<Skeleton height={244} />}>
            <WeightChart weights={weights} goalKg={goalKg} />
          </Suspense>
        )}
      </Stack>
    </Card>
  )
}

/** Each measurement as last measured: a value carries forward until a later check-in has one. */
export function CurrentMeasurementsCard({
  measurements,
}: {
  measurements: readonly BodyMeasurement[]
}) {
  return (
    <Card withBorder padding="lg">
      <Stack gap="md">
        <Stack gap={4}>
          <Title order={2} size="h4">
            Current measurements
          </Title>
          <Text size="sm" c="gray.7">
            The latest value of each, and the day it was measured.
          </Text>
        </Stack>
        <DataList gap="sm">
          {BODY_METRICS.map(({ name, label, unit }) => {
            const latest = latestValue(measurements, name)
            return (
              <DataList.Item key={name}>
                <DataList.ItemLabel c="gray.7">{label}</DataList.ItemLabel>
                <DataList.ItemValue w="100%" ta="right">
                  {latest ? (
                    <>
                      <Text span inherit fw={600}>
                        {formatMeasure(latest.value, unit)}
                      </Text>
                      <Text span display="block" size="xs" c="gray.7">
                        {formatShortDay(latest.date)}
                      </Text>
                    </>
                  ) : (
                    <Text span inherit c="gray.7">
                      Not measured
                    </Text>
                  )}
                </DataList.ItemValue>
              </DataList.Item>
            )
          })}
        </DataList>
      </Stack>
    </Card>
  )
}

type CheckInsCardProps = {
  measurements: readonly BodyMeasurement[]
  disabled: boolean
  onEdit: (entry: BodyMeasurement, trigger: HTMLElement) => void
  onDelete: (entry: BodyMeasurement, trigger: HTMLElement) => void
}

/** Every check-in, newest first, with a column per measurement and its own Edit and Delete. */
export function CheckInsCard({ measurements, disabled, onEdit, onDelete }: CheckInsCardProps) {
  return (
    <Card withBorder padding="lg">
      <Stack gap="md">
        <Stack gap={4}>
          {/* Focusable from script only: focus lands here when a deleted check-in's row is gone. */}
          <Title order={2} size="h4" id={CHECK_INS_HEADING_ID} tabIndex={-1}>
            Check-ins
          </Title>
          <Text size="sm" c="gray.7">
            Newest first: what you measured on each day.
          </Text>
        </Stack>
        {measurements.length === 0 ? (
          <Text c="gray.7">No check-ins yet. Log one to start tracking.</Text>
        ) : (
          // Scrolls sideways where the six measurements cannot fit side by side.
          <Table.ScrollContainer minWidth={640}>
            <Table tabularNums aria-labelledby={CHECK_INS_HEADING_ID}>
              <Table.Thead>
                <Table.Tr>
                  <Table.Th>Date</Table.Th>
                  {BODY_METRICS.map(({ name, label }) => (
                    <Table.Th key={name} ta="right">
                      {label}
                    </Table.Th>
                  ))}
                  <Table.Th w={48}>
                    <VisuallyHidden component="span">Actions</VisuallyHidden>
                  </Table.Th>
                </Table.Tr>
              </Table.Thead>
              <Table.Tbody>
                {measurements.map((entry) => (
                  <Table.Tr key={entry.date}>
                    <Table.Th scope="row" fw={500}>
                      {formatShortDay(entry.date)}
                    </Table.Th>
                    {BODY_METRICS.map(({ name, unit }) => {
                      const value = entry[name]
                      return (
                        <Table.Td key={name} ta="right">
                          {value === null ? (
                            <>
                              <span aria-hidden="true">—</span>
                              <VisuallyHidden component="span">Not measured</VisuallyHidden>
                            </>
                          ) : (
                            formatMeasure(value, unit)
                          )}
                        </Table.Td>
                      )
                    })}
                    <Table.Td>
                      <CheckInActions
                        entry={entry}
                        disabled={disabled}
                        onEdit={onEdit}
                        onDelete={onDelete}
                      />
                    </Table.Td>
                  </Table.Tr>
                ))}
              </Table.Tbody>
            </Table>
          </Table.ScrollContainer>
        )}
      </Stack>
    </Card>
  )
}

type CheckInActionsProps = Omit<CheckInsCardProps, 'measurements'> & { entry: BodyMeasurement }

/**
 * A check-in's Edit and Delete, in a menu. Its items close with it, so the dialogs they open take
 * the menu's button as their trigger, and focus comes back to it.
 */
function CheckInActions({ entry, disabled, onEdit, onDelete }: CheckInActionsProps) {
  const button = useRef<HTMLButtonElement>(null)

  return (
    <Menu position="bottom-end">
      <Menu.Target>
        <ActionIcon
          ref={button}
          variant="subtle"
          color="gray"
          aria-label={`Actions for the check-in for ${formatDay(entry.date)}`}
          disabled={disabled}
        >
          <EllipsisVertical size={16} />
        </ActionIcon>
      </Menu.Target>
      <Menu.Dropdown>
        <Menu.Item
          leftSection={<Pencil size={14} />}
          onClick={() => {
            if (button.current) onEdit(entry, button.current)
          }}
        >
          Edit
        </Menu.Item>
        <Menu.Item
          color="red.9"
          leftSection={<Trash2 size={14} />}
          onClick={() => {
            if (button.current) onDelete(entry, button.current)
          }}
        >
          Delete
        </Menu.Item>
      </Menu.Dropdown>
    </Menu>
  )
}

function Figure({ label, note, children }: { label: string; note?: string; children: ReactNode }) {
  return (
    <Stack gap={2}>
      <Text component="dt" size="xs" c="gray.7">
        {label}
      </Text>
      <Text component="dd" size="xl" fw={600} m={0}>
        {children}
      </Text>
      {note && (
        <Text component="dd" size="xs" c="gray.7" m={0}>
          {note}
        </Text>
      )}
    </Stack>
  )
}

/** A figure that has no value yet, set apart from numbers. */
function Unset({ children }: { children: ReactNode }) {
  return (
    <Text span fw={500} c="gray.7">
      {children}
    </Text>
  )
}
