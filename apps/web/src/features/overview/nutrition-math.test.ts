import type { Meal, MealListResponse, NutrientTotal, NutritionTotals } from '@nouri-pilot/contracts'
import { describe, expect, it } from 'vitest'
import { weekOf } from '@/features/day/week'
import {
  amountLabel,
  daysLoggedLabel,
  goalProgress,
  remainingLabel,
  summarizeWeek,
  weekDay,
  weekSentence,
} from '@/features/overview/nutrition-math'

const known = (sum: number): NutrientTotal => ({ sum, unknownItems: 0 })
const partly = (sum: number, unknownItems: number): NutrientTotal => ({ sum, unknownItems })

/** A day's totals: its calories and the same grams of protein, carbohydrate and fat. */
function dayTotals(energy: NutrientTotal, grams = known(0)): NutritionTotals {
  return { energyKcal: energy, proteinG: grams, carbohydrateG: grams, fatG: grams }
}

const meal: Meal = {
  id: '00000000-0000-4000-8000-000000000001',
  mealType: 'lunch',
  eatenAt: '2026-12-01T12:00:00.000Z',
  timezone: 'Europe/Berlin',
  localDate: '2026-12-01',
  localTime: '13:00',
  version: '1',
  items: [],
}

/** What the API answers for a day: no meals means zero totals with nothing unknown. */
function list(date: string, totals?: NutritionTotals): MealListResponse {
  return totals ? { date, meals: [meal], totals } : { date, meals: [], totals: dayTotals(known(0)) }
}

/** The week of Monday 2026-11-30 to Sunday 2026-12-06, read on `today`. */
function week(today: string, totals: (NutritionTotals | undefined)[], goalKcal: number | null) {
  const days = weekOf('2026-11-30').map((date, index) =>
    weekDay(date, today, list(date, totals[index])),
  )
  return summarizeWeek(days, today, goalKcal)
}

describe('goalProgress and remainingLabel', () => {
  it('measures calories eaten against the daily goal', () => {
    const progress = goalProgress(known(1420), 2000, 'kcal')

    expect(progress).toEqual({ fraction: 0.71, remaining: 580, over: false, lowerBound: false })
    expect(remainingLabel(progress, 'kcal')).toBe('580 kcal left')
  })

  it('clamps only the track: an overage is reported in full', () => {
    const progress = goalProgress(known(2120), 2000, 'kcal')

    expect(progress).toEqual({ fraction: 1, remaining: -120, over: true, lowerBound: false })
    expect(remainingLabel(progress, 'kcal')).toBe('120 kcal over')
  })

  it('starts an empty day at 0', () => {
    expect(goalProgress(known(0), 2000, 'kcal').fraction).toBe(0)
  })

  it('reads a total with unknown foods as a lower bound', () => {
    const under = goalProgress(partly(1420, 1), 2000, 'kcal')
    const over = goalProgress(partly(2120, 2), 2000, 'kcal')

    expect([under.lowerBound, over.lowerBound]).toEqual([true, true])
    expect(remainingLabel(under, 'kcal')).toBe('at most 580 kcal left')
    expect(remainingLabel(over, 'kcal')).toBe('at least 120 kcal over')
  })

  it.each([
    [known(62), 120, '58 g left'],
    [known(125), 120, '5 g over'],
    [partly(62, 1), 120, 'at most 58 g left'],
    // 12.25 g shows as 12.3 g, so the row reads '12.3 g of 65 g · 52.7 g left'.
    [known(12.25), 65, '52.7 g left'],
  ])('measures a macro: %o of %d g is %j', (eaten, goal, label) => {
    expect(remainingLabel(goalProgress(eaten, goal, 'g'), 'g')).toBe(label)
  })

  // The ring shows whole kcal: 1,328.5 kcal reads 1,329, and 1,329 + 671 is the 2,000 kcal goal.
  it('adds up with the eaten amount as shown', () => {
    expect(remainingLabel(goalProgress(known(1328.5), 2000, 'kcal'), 'kcal')).toBe('671 kcal left')
  })

  it.each([
    [known(120.04), 120, 'g', '0 g left'],
    [known(2000.4), 2000, 'kcal', '0 kcal left'],
    [known(2000.5), 2000, 'kcal', '1 kcal over'],
  ])('is over only by an amount it can show: %o of %d %s is %j', (eaten, goal, unit, label) => {
    const progress = goalProgress(eaten, goal, unit)

    expect(progress.over).toBe(label.endsWith('over'))
    expect(remainingLabel(progress, unit)).toBe(label)
  })
})

describe('amountLabel', () => {
  it.each([
    [known(62), 'g', '62 g'],
    [partly(62, 1), 'g', 'at least 62 g'],
    [known(1767.7), 'kcal', '1,768 kcal'],
    // A lower bound of 0 says nothing; a known 0 is still 0.
    [partly(0, 1), 'g', 'Unknown'],
    [partly(0.3, 2), 'kcal', 'Unknown'],
    [known(0), 'g', '0 g'],
  ])('labels %o %s as %j', (total, unit, label) => {
    expect(amountLabel(total, unit)).toBe(label)
  })
})

describe('weekDay', () => {
  const totals = dayTotals(known(500))

  it.each([
    ['a day with meals', '2026-12-01', list('2026-12-01', totals), 'logged'],
    ['a day after today with meals', '2026-12-09', list('2026-12-09', totals), 'logged'],
    ['a past day without meals', '2026-11-30', list('2026-11-30'), 'empty'],
    ['today without meals', '2026-12-02', list('2026-12-02'), 'empty'],
    ['a later day without meals', '2026-12-03', list('2026-12-03'), 'upcoming'],
    ['a day outside the limits', '1999-12-31', undefined, 'unavailable'],
  ])('classifies %s as %s', (_case, date, dayList, status) => {
    expect(weekDay(date, '2026-12-02', dayList).status).toBe(status)
  })

  it('keeps totals for logged days only', () => {
    expect(weekDay('2026-12-01', '2026-12-02', list('2026-12-01', totals)).totals).toBe(totals)
    expect(weekDay('2026-11-30', '2026-12-02', list('2026-11-30')).totals).toBeNull()
  })
})

describe('summarizeWeek and weekSentence', () => {
  it('summarizes a past week over its logged days only', () => {
    const summary = week(
      '2026-12-10',
      [
        dayTotals(known(1800), known(100)),
        dayTotals(known(2100), known(120)),
        undefined,
        // Under the goal on what is known, with one food of unknown calories.
        dayTotals(partly(1900, 1), partly(80, 1)),
        dayTotals(known(2350), known(140)),
        undefined,
        dayTotals(known(1500), known(60)),
      ],
      2000,
    )

    expect(summary).toMatchObject({ logged: 5, counted: 7, soFar: false })
    expect(summary.totals.energyKcal).toEqual(partly(9650, 1))
    expect(summary.averages?.energyKcal).toEqual(partly(1930, 1))
    expect(summary.averages?.proteinG).toEqual(partly(100, 1))
    expect(summary.overGoal).toEqual({ goalKcal: 2000, days: 2, lowerBound: true })
    expect(daysLoggedLabel(summary)).toBe('5 of 7')
    expect(weekSentence(summary)).toBe(
      'You logged meals on 5 of 7 days, averaging at least 1,930 kcal on those days. At least 2 of them went over the 2,000 kcal daily goal.',
    )
  })

  it('counts the current week only up to today', () => {
    const summary = week(
      '2026-12-02',
      [dayTotals(known(1800)), undefined, dayTotals(known(1200))],
      2000,
    )

    expect(summary).toMatchObject({ logged: 2, counted: 3, soFar: true })
    expect(daysLoggedLabel(summary)).toBe('2 of 3 so far')
    expect(weekSentence(summary)).toBe(
      'You logged meals on 2 of 3 days so far, averaging 1,500 kcal on those days. None went over the 2,000 kcal daily goal.',
    )
  })

  it('claims no day under the goal for sure while its calories are partly unknown', () => {
    const summary = week('2026-12-10', [dayTotals(partly(1900, 1))], 2000)

    expect(weekSentence(summary)).toBe(
      'You logged meals on 1 of 7 days, averaging at least 1,900 kcal on those days. None is known to have gone over the 2,000 kcal daily goal.',
    )
  })

  it('counts days over the goal exactly when every calorie is known', () => {
    // A Monday: the current week has one day so far.
    const summary = week('2026-11-30', [dayTotals(known(2350))], 2000)

    expect(weekSentence(summary)).toBe(
      'You logged meals on 1 of 1 day so far, averaging 2,350 kcal on those days. 1 of them went over the 2,000 kcal daily goal.',
    )
  })

  it('counts a day over the goal only by calories that show', () => {
    // 2,000.4 kcal reads 2,000 kcal, so neither it nor the partly unknown day is over the 2,000 kcal
    // goal; 2,000.5 kcal reads 2,001 kcal.
    const summary = week(
      '2026-12-10',
      [dayTotals(known(2000.4)), dayTotals(known(2000.5)), dayTotals(partly(2000.3, 1))],
      2000,
    )

    expect(summary.overGoal).toEqual({ goalKcal: 2000, days: 1, lowerBound: true })
  })

  it('gives no average when no calorie is known', () => {
    const summary = week('2026-12-10', [dayTotals(partly(0, 1))], null)

    expect(weekSentence(summary)).toBe(
      'You logged meals on 1 of 7 days, but their calories are unknown.',
    )
  })

  it('averages in whole kcal', () => {
    const summary = week('2026-12-10', [dayTotals(known(1800)), dayTotals(known(1735.4))], null)

    expect(weekSentence(summary)).toBe(
      'You logged meals on 2 of 7 days, averaging 1,768 kcal on those days.',
    )
  })

  it('leaves the goal out without one', () => {
    const summary = week('2026-12-10', [dayTotals(known(2500))], null)

    expect(summary.overGoal).toBeNull()
    expect(weekSentence(summary)).toBe(
      'You logged meals on 1 of 7 days, averaging 2,500 kcal on those days.',
    )
  })

  it('has no average without a logged day', () => {
    const past = week('2026-12-10', [], 2000)
    const current = week('2026-12-02', [], 2000)

    expect(past).toMatchObject({ logged: 0, counted: 7, averages: null })
    expect(past.totals.energyKcal).toEqual(known(0))
    expect(weekSentence(past)).toBe('No meals logged this week.')
    expect(weekSentence(current)).toBe('No meals logged yet this week.')
  })

  it('counts nothing in a week entirely after today', () => {
    const summary = week('2026-11-29', [], 2000)

    expect(summary).toMatchObject({ logged: 0, counted: 0, soFar: false, averages: null })
    expect(weekSentence(summary)).toBe('This week has not started yet.')
  })

  it('leaves days outside the limits out of the count', () => {
    // The first loggable week: Monday 1999-12-27 to Sunday 2000-01-02.
    const days = weekOf('2000-01-01').map((date) =>
      weekDay(date, '2026-12-02', date < '2000-01-01' ? undefined : list(date)),
    )

    expect(days.map(({ status }) => status)).toEqual([
      'unavailable',
      'unavailable',
      'unavailable',
      'unavailable',
      'unavailable',
      'empty',
      'empty',
    ])
    expect(daysLoggedLabel(summarizeWeek(days, '2026-12-02', null))).toBe('0 of 2')
  })
})
