import { LineChart } from '@mantine/charts'
import '@mantine/charts/styles.css'
import { Divider, Group, Stack, Text } from '@mantine/core'
import { type Dated, formatMeasure } from '@/features/body/body-values'
import { formatDay } from '@/features/meals/meal-values'

/** One weigh-in, placed on a time axis: `time` is its day at UTC midnight, in milliseconds. */
type Point = Dated & { time: number }

const tickDay = new Intl.DateTimeFormat('en-US', {
  month: 'short',
  day: 'numeric',
  timeZone: 'UTC',
})
const tickKg = new Intl.NumberFormat('en-US', { maximumFractionDigits: 1 })

/**
 * Weight over time, oldest first, with the goal as a dashed line. Days are spaced by the calendar,
 * so a week without weigh-ins shows as a gap. body-cards.tsx loads this module lazily: with the
 * week chart, it is the only module that imports @mantine/charts.
 */
export function WeightChart({ weights, goalKg }: { weights: Dated[]; goalKg: number | null }) {
  const points: Point[] = weights.map((weight) => ({
    ...weight,
    time: Date.parse(`${weight.date}T00:00:00Z`),
  }))

  return (
    <Stack gap={0}>
      <LineChart
        h={224}
        data={points}
        dataKey="time"
        series={[{ name: 'value', label: 'Weight', color: 'teal' }]}
        curveType="monotone"
        valueFormatter={(kg) => formatMeasure(kg, 'kg')}
        xAxisProps={{
          type: 'number',
          scale: 'time',
          domain: ['dataMin', 'dataMax'],
          ticks: points.map(({ time }) => time),
          minTickGap: 16,
          tickFormatter: (time: number) => tickDay.format(time),
        }}
        // A fixed width: "auto" measured the ticks before the domain rounded them and clipped
        // their first digit. 36px fits three digits.
        yAxisProps={{
          width: 36,
          // Whole kilograms, at least one beyond the data. Without allowDecimals={false}, Recharts
          // splits a small range into steps like 0.75 kg.
          domain: [(min: number) => Math.floor(min - 1), (max: number) => Math.ceil(max + 1)],
          allowDecimals: false,
          tickFormatter: (kg: number) => tickKg.format(kg),
        }}
        tooltipProps={{
          labelFormatter: (_time, payload) => {
            const point: Point | undefined = payload[0]?.payload
            return point ? formatDay(point.date) : ''
          },
        }}
        referenceLines={
          goalKg === null
            ? []
            : [
                // extendDomain: by default the line is dropped when every weight is above the goal.
                { y: goalKg, color: 'gray.7', strokeDasharray: '4 4', ifOverflow: 'extendDomain' },
              ]
        }
        lineChartProps={{
          title: 'Weight over time',
          desc: 'Each point is one weigh-in. The check-ins list on this page has the same values.',
        }}
      />
      {/* Mantine's legend lists only the series; this one names the goal line too. */}
      <Group gap="md" h={20}>
        <Group gap={6}>
          <Divider color="teal" size="sm" w={16} />
          <Text size="xs" c="gray.7">
            Weight
          </Text>
        </Group>
        {goalKg !== null && (
          <Group gap={6}>
            <Divider variant="dashed" color="gray.7" size="sm" w={16} />
            <Text size="xs" c="gray.7">
              Goal
            </Text>
          </Group>
        )}
      </Group>
    </Stack>
  )
}
