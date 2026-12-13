import {
  BODY_LIMITS,
  type BodyMeasurement,
  type BodyMeasurementInput,
} from '@nouri-pilot/contracts'
import type { NumberField } from '@/features/tracking/values-dialog'

/** One of a check-in's values: weightKg, heightCm, bodyFatPercent, bustCm, waistCm or hipsCm. */
export type BodyMetric = keyof BodyMeasurementInput

const measure = (name: BodyMetric, label: string, unit: string, max: number) =>
  ({ name, label, unit, min: BODY_LIMITS.minValue, max, step: 'any' }) satisfies NumberField

/**
 * A check-in's values, in the order the forms and lists show them.
 * shortcut: metric units only, kg and cm. A unit preference would convert at the form and the
 * display while the API and storage stay metric.
 */
export const BODY_METRICS = [
  measure('weightKg', 'Weight', 'kg', BODY_LIMITS.maxWeightKg),
  measure('heightCm', 'Height', 'cm', BODY_LIMITS.maxHeightCm),
  measure('bodyFatPercent', 'Body fat', '%', BODY_LIMITS.maxBodyFatPercent),
  measure('bustCm', 'Bust', 'cm', BODY_LIMITS.maxGirthCm),
  measure('waistCm', 'Waist', 'cm', BODY_LIMITS.maxGirthCm),
  measure('hipsCm', 'Hips', 'cm', BODY_LIMITS.maxGirthCm),
]

/** A value and the day it was measured. */
export type Dated = { value: number; date: string }

/**
 * A metric's value on `date` (or now, without one): the newest measured on or before that day. A day
 * without the metric keeps the last one, so a weight logged on Monday is still Wednesday's weight.
 * `measurements` is newest first, as the API lists it.
 */
export function latestValue(
  measurements: readonly BodyMeasurement[],
  metric: BodyMetric,
  date?: string,
): Dated | null {
  for (const entry of measurements) {
    const value = entry[metric]
    if (value !== null && (date === undefined || entry.date <= date)) {
      return { value, date: entry.date }
    }
  }
  return null
}

/** Every value of a metric, oldest first: a chart's points. */
export function series(measurements: readonly BodyMeasurement[], metric: BodyMetric): Dated[] {
  return measurements
    .flatMap((entry) => {
      const value = entry[metric]
      return value === null ? [] : [{ value, date: entry.date }]
    })
    .reverse()
}

const oneDecimal = new Intl.NumberFormat('en-US', { maximumFractionDigits: 1 })

/** '72.4 kg', '81 cm', '27.1%': one decimal, like every amount in the interface. */
export function formatMeasure(value: number, unit: string): string {
  const shown = oneDecimal.format(value)
  return unit === '%' ? `${shown}%` : `${shown} ${unit}`
}

/** 'Dec 9, 2026' for '2026-12-09': short, for lists and notes. */
export function formatShortDay(date: string): string {
  return new Date(`${date}T00:00:00Z`).toLocaleDateString('en-US', {
    dateStyle: 'medium',
    timeZone: 'UTC',
  })
}

/** How a weight compares with the goal: '2.4 kg above goal', '0.5 kg below goal' or 'At goal'. */
export function goalGapLabel(weightKg: number, goalKg: number): string {
  // From the shown figures, so the gap matches the two numbers on screen.
  const gap = Math.round(weightKg * 10) / 10 - Math.round(goalKg * 10) / 10
  if (Math.abs(gap) < 0.05) return 'At goal'
  return `${formatMeasure(Math.abs(gap), 'kg')} ${gap > 0 ? 'above' : 'below'} goal`
}

/** A change between two weights, signed: '−0.8 kg', '+1.2 kg', or '0 kg'. */
export function changeLabel(from: number, to: number): string {
  const change = Math.round(to * 10) / 10 - Math.round(from * 10) / 10
  if (Math.abs(change) < 0.05) return '0 kg'
  // U+2212, the minus sign: a hyphen reads as a dash in many fonts.
  return `${change > 0 ? '+' : '−'}${formatMeasure(Math.abs(change), 'kg')}`
}
