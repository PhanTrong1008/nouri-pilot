import { MEAL_LIMITS } from '@nouri-pilot/contracts'
import { describe, expect, it } from 'vitest'
import { isLoggableDate, weekOf } from '@/features/day/week'
import { shiftDate } from '@/features/meals/meal-values'

describe('weekOf', () => {
  it.each([
    ['a Monday', '2026-12-07', '2026-12-07', '2026-12-13'],
    ['a Sunday', '2026-12-13', '2026-12-07', '2026-12-13'],
    ['a month end', '2026-12-01', '2026-11-30', '2026-12-06'],
    ['a year end', '2026-12-31', '2026-12-28', '2027-01-03'],
    // The US moves its clocks on this Sunday; weeks are counted on dates, never on instants.
    ['a daylight saving change', '2026-03-08', '2026-03-02', '2026-03-08'],
  ])('runs Monday to Sunday around %s (%s)', (_case, date, monday, sunday) => {
    const week = weekOf(date)

    expect(week).toHaveLength(7)
    expect([week[0], week[6]]).toEqual([monday, sunday])
    expect(week).toContain(date)
  })

  it('lists seven consecutive days across a year end', () => {
    expect(weekOf('2027-01-01')).toEqual([
      '2026-12-28',
      '2026-12-29',
      '2026-12-30',
      '2026-12-31',
      '2027-01-01',
      '2027-01-02',
      '2027-01-03',
    ])
  })
})

describe('isLoggableDate', () => {
  it.each([
    [shiftDate(MEAL_LIMITS.firstDate, -1), false],
    [MEAL_LIMITS.firstDate, true],
    [MEAL_LIMITS.lastDate, true],
    [shiftDate(MEAL_LIMITS.lastDate, 1), false],
  ])('reads %s as loggable: %s', (date, loggable) => {
    expect(isLoggableDate(date)).toBe(loggable)
  })
})
