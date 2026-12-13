import { Alert, Button, Card, Grid, Group, Skeleton, Stack, VisuallyHidden } from '@mantine/core'
import { useSuspenseQuery } from '@tanstack/react-query'
import {
  createFileRoute,
  type ErrorComponentProps,
  redirect,
  useRouter,
} from '@tanstack/react-router'
import { CircleAlert, Plus } from 'lucide-react'
import { CheckInsCard, CurrentMeasurementsCard, WeightCard } from '@/features/body/body-cards'
import { useBodyEditor } from '@/features/body/use-body-editor'
import { DaySearchSchema } from '@/features/day/day-search'
import { localDateOf } from '@/features/meals/meal-values'
import { PageHeader } from '@/features/shell/page-header'
import { announce } from '@/features/shell/status-message'
import { trackingSource } from '@/features/tracking/tracking-source'
import { useGoalsEditor } from '@/features/tracking/use-goals-editor'
import { getSession } from '@/lib/auth'

const subtitle = 'Weight, height, body fat and girths: one check-in per day'

export const Route = createFileRoute('/body')({
  staticData: { title: 'Body metrics' },
  // Only ?demo=true: the page shows every check-in, not one day.
  validateSearch: DaySearchSchema.pick({ demo: true }),
  // The demo needs no account; anything else is the signed-in user's own data.
  beforeLoad: async ({ search }) => {
    if (!search.demo && !(await getSession())) throw redirect({ to: '/sign-in' })
  },
  loaderDeps: ({ search }) => ({ demo: search.demo }),
  loader: ({ context, deps }) => {
    const source = trackingSource(deps.demo)
    return Promise.all([
      context.queryClient.ensureQueryData(source.goals),
      context.queryClient.ensureQueryData(source.measurements),
    ])
  },
  pendingComponent: BodyPending,
  errorComponent: BodyError,
  component: BodyPage,
})

function BodyPage() {
  const { demo } = Route.useLoaderDeps()
  const today = localDateOf(new Date())
  const source = trackingSource(demo)
  const goals = useSuspenseQuery(source.goals).data
  const { measurements } = useSuspenseQuery(source.measurements).data
  const editor = useBodyEditor({ source, measurements, today, announce })
  const goalsEditor = useGoalsEditor({ source, announce })
  const pending = editor.pending || goalsEditor.pending

  return (
    <Stack gap="lg">
      <PageHeader
        subtitle={subtitle}
        actions={
          <Button
            leftSection={<Plus size={16} />}
            disabled={pending}
            onClick={(event) => editor.openLog(event.currentTarget)}
          >
            Log a check-in
          </Button>
        }
      />
      {/* Side by side on a wide screen, as on the Overview. */}
      <Grid gap="lg" align="flex-start">
        <Grid.Col span={{ base: 12, lg: 8 }}>
          <WeightCard
            measurements={measurements}
            goalKg={goals.weightKg}
            disabled={pending}
            onEditGoal={(trigger) => goalsEditor.open('weight', goals, trigger)}
          />
        </Grid.Col>
        <Grid.Col span={{ base: 12, lg: 4 }}>
          <CurrentMeasurementsCard measurements={measurements} />
        </Grid.Col>
      </Grid>
      <CheckInsCard
        measurements={measurements}
        disabled={pending}
        onEdit={editor.openEdit}
        onDelete={editor.askDelete}
      />
      {editor.dialogs}
      {goalsEditor.dialogs}
    </Stack>
  )
}

/** The page while its check-ins load: the real header, then the cards' shapes. */
function BodyPending() {
  return (
    <Stack gap="lg">
      <PageHeader subtitle={subtitle} />
      <Stack role="status" gap="lg">
        <VisuallyHidden>Loading your body metrics…</VisuallyHidden>
        <Grid gap="lg" align="flex-start">
          {[
            { span: 8, height: 288 },
            { span: 4, height: 224 },
          ].map(({ span, height }) => (
            <Grid.Col key={span} span={{ base: 12, lg: span }}>
              <Card withBorder padding="lg">
                <Stack gap="lg">
                  <Skeleton height={24} width={144} />
                  <Skeleton height={height} />
                </Stack>
              </Card>
            </Grid.Col>
          ))}
        </Grid>
      </Stack>
    </Stack>
  )
}

/** The check-ins or goals could not be loaded: the header stays, and Try again reruns the loader. */
function BodyError({ error }: ErrorComponentProps) {
  const router = useRouter()

  return (
    <Stack gap="lg">
      <PageHeader subtitle={subtitle} />
      <Alert
        color="red"
        title="Your body metrics could not be loaded"
        icon={<CircleAlert size={20} />}
      >
        {error instanceof Error ? error.message : 'Something went wrong.'}
      </Alert>
      {/* Outside the alert, whose overflow would clip the button's focus outline. */}
      <Group>
        <Button variant="default" onClick={() => void router.invalidate()}>
          Try again
        </Button>
      </Group>
    </Stack>
  )
}
