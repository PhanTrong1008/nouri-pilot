import { Card, DataList, Group, Progress, Stack, Text, Title } from '@mantine/core'
import { CalendarClock, Droplets, Footprints, type LucideIcon, Scale } from 'lucide-react'
import type { ReactNode } from 'react'
import { AnchorLink } from '@/components/router-links'
import { type Dated, formatMeasure, formatShortDay } from '@/features/body/body-values'
import type { DailyMetrics } from '@/features/tracking/tracking'

const litreFormat = new Intl.NumberFormat('en-US', { maximumFractionDigits: 2 })
const countFormat = new Intl.NumberFormat('en-US')

/** '1.25 L' for 1250 ml. */
const litres = (millilitres: number) => `${litreFormat.format(millilitres / 1000)} L`

type DailyMetricsCardProps = {
  /** Water and steps; null for an account, since NouriPilot does not track them yet. */
  metrics: DailyMetrics | null
  /** The selected day's weight: the latest weigh-in on or before it, carried forward. */
  weight: Dated | null
  date: string
  /** Carried to the Body metrics link, as the sidebar carries it. */
  demo: true | undefined
}

/** Water, steps and weight on the selected day, with a link to every body measurement. */
export function DailyMetricsCard({ metrics, weight, date, demo }: DailyMetricsCardProps) {
  return (
    <Card withBorder padding="lg">
      <Stack gap="md">
        <Group justify="space-between">
          <Title order={2} size="h4">
            Daily metrics
          </Title>
          <AnchorLink to="/body" search={{ demo }} size="sm">
            Body metrics
          </AnchorLink>
        </Group>
        <DataList orientation="vertical" gap="md">
          {metrics && (
            <>
              <MetricRow
                icon={Droplets}
                label="Water"
                progress={metrics.waterMl / metrics.waterGoalMl}
              >
                <Value>{litres(metrics.waterMl)}</Value> of {litres(metrics.waterGoalMl)}
              </MetricRow>
              <MetricRow
                icon={Footprints}
                label="Steps"
                progress={metrics.steps / metrics.stepsGoal}
              >
                <Value>{countFormat.format(metrics.steps)}</Value> of{' '}
                {countFormat.format(metrics.stepsGoal)}
              </MetricRow>
            </>
          )}
          <MetricRow icon={Scale} label="Weight">
            {weight ? (
              <>
                <Value>{formatMeasure(weight.value, 'kg')}</Value>
                {/* A day without a weigh-in shows the last one, and says when that was. */}
                {weight.date !== date && (
                  <Text span display="block" size="xs">
                    Weighed {formatShortDay(weight.date)}
                  </Text>
                )}
              </>
            ) : (
              'Not weighed yet'
            )}
          </MetricRow>
        </DataList>
        {!metrics && (
          <Group gap="xs" wrap="nowrap" c="gray.7">
            <CalendarClock size={16} />
            <Text size="sm">Water and steps tracking is planned.</Text>
          </Group>
        )}
      </Stack>
    </Card>
  )
}

type MetricRowProps = {
  icon: LucideIcon
  label: string
  /** Share of the day's target; drawn as a bar, clamped at full. The text carries the values. */
  progress?: number
  children: ReactNode
}

/** Label above value: an icon in the label would put the value off its baseline side by side. */
function MetricRow({ icon: Icon, label, progress, children }: MetricRowProps) {
  return (
    <DataList.Item>
      <DataList.ItemLabel c="gray.7">
        <Group gap="xs" wrap="nowrap">
          <Icon size={16} />
          {label}
        </Group>
      </DataList.ItemLabel>
      {/* Full width for the bar: the item lines up its parts by baseline and would not stretch it. */}
      <DataList.ItemValue c="gray.7" w="100%">
        {children}
        {progress !== undefined && (
          <Progress aria-hidden value={Math.min(progress, 1) * 100} size="sm" mt={6} />
        )}
      </DataList.ItemValue>
    </DataList.Item>
  )
}

function Value({ children }: { children: ReactNode }) {
  return (
    <Text span inherit fw={600} c="bright">
      {children}
    </Text>
  )
}
