import { Alert, Button, Group, Stack } from '@mantine/core'
import { type ErrorComponentProps, useRouter, useSearch } from '@tanstack/react-router'
import { CircleAlert } from 'lucide-react'
import { DayHeader } from '@/features/day/day-header'
import { localDateOf } from '@/features/meals/meal-values'

/**
 * A day page whose data could not be loaded: the day's meals, the goals, or on the Overview the body
 * check-ins. It keeps the header and week strip, so the failed day is named and another one is a
 * click away; Try again reruns the loader.
 */
export function DayError({ error }: ErrorComponentProps) {
  const router = useRouter()
  // Today on this device, as in the routes' loaderDeps.
  const today = localDateOf(new Date())
  const { date = today } = useSearch({ strict: false })

  return (
    <Stack gap="lg">
      <DayHeader date={date} today={today} />
      <Alert color="red" title="This day could not be loaded" icon={<CircleAlert size={20} />}>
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
