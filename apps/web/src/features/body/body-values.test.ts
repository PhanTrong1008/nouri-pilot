import { type BodyMeasurement, BodyMeasurementInputSchema } from '@nouri-pilot/contracts'
import { describe, expect, it } from 'vitest'
import {
  BODY_METRICS,
  changeLabel,
  formatMeasure,
  formatShortDay,
  goalGapLabel,
  latestValue,
  series,
} from '@/features/body/body-values'

const notMeasured = {
  weightKg: null,
  heightCm: null,
  bodyFatPercent: null,
  bustCm: null,
  waistCm: null,
  hipsCm: null,
}

/** A check-in on `date` with only `values` measured. */
const checkIn = (date: string, values: Partial<BodyMeasurement>): BodyMeasurement => ({
  date,
  ...notMeasured,
  ...values,
})

/** Newest first, as the API lists them: weighed Monday and Wednesday, waist Monday and Tuesday. */
const measurements = [
  checkIn('2026-12-09', { weightKg: 72.4 }),
  checkIn('2026-12-08', { waistCm: 81 }),
  checkIn('2026-12-07', { weightKg: 72.6, waistCm: 82 }),
]

describe('BODY_METRICS', () => {
  // A save replaces all six values, so a field left out of the form would fail every save.
  it('asks for every value of a check-in', () => {
    expect(BODY_METRICS.map(({ name }) => name)).toEqual(
      Object.keys(BodyMeasurementInputSchema.shape),
    )
  })
})

describe('latestValue', () => {
  it.each([
    ['a day with a weigh-in its own weight', '2026-12-09', { value: 72.4, date: '2026-12-09' }],
    // Tuesday's check-in has no weight, and Wednesday's is later.
    [
      'a day without one the last weight before it',
      '2026-12-08',
      { value: 72.6, date: '2026-12-07' },
    ],
    [
      'a day after every check-in the latest weight',
      '2026-12-31',
      { value: 72.4, date: '2026-12-09' },
    ],
    ['a day before the first weigh-in no weight', '2026-12-06', null],
  ])('gives %s (%s)', (_case, date, expected) => {
    expect(latestValue(measurements, 'weightKg', date)).toEqual(expected)
  })

  it('gives the newest measured value without a day', () => {
    expect(latestValue(measurements, 'weightKg')).toEqual({ value: 72.4, date: '2026-12-09' })
    // Wednesday's check-in has no waist.
    expect(latestValue(measurements, 'waistCm')).toEqual({ value: 81, date: '2026-12-08' })
  })

  it('is null for a value never measured', () => {
    expect(latestValue(measurements, 'heightCm')).toBeNull()
    expect(latestValue([], 'weightKg', '2026-12-09')).toBeNull()
  })
})

describe('series', () => {
  it('lists the measured values oldest first, skipping days without one', () => {
    expect(series(measurements, 'weightKg')).toEqual([
      { value: 72.6, date: '2026-12-07' },
      { value: 72.4, date: '2026-12-09' },
    ])
    expect(series(measurements, 'heightCm')).toEqual([])
  })
})

describe('formatMeasure', () => {
  it.each([
    [72.4, 'kg', '72.4 kg'],
    [81, 'cm', '81 cm'],
    // One decimal, like every amount in the interface.
    [72.46, 'kg', '72.5 kg'],
    [27.1, '%', '27.1%'],
  ])('writes %d %s as %j', (value, unit, expected) => {
    expect(formatMeasure(value, unit)).toBe(expected)
  })
})

describe('formatShortDay', () => {
  it('writes the short en-US date, whatever the machine zone', () => {
    expect(formatShortDay('2026-12-09')).toBe('Dec 9, 2026')
  })
})

describe('goalGapLabel', () => {
  it.each([
    [72.4, 70, '2.4 kg above goal'],
    [69.5, 70, '0.5 kg below goal'],
    [70.1, 70, '0.1 kg above goal'],
    [70, 70, 'At goal'],
    // Both read 70 kg on screen, so the weight is at the goal.
    [70.04, 70, 'At goal'],
    [69.96, 70, 'At goal'],
    // From the figures shown, 72.4 kg and 70 kg, not the 2.32 kg between the values.
    [72.36, 70.04, '2.4 kg above goal'],
  ])('compares %d kg with a %d kg goal as %j', (weightKg, goalKg, expected) => {
    expect(goalGapLabel(weightKg, goalKg)).toBe(expected)
  })
})

describe('changeLabel', () => {
  it.each([
    // U+2212, the minus sign, written as an escape so it cannot pass for a hyphen.
    [73.2, 72.4, '\u22120.8 kg'],
    [72.4, 73.6, '+1.2 kg'],
    [72.4, 72.4, '0 kg'],
    // Both read 72.4 kg on screen.
    [72.44, 72.36, '0 kg'],
  ])('labels %d kg to %d kg as %j', (from, to, expected) => {
    expect(changeLabel(from, to)).toBe(expected)
  })
})
