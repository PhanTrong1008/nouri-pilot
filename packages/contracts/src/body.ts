import { z } from 'zod'
import { LocalDateSchema } from './meals'

/**
 * Limits for body measurements. They are typo guards, not healthy ranges: NouriPilot records what
 * the user measured and never judges it. Every value fits numeric(5,2) (at most 999.99), and the
 * smallest, 1, stays far above the 0.01 that the column keeps above 0 (CHECK value > 0).
 */
export const BODY_LIMITS = {
  minValue: 1,
  maxWeightKg: 500,
  maxHeightCm: 300,
  maxBodyFatPercent: 75,
  /** Bust, waist and hips. */
  maxGirthCm: 300,
} as const

/** Required and nullable: null means not measured that day. */
const bodyValue = (max: number) => z.number().min(BODY_LIMITS.minValue).max(max).nullable()

/**
 * Body of PUT /api/v1/body-measurements/{date}: one day's check-in, which replaces any earlier one
 * for that day. Each value is null when it was not measured; at least one must be present.
 */
export const BodyMeasurementInputSchema = z
  .object({
    weightKg: bodyValue(BODY_LIMITS.maxWeightKg),
    heightCm: bodyValue(BODY_LIMITS.maxHeightCm),
    bodyFatPercent: bodyValue(BODY_LIMITS.maxBodyFatPercent),
    bustCm: bodyValue(BODY_LIMITS.maxGirthCm),
    waistCm: bodyValue(BODY_LIMITS.maxGirthCm),
    hipsCm: bodyValue(BODY_LIMITS.maxGirthCm),
  })
  .refine((values) => Object.values(values).some((value) => value !== null), {
    error: 'Enter at least one measurement',
  })
  .meta({
    id: 'BodyMeasurementInput',
    description:
      "One day's body measurements: weight in kg, height and girths in cm, body fat in percent. null means not measured that day; at least one value is required.",
  })

// Response schemas are loose (no caps), like the meal ones: tightening an input rule later must
// never make stored rows fail response validation in the web app.
export const BodyMeasurementSchema = z
  .object({
    /** The day of the check-in, in the user's own calendar. */
    date: z.iso.date(),
    weightKg: z.number().nullable(),
    heightCm: z.number().nullable(),
    bodyFatPercent: z.number().nullable(),
    bustCm: z.number().nullable(),
    waistCm: z.number().nullable(),
    hipsCm: z.number().nullable(),
  })
  .meta({ id: 'BodyMeasurement' })

export const BodyMeasurementListResponseSchema = z
  .object({
    /** Newest first. A value missing on a day carries forward from the latest earlier one. */
    measurements: z.array(BodyMeasurementSchema),
  })
  .meta({ id: 'BodyMeasurementListResponse' })

// Path schemas carry no id: OpenAPI renders them as parameters, not components.
/** The day is the key: a user has at most one check-in per day. */
export const BodyMeasurementParamsSchema = z.object({ date: LocalDateSchema })

export type BodyMeasurementInput = z.infer<typeof BodyMeasurementInputSchema>
export type BodyMeasurement = z.infer<typeof BodyMeasurementSchema>
export type BodyMeasurementListResponse = z.infer<typeof BodyMeasurementListResponseSchema>
