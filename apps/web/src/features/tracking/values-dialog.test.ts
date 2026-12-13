import { BodyMeasurementInputSchema } from '@nouri-pilot/contracts'
import { describe, expect, it } from 'vitest'
import { BODY_METRICS } from '@/features/body/body-values'
import { readNumbers } from '@/features/tracking/values-dialog'

/** A check-in form as the browser submits it: the date, then the number fields given. */
function checkInForm(values: Record<string, string>): FormData {
  const form = new FormData()
  form.append('date', '2026-12-07')
  for (const [name, value] of Object.entries(values)) form.append(name, value)
  return form
}

const notMeasured = {
  weightKg: null,
  heightCm: null,
  bodyFatPercent: null,
  bustCm: null,
  waistCm: null,
  hipsCm: null,
}

describe('readNumbers', () => {
  it('reads each field by name, a blank one as null (not set), never 0', () => {
    const form = checkInForm({
      weightKg: '72.4',
      heightCm: '',
      bodyFatPercent: ' 27.1 ',
      bustCm: '  ',
      waistCm: '81',
      hipsCm: '',
    })

    expect(readNumbers(form, BODY_METRICS)).toEqual({
      ...notMeasured,
      weightKg: 72.4,
      bodyFatPercent: 27.1,
      waistCm: 81,
    })
  })

  it('reads a field missing from the form as null', () => {
    expect(readNumbers(checkInForm({ weightKg: '72.4' }), BODY_METRICS)).toEqual({
      ...notMeasured,
      weightKg: 72.4,
    })
  })

  it('reads text that is not a number as NaN, which the schema rejects', () => {
    const values = readNumbers(checkInForm({ weightKg: 'abc', waistCm: '81' }), BODY_METRICS)

    expect(values.weightKg).toBeNaN()
    // Read as null instead, the waist alone would make a valid check-in.
    expect(BodyMeasurementInputSchema.safeParse(values).success).toBe(false)
  })

  it('reads only the given fields, never the date or the rest of the form', () => {
    const weight = BODY_METRICS.filter(({ name }) => name === 'weightKg')

    expect(readNumbers(checkInForm({ weightKg: '72.4', waistCm: '81' }), weight)).toEqual({
      weightKg: 72.4,
    })
  })
})
