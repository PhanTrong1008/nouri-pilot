import { Alert, Button } from '@mantine/core'
import { Plus } from 'lucide-react'
import { DateControls } from '@/features/day/date-controls'
import { WeekStrip } from '@/features/day/week-strip'
import { formatDay } from '@/features/meals/meal-values'
import { PageHeader } from '@/features/shell/page-header'

type DayHeaderProps = {
  date: string
  today: string
  /** Opens the meal dialog; the Log meal button is its trigger. */
  onLogMeal?: (trigger: HTMLElement) => void
  /** A write is running. */
  disabled?: boolean
  /** Why the latest refresh failed, while the page still shows the day it had. */
  refreshError?: string | undefined
}

/**
 * The top of a day page (/overview, /meals): the title with the day, the date controls, Log meal and
 * the week strip. They need only the URL's date, so the loading and error states keep them and the
 * day can still be changed there. Without onLogMeal (loading, error) Log meal stays in place,
 * disabled, so the controls never move when the page arrives.
 */
export function DayHeader({ date, today, onLogMeal, disabled, refreshError }: DayHeaderProps) {
  return (
    <>
      <PageHeader
        subtitle={date === today ? `Today, ${formatDay(date)}` : formatDay(date)}
        actions={
          <>
            <DateControls date={date} today={today} />
            <Button
              leftSection={<Plus size={16} />}
              disabled={disabled || !onLogMeal}
              onClick={(event) => onLogMeal?.(event.currentTarget)}
            >
              Log meal
            </Button>
          </>
        }
      />
      <WeekStrip date={date} today={today} />
      {/* A failed refresh after a write could look like a lost meal and invite a duplicate. */}
      {refreshError !== undefined && (
        <Alert color="red">Could not refresh this day: {refreshError}</Alert>
      )}
    </>
  )
}
