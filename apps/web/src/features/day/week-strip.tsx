import { Box, Button, SimpleGrid, Stack, Text, VisuallyHidden } from '@mantine/core'
import { ButtonLink } from '@/components/router-links'
import { isLoggableDate, weekOf } from '@/features/day/week'

// The dates are calendar days: read and written in UTC, so no zone ever shifts them.
const utc = (date: string) => new Date(`${date}T00:00:00Z`)
const format = (options: Intl.DateTimeFormatOptions) =>
  new Intl.DateTimeFormat('en-US', { ...options, timeZone: 'UTC' })
const weekdayName = format({ weekday: 'short' })
const dayNumber = format({ day: 'numeric' })
const monthAndYear = format({ month: 'long', year: 'numeric' })
const shortDay = format({ month: 'short', day: 'numeric' })
const shortDayAndYear = format({ month: 'short', day: 'numeric', year: 'numeric' })

/** The selected day's Monday-to-Sunday week, one link per day. */
export function WeekStrip({ date, today }: { date: string; today: string }) {
  const days = weekOf(date)
  const first = days[0] ?? date
  const last = days[6] ?? date
  // The first day's year too when the week spans New Year: 'Dec 28, 2026 to Jan 3, 2027'.
  const firstDay = first.slice(0, 4) === last.slice(0, 4) ? shortDay : shortDayAndYear
  const range = `${firstDay.format(utc(first))} to ${shortDayAndYear.format(utc(last))}`

  return (
    <nav aria-label={`Week of ${range}`}>
      <SimpleGrid component="ol" cols={7} spacing="xs" m={0} p={0}>
        {days.map((day) => (
          // display block drops the list's number markers.
          <Box component="li" key={day} display="block" miw={0}>
            <DayCell day={day} isSelected={day === date} isToday={day === today} />
          </Box>
        ))}
      </SimpleGrid>
    </nav>
  )
}

type DayCellProps = { day: string; isSelected: boolean; isToday: boolean }

function DayCell({ day, isSelected, isToday }: DayCellProps) {
  const loggable = isLoggableDate(day)
  // Every cell keeps the marker row, so the strip has one height whichever day is today.
  const content = (
    <Stack gap={0} align="center">
      <Text span size="xs" fw={500} tt="uppercase">
        {weekdayName.format(utc(day))}
      </Text>{' '}
      <Text span size="lg" fw={600}>
        {dayNumber.format(utc(day))}
      </Text>
      <VisuallyHidden>
        {` ${monthAndYear.format(utc(day))}${isToday ? ', today' : ''}${loggable ? '' : ', not loggable'}`}
      </VisuallyHidden>
      <Text span size="xs" fw={600} h={16} aria-hidden>
        {isToday && 'Today'}
      </Text>
    </Stack>
  )
  // The cell's three lines need more than a button's one-line height, and seven across leave no
  // room for its side padding.
  const shape = { fullWidth: true, h: 'auto', px: 0, py: 'xs' } as const

  if (!loggable) {
    return (
      <Button disabled {...shape}>
        {content}
      </Button>
    )
  }

  return (
    // Filled marks the selected day and outline today. The selection decides aria-current: TanStack
    // sets it only on an exactly matching link, which the today link (no date) is not when the URL
    // names today's date; exact matching is still needed, or the today link would match every day
    // and claim aria-current.
    <ButtonLink
      to="."
      search={(prev) => ({ ...prev, date: isToday ? undefined : day })}
      activeOptions={{ exact: true }}
      aria-current={isSelected ? 'page' : undefined}
      variant={isSelected ? 'filled' : isToday ? 'outline' : 'default'}
      {...shape}
    >
      {content}
    </ButtonLink>
  )
}
