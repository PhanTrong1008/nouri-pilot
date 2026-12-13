import { Stack } from '@mantine/core'
import { useSuspenseQuery } from '@tanstack/react-query'
import { createFileRoute, redirect } from '@tanstack/react-router'
import { DayError } from '@/features/day/day-error'
import { DayHeader } from '@/features/day/day-header'
import { DayPending } from '@/features/day/day-pending'
import { DaySearchSchema } from '@/features/day/day-search'
import { DayTotals } from '@/features/meals/day-totals'
import { FoodDiary } from '@/features/meals/food-diary'
import { mealSource } from '@/features/meals/meal-source'
import { localDateOf } from '@/features/meals/meal-values'
import { useMealEditor } from '@/features/meals/use-meal-editor'
import { announce } from '@/features/shell/status-message'
import { trackingSource } from '@/features/tracking/tracking-source'
import { getSession } from '@/lib/auth'

export const Route = createFileRoute('/meals')({
  staticData: { title: 'Food diary' },
  validateSearch: DaySearchSchema,
  // The demo needs no account; anything else is the signed-in user's own data.
  beforeLoad: async ({ search }) => {
    if (!search.demo && !(await getSession())) throw redirect({ to: '/sign-in' })
  },
  // Today on this device, so a plain link to /meals always opens today.
  loaderDeps: ({ search }) => ({ date: search.date ?? localDateOf(new Date()), demo: search.demo }),
  loader: ({ context, deps }) =>
    Promise.all([
      context.queryClient.ensureQueryData(mealSource(deps.demo).day(deps.date)),
      context.queryClient.ensureQueryData(trackingSource(deps.demo).goals),
    ]),
  pendingComponent: () => <DayPending page="meals" />,
  errorComponent: DayError,
  component: FoodDiaryPage,
})

function FoodDiaryPage() {
  const { date, demo } = Route.useLoaderDeps()
  const today = localDateOf(new Date())
  const source = mealSource(demo)
  const day = useSuspenseQuery(source.day(date))
  const goals = useSuspenseQuery(trackingSource(demo).goals).data
  const editor = useMealEditor({ source, date, announce })

  return (
    <Stack gap="lg">
      <DayHeader
        date={date}
        today={today}
        onLogMeal={(trigger) => editor.openCreate(undefined, trigger)}
        disabled={editor.pending}
        refreshError={day.isRefetchError ? day.error.message : undefined}
      />
      <DayTotals totals={day.data.totals} goals={goals} />
      <FoodDiary
        day={day.data}
        disabled={editor.pending}
        onAdd={editor.openCreate}
        onEdit={editor.openEdit}
        onDelete={editor.askDelete}
      />
      {editor.dialogs}
    </Stack>
  )
}
