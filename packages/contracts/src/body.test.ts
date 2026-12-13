import { describe, expect, it } from 'vitest'
import {
  BodyMeasurementInputSchema,
  BodyMeasurementListResponseSchema,
  BodyMeasurementParamsSchema,
} from './body'

// Limits are written out instead of read from BODY_LIMITS, so changing a public limit fails here.

const measurement = {
  weightKg: 72.4,
  heightCm: 178,
  bodyFatPercent: 18.5,
  bustCm: 98,
  waistCm: 84.5,
  hipsCm: 97.25,
}
const notMeasured = {
  weightKg: null,
  heightCm: null,
  bodyFatPercent: null,
  bustCm: null,
  waistCm: null,
  hipsCm: null,
}

describe('BodyMeasurementInputSchema', () => {
  it.each([
    [
      'the smallest values',
      { weightKg: 1, heightCm: 1, bodyFatPercent: 1, bustCm: 1, waistCm: 1, hipsCm: 1 },
    ],
    [
      'the largest values',
      { weightKg: 500, heightCm: 300, bodyFatPercent: 75, bustCm: 300, waistCm: 300, hipsCm: 300 },
    ],
  ])('accepts %s', (_case, values) => {
    expect(BodyMeasurementInputSchema.parse(values)).toEqual(values)
  })

  it.each(Object.entries(measurement))('accepts %s as the only value measured', (key, value) => {
    const input = { ...notMeasured, [key]: value }

    expect(BodyMeasurementInputSchema.parse(input)).toEqual(input)
  })

  // A value of 0 is never "not measured", which is null.
  it.each([
    ['no value at all', notMeasured],
    ['only an unknown key, which does not count', { ...notMeasured, weight: 72.4 }],
    ['weight 0', { weightKg: 0 }],
    ['weight 0.99', { weightKg: 0.99 }],
    ['weight 500.01', { weightKg: 500.01 }],
    ['height 0.99', { heightCm: 0.99 }],
    ['height 300.01', { heightCm: 300.01 }],
    ['body fat 0.99', { bodyFatPercent: 0.99 }],
    ['body fat 75.01', { bodyFatPercent: 75.01 }],
    ['bust 0.99', { bustCm: 0.99 }],
    ['bust 300.01', { bustCm: 300.01 }],
    ['waist 0.99', { waistCm: 0.99 }],
    ['waist 300.01', { waistCm: 300.01 }],
    ['hips 0.99', { hipsCm: 0.99 }],
    ['hips 300.01', { hipsCm: 300.01 }],
    ["weight '72.4'", { weightKg: '72.4' }],
  ])('rejects %s', (_case, patch) => {
    expect(BodyMeasurementInputSchema.safeParse({ ...measurement, ...patch }).success).toBe(false)
  })

  it.each(Object.keys(measurement))(
    "rejects %s left out: a check-in replaces the day's values, so one not measured is sent as null",
    (key) => {
      const input = Object.fromEntries(Object.entries(measurement).filter(([name]) => name !== key))

      expect(BodyMeasurementInputSchema.safeParse(input).success).toBe(false)
    },
  )

  it('strips unknown keys: the day comes from the path, never the body', () => {
    const input = { ...measurement, date: '2026-12-06' }

    expect(BodyMeasurementInputSchema.parse(input)).toEqual(measurement)
  })
})

describe('BodyMeasurementParamsSchema', () => {
  it.each(['2026-12-05', '2028-02-29'])('accepts %s', (date) => {
    expect(BodyMeasurementParamsSchema.parse({ date })).toEqual({ date })
  })

  it.each(['2026-02-30', '2027-02-29', '1999-12-31', '2100-01-01', '2026-12-5', 'today'])(
    'rejects %s',
    (date) => {
      expect(BodyMeasurementParamsSchema.safeParse({ date }).success).toBe(false)
    },
  )
})

describe('BodyMeasurementListResponseSchema', () => {
  it('accepts stored check-ins past the input limits, so tightening a limit never breaks a saved row', () => {
    const stored = {
      measurements: [
        { date: '2026-12-05', ...notMeasured, weightKg: 999.99 },
        { date: '2026-12-04', ...measurement },
      ],
    }

    expect(BodyMeasurementListResponseSchema.parse(stored)).toEqual(stored)
  })
})
