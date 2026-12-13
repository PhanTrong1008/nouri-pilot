import { Button, Group } from '@mantine/core'
import { LocalDateSchema, MEAL_LIMITS } from '@nouri-pilot/contracts'
import { useNavigate } from '@tanstack/react-router'
import { ChevronLeft, ChevronRight } from 'lucide-react'
import { DayPickerInput } from '@/components/day-picker-input'
import { ActionIconLink } from '@/components/router-links'
import { shiftDate } from '@/features/meals/meal-values'

/**
 * Previous day, Today, next day and a jump to any date, for the day pages (/overview, /meals). Each
 * control changes only ?date= and keeps the page's other search params (?demo=, ?view=). Day links
 * match exactly: with TanStack's default partial match, a link to today (no date) would count as
 * active on every day and claim aria-current.
 */
export function DateControls({ date, today }: { date: string; today: string }) {
  const navigate = useNavigate()
  const isToday = date === today

  // Today has no ?date=, so the page's plain URL always opens the current day.
  const searchDate = (day: string) => (day === today ? undefined : day)

  function jump(day: string | null) {
    // LocalDateSchema accepts only real dates inside MEAL_LIMITS, the days the API takes.
    const target = LocalDateSchema.safeParse(day)
    if (!target.success) return
    void navigate({ to: '.', search: (prev) => ({ ...prev, date: searchDate(target.data) }) })
  }

  return (
    <Group gap="xs" role="group" aria-label="Choose a day">
      {date > MEAL_LIMITS.firstDate && (
        <ActionIconLink
          to="."
          search={(prev) => ({ ...prev, date: searchDate(shiftDate(date, -1)) })}
          activeOptions={{ exact: true }}
          aria-label="Previous day"
          variant="default"
          size="input-sm"
        >
          <ChevronLeft size={18} />
        </ActionIconLink>
      )}
      {/* One button whatever the day: a Today link swapped for a disabled button on arrival would
          drop keyboard focus to the page. data-disabled, not disabled, keeps focus on it. */}
      <Button
        variant="default"
        data-disabled={isToday || undefined}
        aria-disabled={isToday || undefined}
        onClick={() => {
          if (!isToday) void navigate({ to: '.', search: (prev) => ({ ...prev, date: undefined }) })
        }}
      >
        Today
      </Button>
      {date < MEAL_LIMITS.lastDate && (
        <ActionIconLink
          to="."
          search={(prev) => ({ ...prev, date: searchDate(shiftDate(date, 1)) })}
          activeOptions={{ exact: true }}
          aria-label="Next day"
          variant="default"
          size="input-sm"
        >
          <ChevronRight size={18} />
        </ActionIconLink>
      )}
      {/* Picking a day goes there. */}
      <DayPickerInput
        aria-label="Go to date"
        minDate={MEAL_LIMITS.firstDate}
        maxDate={MEAL_LIMITS.lastDate}
        value={date}
        onChange={jump}
      />
    </Group>
  )
}
