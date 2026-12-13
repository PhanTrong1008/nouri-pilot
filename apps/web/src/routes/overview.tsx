import { Grid, Stack } from '@mantine/core'
import { useSuspenseQuery } from '@tanstack/react-query'
import { createFileRoute, redirect, useNavigate } from '@tanstack/react-router'
import { z } from 'zod'
import { latestValue } from '@/features/body/body-values'
import { DayError } from '@/features/day/day-error'
import { DayHeader } from '@/features/day/day-header'
import { DayPending } from '@/features/day/day-pending'
import { DaySearchSchema } from '@/features/day/day-search'
import { FoodDiary } from '@/features/meals/food-diary'
import { mealSource } from '@/features/meals/meal-source'
import { localDateOf } from '@/features/meals/meal-values'
import { useMealEditor } from '@/features/meals/use-meal-editor'
import { ActivityCard } from '@/features/overview/activity-card'
import { AssistantCard } from '@/features/overview/assistant-card'
import { DailyMetricsCard } from '@/features/overview/daily-metrics-card'
import { NutritionOverview } from '@/features/overview/nutrition-overview'
import { announce } from '@/features/shell/status-message'
import { dayTracking } from '@/features/tracking/tracking'
import { trackingSource } from '@/features/tracking/tracking-source'
import { useGoalsEditor } from '@/features/tracking/use-goals-editor'
import { getSession } from '@/lib/auth'

export const Route = createFileRoute('/overview')({
  staticData: { title: 'Overview' },
  validateSearch: DaySearchSchema.extend({
    view: z.enum(['day', 'week']).optional().catch(undefined),
  }),
  // The demo needs no account; anything else is the signed-in user's own data.
  beforeLoad: async ({ search }) => {
    if (!search.demo && !(await getSession())) throw redirect({ to: '/sign-in' })
  },
  // Today on this device, so a plain link to /overview always opens today. The view is not a
  // dependency: switching Day and Week never reloads the route.
  loaderDeps: ({ search }) => ({ date: search.date ?? localDateOf(new Date()), demo: search.demo }),
  loader: ({ context, deps }) => {
    const tracking = trackingSource(deps.demo)
    return Promise.all([
      context.queryClient.ensureQueryData(mealSource(deps.demo).day(deps.date)),
      context.queryClient.ensureQueryData(tracking.goals),
      context.queryClient.ensureQueryData(tracking.measurements),
    ])
  },
  pendingComponent: () => <DayPending page="overview" />,
  errorComponent: DayError,
  component: OverviewPage,
})

function OverviewPage() {
  const { date, demo } = Route.useLoaderDeps()
  const { view = 'day' } = Route.useSearch()
  const navigate = useNavigate({ from: Route.fullPath })
  const today = localDateOf(new Date())
  const source = mealSource(demo)
  const day = useSuspenseQuery(source.day(date))
  const tracking = trackingSource(demo)
  const goals = useSuspenseQuery(tracking.goals).data
  const { measurements } = useSuspenseQuery(tracking.measurements).data
  const { metrics, activity } = dayTracking(demo, date)
  const editor = useMealEditor({ source, date, announce })
  const goalsEditor = useGoalsEditor({ source: tracking, announce })

  return (
    <Stack gap="lg">
      <DayHeader
        date={date}
        today={today}
        onLogMeal={(trigger) => editor.openCreate(undefined, trigger)}
        disabled={editor.pending}
        refreshError={day.isRefetchError ? day.error.message : undefined}
      />
      <NutritionOverview
        day={day.data}
        date={date}
        today={today}
        goals={goals}
        activity={activity}
        view={view}
        // Switching the view keeps the scroll position: only the card's content changes.
        onViewChange={(next) =>
          navigate({
            search: (prev) => ({ ...prev, view: next === 'day' ? undefined : next }),
            resetScroll: false,
          })
        }
        source={source}
        onEditGoals={(trigger) => goalsEditor.open('nutrition', goals, trigger)}
        disabled={goalsEditor.pending}
      />
      {/* Side by side from lg (a 1200px window, which leaves the page 896px beside the
          navbar); otherwise the support column follows. */}
      <Grid gap="lg" align="flex-start">
        <Grid.Col span={{ base: 12, lg: 8 }}>
          <FoodDiary
            day={day.data}
            disabled={editor.pending}
            onAdd={editor.openCreate}
            onEdit={editor.openEdit}
            onDelete={editor.askDelete}
          />
        </Grid.Col>
        <Grid.Col span={{ base: 12, lg: 4 }}>
          <Stack gap="lg">
            <AssistantCard />
            <DailyMetricsCard
              metrics={metrics}
              weight={latestValue(measurements, 'weightKg', date)}
              date={date}
              demo={demo}
            />
            <ActivityCard activity={activity} />
          </Stack>
        </Grid.Col>
      </Grid>
      {editor.dialogs}
      {goalsEditor.dialogs}
    </Stack>
  )
}
