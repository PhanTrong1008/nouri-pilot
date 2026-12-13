import { BarChart } from '@mantine/charts'
import '@mantine/charts/styles.css'
import { ColorSwatch, Divider, Group, Stack, Text } from '@mantine/core'
import { formatAmount, formatDay } from '@/features/meals/meal-values'

/** One bar: a day of the selected week. */
export type WeekChartRow = {
  date: string
  /** Calories eaten. null for a day without meals: it gets no bar, never a bar at 0. */
  energy: number | null
  /** The day in words: '1,850 kcal', 'at least …', 'No meals logged', 'Upcoming'. */
  label: string
}

type WeekChartProps = {
  rows: WeekChartRow[]
  goalKcal: number | null
}

// en-US like the rest of the interface: toLocaleString() would follow the browser's locale.
const compactNumber = new Intl.NumberFormat('en-US', { notation: 'compact' })
const weekdayName = new Intl.DateTimeFormat('en-US', { weekday: 'short', timeZone: 'UTC' })

/**
 * Calories eaten on each day of the week. Every bar is one day, so the dashed line is the DAILY
 * goal, never a weekly sum of goals. week-nutrition.tsx loads this module lazily: it and the weight
 * chart are the only modules that import @mantine/charts, and with it Recharts.
 */
export function WeekChart({ rows, goalKcal }: WeekChartProps) {
  return (
    // The 132px chart and the 20px legend make 152px, the Day view's height, so the nutrition card
    // keeps its height when the view changes.
    <Stack gap={0}>
      <BarChart
        h={132}
        data={rows}
        dataKey="date"
        series={[{ name: 'energy', label: 'Calories eaten', color: 'teal' }]}
        maxBarWidth={36}
        valueFormatter={(kcal) => formatAmount(kcal, 'kcal')}
        xAxisProps={{
          tickFormatter: (date: string) => weekdayName.format(new Date(`${date}T00:00:00Z`)),
        }}
        yAxisProps={{ tickFormatter: (kcal: number) => compactNumber.format(kcal) }}
        tooltipProps={{ labelFormatter: (date) => formatDay(String(date)) }}
        // extendDomain: the default (discard) hides the line when every day is under the goal. No
        // label in the plot, where it covered the bars that reach the goal: the legend names the line.
        referenceLines={
          goalKcal === null
            ? []
            : [{ y: goalKcal, color: 'gray.7', strokeDasharray: '4 4', ifOverflow: 'extendDomain' }]
        }
        // title and desc name the keyboard-focusable surface of the accessibility layer; without
        // them it is named by its axis ticks.
        barChartProps={{
          title: 'Calories eaten per day',
          desc: 'Each bar is one day. The table after the chart lists the same numbers.',
        }}
      />
      {/* Mantine's legend lists only the series; this one names the goal line too. */}
      <Group gap="md" h={20}>
        <Group gap={6}>
          <ColorSwatch
            color="var(--mantine-color-teal-filled)"
            size={10}
            radius={2}
            withShadow={false}
          />
          <Text size="xs" c="gray.7">
            Calories eaten
          </Text>
        </Group>
        {goalKcal !== null && (
          <Group gap={6}>
            <Divider variant="dashed" color="gray.7" size="sm" w={16} />
            <Text size="xs" c="gray.7">
              Daily goal
            </Text>
          </Group>
        )}
      </Group>
    </Stack>
  )
}
