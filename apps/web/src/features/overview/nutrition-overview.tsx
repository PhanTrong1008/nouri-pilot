import {
  Anchor,
  Card,
  DataList,
  Group,
  Progress,
  RingProgress,
  SegmentedControl,
  Stack,
  Text,
  ThemeIcon,
  Title,
  VisuallyHidden,
} from '@mantine/core'
import type {
  Goals,
  MealListResponse,
  NutrientTotal,
  NutritionTotals,
} from '@nouri-pilot/contracts'
import { Apple, Flame, Hourglass, type LucideIcon, Target, TriangleAlert } from 'lucide-react'
import { type ReactNode, useId } from 'react'
import type { MealSource } from '@/features/meals/meal-source'
import { foodCount, formatAmount, isUnknownTotal, shownAmount } from '@/features/meals/meal-values'
import {
  amountLabel,
  type GoalProgress,
  goalProgress,
  remainingLabel,
} from '@/features/overview/nutrition-math'
import { WeekNutrition } from '@/features/overview/week-nutrition'
import type { ActivityEntry } from '@/features/tracking/tracking'

export type NutritionView = 'day' | 'week'

export type NutritionOverviewProps = {
  /** The selected day's meals and totals. */
  day: MealListResponse
  date: string
  today: string
  /** The same goals for every day; each is null when it is not set. */
  goals: Goals
  activity: readonly ActivityEntry[] | null
  view: NutritionView
  onViewChange: (view: NutritionView) => void
  /** The week view reads the selected week's other days through it. */
  source: MealSource
  /** Opens the daily goals dialog; focus returns to `trigger`. */
  onEditGoals: (trigger: HTMLElement) => void
  /** A write is running, so the goals cannot be edited yet. */
  disabled: boolean
}

const views = [
  { label: 'Day', value: 'day' },
  { label: 'Week', value: 'week' },
]

/** Calories & nutrition: the selected day against its daily goals, or the selected week. */
export function NutritionOverview({
  day,
  date,
  today,
  goals,
  activity,
  view,
  onViewChange,
  source,
  onEditGoals,
  disabled,
}: NutritionOverviewProps) {
  const headingId = useId()
  const goalList = goalSummary(goals)

  return (
    <Card withBorder padding="lg" component="section" aria-labelledby={headingId}>
      <Stack gap="lg">
        <Group justify="space-between" align="flex-start">
          <Stack gap={4}>
            <Title order={2} size="h4" id={headingId}>
              Calories & nutrition
            </Title>
            <Group gap="xs">
              {/* Goals are per day, and the label says so wherever one appears. */}
              <Text size="sm" c="gray.7">
                {goalList ? `Daily goal: ${goalList}` : 'No daily goals yet.'}
              </Text>
              {/* Underlined: colour alone would not tell it from the text (WCAG 1.4.1). */}
              <Anchor
                component="button"
                type="button"
                size="sm"
                underline="always"
                disabled={disabled}
                onClick={(event) => onEditGoals(event.currentTarget)}
              >
                {goalList ? 'Edit goals' : 'Set goals'}
              </Anchor>
            </Group>
          </Stack>
          <SegmentedControl
            aria-labelledby={headingId}
            data={views}
            value={view}
            onChange={(value) => {
              if (value === 'day' || value === 'week') onViewChange(value)
            }}
          />
        </Group>
        {view === 'day' ? (
          <DayNutrition totals={day.totals} goals={goals} activity={activity} />
        ) : (
          <WeekNutrition date={date} today={today} goals={goals} source={source} />
        )}
      </Stack>
    </Card>
  )
}

/** '2,000 kcal · 120 g protein · 65 g fat': the goals that are set, or null when none is. */
function goalSummary(goals: Goals): string | null {
  const parts = [
    goals.energyKcal !== null && formatAmount(goals.energyKcal, 'kcal'),
    ...macros.map(
      ({ nutrient, label }) =>
        goals[nutrient] !== null && `${formatAmount(goals[nutrient], 'g')} ${label.toLowerCase()}`,
    ),
  ].filter(Boolean)
  return parts.length > 0 ? parts.join(' · ') : null
}

type DayNutritionProps = {
  totals: NutritionTotals
  goals: Goals
  activity: readonly ActivityEntry[] | null
}

/** The ring and its figures, then the macros: beside them on a wide card, below on a narrow one. */
function DayNutrition({ totals, goals, activity }: DayNutritionProps) {
  const energy =
    goals.energyKcal === null ? null : goalProgress(totals.energyKcal, goals.energyKcal, 'kcal')

  return (
    <Group gap="xl">
      <CalorieRing eaten={totals.energyKcal} fraction={energy?.fraction ?? null} />
      <Stack gap="sm">
        <Figure icon={Target} label="Daily goal">
          {goals.energyKcal === null ? (
            <Unset>Not set</Unset>
          ) : (
            formatAmount(goals.energyKcal, 'kcal')
          )}
        </Figure>
        <Figure icon={Hourglass} label="Remaining">
          {energy ? <Remaining progress={energy} /> : <Unset>Needs a goal</Unset>}
        </Figure>
        {/* Shown apart: remaining calories never add activity back. */}
        <Figure icon={Flame} label="Activity">
          {activity === null ? (
            <Unset>Not tracked yet</Unset>
          ) : activity.length === 0 ? (
            <Unset>Nothing recorded</Unset>
          ) : (
            `${formatAmount(
              activity.reduce((sum, entry) => sum + entry.energyKcal, 0),
              'kcal',
            )} burned`
          )}
        </Figure>
      </Stack>
      <MacroProgress totals={totals} goals={goals} />
    </Group>
  )
}

// The kcal shown everywhere (shownAmount), without its unit: 'kcal eaten' is written under it.
const wholeNumber = new Intl.NumberFormat('en-US', { maximumFractionDigits: 0 })

/** Calories eaten, inside a ring filled toward the daily goal; without a goal, only the track. */
function CalorieRing({ eaten, fraction }: { eaten: NutrientTotal; fraction: number | null }) {
  const unknown = isUnknownTotal(eaten, 'kcal')

  return (
    <RingProgress
      size={152}
      thickness={12}
      roundCaps
      sections={fraction !== null && fraction > 0 ? [{ value: fraction * 100, color: 'teal' }] : []}
      // The figures beside the ring carry its values.
      attributes={{ svg: { 'aria-hidden': true } }}
      label={
        <Stack gap={0} align="center">
          <ThemeIcon variant="transparent" size="sm">
            <Apple size={16} />
          </ThemeIcon>
          {eaten.unknownItems > 0 && !unknown && (
            <Text size="xs" c="gray.7">
              at least
            </Text>
          )}
          <Text fz="h2" fw={700} lh={1.2}>
            {unknown ? (
              // The diary's mark for a value nobody entered; the word would not fit the ring.
              <>
                <span aria-hidden="true">—</span>
                <VisuallyHidden component="span">Unknown</VisuallyHidden>
              </>
            ) : (
              wholeNumber.format(shownAmount(eaten.sum, 'kcal'))
            )}
          </Text>
          <Text size="xs" c="gray.7">
            kcal eaten
          </Text>
        </Stack>
      }
    />
  )
}

type FigureProps = { icon: LucideIcon; label: string; children: ReactNode }

/** One figure, its own description list: the icon beside it may not sit inside one. */
function Figure({ icon: Icon, label, children }: FigureProps) {
  return (
    <Group gap="sm" wrap="nowrap">
      <ThemeIcon variant="light" size={32} radius="md">
        <Icon size={16} />
      </ThemeIcon>
      <DataList orientation="vertical">
        <DataList.Item>
          <DataList.ItemLabel fz="xs" c="gray.7">
            {label}
          </DataList.ItemLabel>
          <DataList.ItemValue fw={600}>{children}</DataList.ItemValue>
        </DataList.Item>
      </DataList>
    </Group>
  )
}

/** A figure that has no value yet, set apart from numbers. */
function Unset({ children }: { children: ReactNode }) {
  return (
    <Text span inherit fw={500} c="gray.7">
      {children}
    </Text>
  )
}

function Remaining({ progress }: { progress: GoalProgress }) {
  if (!progress.over) return remainingLabel(progress, 'kcal')
  return (
    <Group gap={4} c="red.9" wrap="nowrap">
      <TriangleAlert size={16} />
      {remainingLabel(progress, 'kcal')}
    </Group>
  )
}

const macros = [
  { nutrient: 'proteinG', label: 'Protein', color: 'teal' },
  { nutrient: 'carbohydrateG', label: 'Carbs', color: 'orange' },
  { nutrient: 'fatG', label: 'Fat', color: 'grape' },
] as const

/** Each macro in two rows (label and amounts, then the bar), so three fit beside the ring. */
function MacroProgress({ totals, goals }: { totals: NutritionTotals; goals: Goals }) {
  return (
    <Stack component="ul" gap="md" miw={256} flex={1} m={0} p={0}>
      {macros.map(({ nutrient, label, color }) => {
        const eaten = totals[nutrient]
        const goal = goals[nutrient]
        const target = goal === null ? null : { goal, progress: goalProgress(eaten, goal, 'g') }
        return (
          <Stack component="li" key={nutrient} gap={6}>
            <Group justify="space-between" align="baseline" gap="sm">
              <Text size="sm" fw={500}>
                {label}
              </Text>
              <Text size="sm" c="gray.7">
                <Text span inherit fw={500} c="bright">
                  {amountLabel(eaten, 'g')}
                </Text>
                {target ? (
                  <>
                    {` of ${formatAmount(target.goal, 'g')} · `}
                    <Text
                      span
                      inherit
                      fw={target.progress.over ? 500 : undefined}
                      c={target.progress.over ? 'red.9' : undefined}
                    >
                      {remainingLabel(target.progress, 'g')}
                    </Text>
                  </>
                ) : (
                  ` · ${eaten.unknownItems > 0 ? `${foodCount(eaten.unknownItems)} unknown` : 'No target'}`
                )}
              </Text>
            </Group>
            {/* No track without a target: an empty one reads as 0% of a goal that does not
                exist. The ring keeps its track, which frames the number. The text above carries
                the values, so the bar is hidden from screen readers. */}
            {target && (
              <Progress
                aria-hidden
                value={target.progress.fraction * 100}
                color={color}
                size="sm"
              />
            )}
          </Stack>
        )
      })}
    </Stack>
  )
}
