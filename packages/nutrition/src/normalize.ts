import type { NutrientBasisUnit } from '@nouri-pilot/contracts'
import {
  GRAMS_PER_MASS_UNIT,
  isMassUnit,
  isVolumeUnit,
  KILOJOULES_PER_KILOCALORIE,
  MILLILITERS_PER_VOLUME_UNIT,
  type QuantityUnit,
} from './units'

export type EnergyUnit = 'kcal' | 'kJ'
export type NutrientMassUnit = 'g' | 'mg'

export interface Measurement<Unit extends string> {
  value: number
  unit: Unit
}

/**
 * Nutrition exactly as a provider reports it for one reference quantity.
 * A missing (undefined or null) nutrient means "unknown", never zero.
 */
export interface SourceNutrition {
  reference: { amount: number; unit: QuantityUnit }
  /** Grams in one serving, when known. Lets serving-based data convert to a per-100 g basis. */
  servingGramWeight?: number | null
  energy?: Measurement<EnergyUnit> | null
  protein?: Measurement<NutrientMassUnit> | null
  carbohydrate?: Measurement<NutrientMassUnit> | null
  fat?: Measurement<NutrientMassUnit> | null
}

/** Macronutrients with explicit units. `null` means unknown, which is distinct from 0. */
export interface Macronutrients {
  energyKcal: number | null
  proteinG: number | null
  carbohydrateG: number | null
  fatG: number | null
}

export interface NutritionFacts {
  /** What `nutrients` refer to: 100 g, 100 ml, or 1 serving. */
  basis: { amount: number; unit: NutrientBasisUnit }
  nutrients: Macronutrients
  /** The provider's original reference quantity, preserved as reported. */
  reference: { amount: number; unit: QuantityUnit }
}

export class NutritionNormalizationError extends Error {
  override name = 'NutritionNormalizationError'
}

/** Decimal places kept, matching the database columns: kcal numeric(9,2), grams numeric(9,3). */
const ENERGY_DECIMALS = 2
const MASS_DECIMALS = 3

/**
 * Converts provider nutrition to explicit units (kcal, g) on a canonical basis:
 * per 100 g when a mass is known (mass reference, or serving with gram weight),
 * per 100 ml for volume-only data (no density is assumed), otherwise per 1 serving.
 * Throws {@link NutritionNormalizationError} for impossible input instead of guessing.
 */
export function normalizeNutrition(source: SourceNutrition): NutritionFacts {
  const { reference } = source
  requirePositive(reference.amount, 'reference amount')
  const { basis, factor } = chooseBasis(reference, source.servingGramWeight ?? null)

  return {
    basis,
    reference: { amount: reference.amount, unit: reference.unit },
    nutrients: {
      energyKcal: scale(toKilocalories(source.energy), factor, ENERGY_DECIMALS),
      proteinG: scale(toGrams(source.protein, 'protein'), factor, MASS_DECIMALS),
      carbohydrateG: scale(toGrams(source.carbohydrate, 'carbohydrate'), factor, MASS_DECIMALS),
      fatG: scale(toGrams(source.fat, 'fat'), factor, MASS_DECIMALS),
    },
  }
}

function chooseBasis(
  reference: SourceNutrition['reference'],
  servingGramWeight: number | null,
): { basis: NutritionFacts['basis']; factor: number } {
  if (isMassUnit(reference.unit)) {
    const grams = reference.amount * GRAMS_PER_MASS_UNIT[reference.unit]
    return { basis: { amount: 100, unit: 'g' }, factor: 100 / grams }
  }
  if (isVolumeUnit(reference.unit)) {
    const milliliters = reference.amount * MILLILITERS_PER_VOLUME_UNIT[reference.unit]
    return { basis: { amount: 100, unit: 'ml' }, factor: 100 / milliliters }
  }
  if (servingGramWeight !== null) {
    requirePositive(servingGramWeight, 'serving gram weight')
    return {
      basis: { amount: 100, unit: 'g' },
      factor: 100 / (reference.amount * servingGramWeight),
    }
  }
  return { basis: { amount: 1, unit: 'serving' }, factor: 1 / reference.amount }
}

function toKilocalories(energy: SourceNutrition['energy']): number | null {
  if (energy == null) return null
  requireNonNegative(energy.value, 'energy')
  return energy.unit === 'kJ' ? energy.value / KILOJOULES_PER_KILOCALORIE : energy.value
}

function toGrams(nutrient: Measurement<NutrientMassUnit> | null | undefined, name: string) {
  if (nutrient == null) return null
  requireNonNegative(nutrient.value, name)
  return nutrient.unit === 'mg' ? nutrient.value / 1000 : nutrient.value
}

function scale(value: number | null, factor: number, decimals: number): number | null {
  if (value === null) return null
  const precision = 10 ** decimals
  return Math.round(value * factor * precision) / precision
}

function requirePositive(value: number, name: string): void {
  if (!Number.isFinite(value) || value <= 0) {
    throw new NutritionNormalizationError(`${name} must be a positive finite number, got ${value}`)
  }
}

function requireNonNegative(value: number, name: string): void {
  if (!Number.isFinite(value) || value < 0) {
    throw new NutritionNormalizationError(
      `${name} must be a non-negative finite number, got ${value}`,
    )
  }
}
