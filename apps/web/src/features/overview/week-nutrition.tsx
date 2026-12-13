import {
  Alert,
  Button,
  DataList,
  SimpleGrid,
  Skeleton,
  Stack,
  Table,
  Text,
  VisuallyHidden,
} from '@mantine/core'
import type { Goals } from '@nouri-pilot/contracts'
import { useQueries } from '@tanstack/react-query'
import { ChartNoAxesColumn, CircleAlert } from 'lucide-react'
import { lazy, type ReactNode, Suspense } from 'react'
import { isLoggableDate, weekOf } from '@/features/day/week'
import type { MealSource } from '@/features/meals/meal-source'
import { formatDay, totalLabel } from '@/features/meals/meal-values'
import {
  amountLabel,
  daysLoggedLabel,
  summarizeWeek,
  type WeekDay,
  type WeekSummary,
  weekDay,
  weekSentence,
} from '@/features/overview/nutrition-math'
import type { WeekChartRow } from '@/features/overview/week-chart'

// @mantine/charts and the Recharts under it are the app's largest dependency. Only lazy chart
// modules import them (this one, and the weight chart on Body metrics), so the Day view never
// downloads them: import nothing but types from week-chart.tsx here.
const WeekChart = lazy(() =>
  import('@/features/overview/week-chart').then(({ WeekChart }) => ({ default: WeekChart })),
)

const dayWithoutMeals = {
  empty: 'No meals logged',
  upcoming: 'Upcoming',
  unavailable: 'Not loggable',
} as const

function dayLabel(day: WeekDay): string {
  return day.status === 'logged'
    ? totalLabel(day.totals.energyKcal, 'kcal')
    : dayWithoutMeals[day.status]
}

type WeekNutritionProps = {
  date: string
  today: string
  goals: Goals
  source: MealSource
}

/** The selected week: calories per day as a chart, a summary, and the same days as a table. */
export function WeekNutrition({ date, today, goals, source }: WeekNutritionProps) {
  const dates = weekOf(date)
  // The API refuses days outside MEAL_LIMITS, so the first and last weeks never ask for them. The
  // selected day is already in the cache.
  const loggable = dates.filter(isLoggableDate)
  // shortcut: the API reads one day at a time, so the week costs up to 7 GETs when it opens, and
  // every write refetches all 7 before its pending state ends. A range read (GET
  // /api/v1/meals?from=&to= with per-day totals) would make it one request.
  const results = useQueries({ queries: loggable.map((day) => source.day(day)) })

  if (results.some((result) => result.isPending)) return <Skeleton height={152} />
  const error = results.find((result) => result.error)?.error
  if (error) {
    return (
      // The button sits outside the alert, whose overflow would clip its focus outline.
      <Stack gap="sm" align="flex-start">
        <Alert color="red" icon={<CircleAlert size={20} />} w="100%">
          This week could not be loaded: {error.message}
        </Alert>
        <Button
          variant="default"
          size="xs"
          onClick={() => {
            for (const result of results) if (result.isError) void result.refetch()
          }}
        >
          Try again
        </Button>
      </Stack>
    )
  }

  const days = dates.map((day) => weekDay(day, today, results[loggable.indexOf(day)]?.data))
  const goalKcal = goals.energyKcal
  const summary = summarizeWeek(days, today, goalKcal)
  const rows: WeekChartRow[] = days.map((day) => ({
    date: day.date,
    energy: day.status === 'logged' ? day.totals.energyKcal.sum : null,
    label: dayLabel(day),
  }))

  return (
    // The summary sits beside the chart on a wide card and under it on a narrow one: the grid
    // follows its own width (a container query), not the window's.
    <SimpleGrid type="container" cols={{ base: 1, '48rem': 2 }} spacing="xl" verticalSpacing="md">
      {summary.logged === 0 ? (
        // An empty frame of axes would look broken; this keeps the chart's 152px, so switching
        // Day and Week never changes the card's height. The summary says why it is empty.
        <Stack h={152} align="center" justify="center" gap="xs" bg="gray.0" bdrs="md" c="gray.7">
          <ChartNoAxesColumn size={20} />
          <Text>Nothing to chart yet</Text>
        </Stack>
      ) : (
        <Suspense fallback={<Skeleton height={152} />}>
          <WeekChart rows={rows} goalKcal={goalKcal} />
        </Suspense>
      )}
      <WeekSummaryList summary={summary} />
      {/* The chart's numbers for screen readers, every day included. VisuallyHidden sits on a
          wrapper: a table grows to fit its content whatever its width, and would widen the page. */}
      <VisuallyHidden>
        <Table>
          <Table.Caption>Calories eaten per day</Table.Caption>
          <Table.Thead>
            <Table.Tr>
              <Table.Th scope="col">Day</Table.Th>
              <Table.Th scope="col">Calories eaten</Table.Th>
            </Table.Tr>
          </Table.Thead>
          <Table.Tbody>
            {rows.map((row) => (
              <Table.Tr key={row.date}>
                <Table.Th scope="row">{formatDay(row.date)}</Table.Th>
                <Table.Td>{row.label}</Table.Td>
              </Table.Tr>
            ))}
          </Table.Tbody>
        </Table>
      </VisuallyHidden>
    </SimpleGrid>
  )
}

function WeekSummaryList({ summary }: { summary: WeekSummary }) {
  const { averages } = summary
  const perLoggedDay = <VisuallyHidden component="span"> per logged day</VisuallyHidden>

  return (
    <Stack gap="sm">
      {summary.counted > 0 && (
        // Wide enough for the longest label, 'Average per logged day', so the values line up.
        <DataList labelWidth={176}>
          <Figure label="Days logged">{daysLoggedLabel(summary)}</Figure>
          {averages && (
            <>
              <Figure label="Total">{amountLabel(summary.totals.energyKcal, 'kcal')}</Figure>
              {/* Days without meals are left out of every average, as the labels say. */}
              <Figure label="Average per logged day">
                {amountLabel(averages.energyKcal, 'kcal')}
              </Figure>
              <Figure label={<>Average protein{perLoggedDay}</>}>
                {amountLabel(averages.proteinG, 'g')}
              </Figure>
              <Figure label={<>Average carbs{perLoggedDay}</>}>
                {amountLabel(averages.carbohydrateG, 'g')}
              </Figure>
              <Figure label={<>Average fat{perLoggedDay}</>}>
                {amountLabel(averages.fatG, 'g')}
              </Figure>
            </>
          )}
        </DataList>
      )}
      <Text size="sm" c="gray.7">
        {weekSentence(summary)}
      </Text>
    </Stack>
  )
}

function Figure({ label, children }: { label: ReactNode; children: ReactNode }) {
  return (
    <DataList.Item>
      <DataList.ItemLabel c="gray.7">{label}</DataList.ItemLabel>
      <DataList.ItemValue fw={600}>{children}</DataList.ItemValue>
    </DataList.Item>
  )
}
