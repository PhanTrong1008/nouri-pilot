import { describe, expect, it } from 'vitest'
import { NutritionNormalizationError, normalizeNutrition, type SourceNutrition } from './normalize'

/*
 * Fixtures below are hand-written inputs shaped like the data each provider reports. They exercise
 * the unit and basis conversion rules; they do not verify any provider's live data or HTTP behavior.
 */

/** Shaped like a USDA FoodData Central SR Legacy record: nutrients per 100 g. */
const usdaPer100g: SourceNutrition = {
  reference: { amount: 100, unit: 'g' },
  energy: { value: 34, unit: 'kcal' },
  protein: { value: 2.82, unit: 'g' },
  carbohydrate: { value: 6.64, unit: 'g' },
  fat: { value: 0.37, unit: 'g' },
}

/** Shaped like an Open Food Facts product: per serving, energy in kJ, serving quantity in grams. */
const offPerServing: SourceNutrition = {
  reference: { amount: 1, unit: 'serving' },
  servingGramWeight: 30,
  energy: { value: 523, unit: 'kJ' },
  protein: { value: 3.6, unit: 'g' },
  carbohydrate: { value: 18, unit: 'g' },
  fat: { value: 4.5, unit: 'g' },
}

/** Shaped like a USDA Branded beverage label: per 240 ml serving, no density available. */
const brandedBeveragePer240ml: SourceNutrition = {
  reference: { amount: 240, unit: 'ml' },
  energy: { value: 110, unit: 'kcal' },
  protein: { value: 0, unit: 'g' },
  carbohydrate: { value: 26, unit: 'g' },
  fat: { value: 0, unit: 'g' },
}

describe('normalizeNutrition', () => {
  it('keeps per-100 g provider data on a 100 g basis', () => {
    expect(normalizeNutrition(usdaPer100g)).toEqual({
      basis: { amount: 100, unit: 'g' },
      reference: { amount: 100, unit: 'g' },
      nutrients: { energyKcal: 34, proteinG: 2.82, carbohydrateG: 6.64, fatG: 0.37 },
    })
  })

  it('converts kJ and a serving with a known gram weight to per 100 g', () => {
    const facts = normalizeNutrition(offPerServing)

    expect(facts.basis).toEqual({ amount: 100, unit: 'g' })
    // 523 kJ / 4.184 = 125 kcal per 30 g serving -> 416.67 kcal per 100 g
    expect(facts.nutrients).toEqual({
      energyKcal: 416.67,
      proteinG: 12,
      carbohydrateG: 60,
      fatG: 15,
    })
    expect(facts.reference).toEqual({ amount: 1, unit: 'serving' })
  })

  it('keeps volume-only data per 100 ml instead of assuming a density', () => {
    const facts = normalizeNutrition(brandedBeveragePer240ml)

    expect(facts.basis).toEqual({ amount: 100, unit: 'ml' })
    expect(facts.nutrients).toEqual({
      energyKcal: 45.83,
      proteinG: 0,
      carbohydrateG: 10.833,
      fatG: 0,
    })
    expect(facts.reference).toEqual({ amount: 240, unit: 'ml' })
  })

  it('keeps a serving basis when the serving has no known gram weight', () => {
    const facts = normalizeNutrition({
      reference: { amount: 2, unit: 'serving' },
      energy: { value: 180, unit: 'kcal' },
      protein: { value: 6, unit: 'g' },
      fat: { value: 4, unit: 'g' },
    })

    expect(facts.basis).toEqual({ amount: 1, unit: 'serving' })
    expect(facts.nutrients).toEqual({
      energyKcal: 90,
      proteinG: 3,
      carbohydrateG: null,
      fatG: 2,
    })
  })

  it('converts imperial and metric mass references to per 100 g', () => {
    const perOunce = normalizeNutrition({
      reference: { amount: 1, unit: 'oz' },
      energy: { value: 160, unit: 'kcal' },
      protein: { value: 6, unit: 'g' },
      carbohydrate: { value: 6, unit: 'g' },
      fat: { value: 14, unit: 'g' },
    })
    expect(perOunce.basis).toEqual({ amount: 100, unit: 'g' })
    expect(perOunce.nutrients).toEqual({
      energyKcal: 564.38,
      proteinG: 21.164,
      carbohydrateG: 21.164,
      fatG: 49.384,
    })
    expect(perOunce.reference).toEqual({ amount: 1, unit: 'oz' })

    const perKilogram = normalizeNutrition({
      reference: { amount: 1, unit: 'kg' },
      energy: { value: 2000, unit: 'kcal' },
    })
    expect(perKilogram.nutrients.energyKcal).toBe(200)
  })

  it('converts milligram nutrient values to grams', () => {
    const facts = normalizeNutrition({
      reference: { amount: 100, unit: 'g' },
      protein: { value: 500, unit: 'mg' },
    })

    expect(facts.nutrients.proteinG).toBe(0.5)
  })

  it('keeps unknown nutrients distinct from zero', () => {
    const facts = normalizeNutrition({
      reference: { amount: 100, unit: 'g' },
      energy: null,
      protein: { value: 0, unit: 'g' },
    })

    expect(facts.nutrients).toEqual({
      energyKcal: null,
      proteinG: 0,
      carbohydrateG: null,
      fatG: null,
    })
  })

  it.each([
    ['a zero reference amount', { reference: { amount: 0, unit: 'g' } }],
    [
      'an infinite reference amount',
      { reference: { amount: Number.POSITIVE_INFINITY, unit: 'g' } },
    ],
    [
      'a negative nutrient value',
      { reference: { amount: 100, unit: 'g' }, energy: { value: -1, unit: 'kcal' } },
    ],
    [
      'a NaN nutrient value',
      { reference: { amount: 100, unit: 'g' }, fat: { value: Number.NaN, unit: 'g' } },
    ],
    [
      'a zero serving gram weight',
      { reference: { amount: 1, unit: 'serving' }, servingGramWeight: 0 },
    ],
  ] satisfies [string, SourceNutrition][])('rejects %s', (_label, input) => {
    expect(() => normalizeNutrition(input)).toThrow(NutritionNormalizationError)
  })
})
