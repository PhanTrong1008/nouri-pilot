/*
 * Fixtures copy values from Open Food Facts search responses recorded on 2026-12-09 (ODbL, with
 * contents under DbCL), keeping only the fields the mapping reads; each is labelled with its
 * barcode. Hits marked hand-made are shaped like Open Food Facts data to reach a rule no recorded
 * hit shows. They test our mapping rules, not Open Food Facts' live behavior.
 */
import { describe, expect, it } from 'vitest'
import { fromOpenFoodFactsSearchHit, type OpenFoodFactsSearchHit } from './open-food-facts'

// Recorded hits.
const nutella: OpenFoodFactsSearchHit = {
  code: '0042285009330',
  brands: ['xx:nutella'],
  nutrition_data_per: '100g',
  nutriments: {
    'energy-kcal_100g': 540.54054054054,
    fat_100g: 29.72972972973,
    carbohydrates_100g: 59.459459459459,
    proteins_100g: 5.4054054054054,
  },
  product_name: 'Nutella',
  product_name_en: 'Nutella',
  image_front_small_url:
    'https://images.openfoodfacts.org/images/products/004/228/500/9330/front_en.3.200.jpg',
}
// Entered per 100 g, but sold and served in ml.
const cocaCola: OpenFoodFactsSearchHit = {
  code: '5449000054227',
  brands: ['xx:Coca-Cola'],
  product_quantity_unit: 'ml',
  serving_quantity_unit: 'ml',
  nutrition_data_per: '100g',
  nutriments: {
    'energy-kcal_100g': 42.0,
    'energy-kj_100g': 180.0,
    fat_100g: 0.0,
    carbohydrates_100g: 10.6,
    proteins_100g: 0.0,
  },
  product_name: 'Coca-Cola Original Taste',
  product_name_en: 'Coca-Cola Original Taste',
  generic_name: 'Coca Cola',
  generic_name_en: 'Coca Cola',
  image_front_small_url:
    'https://images.openfoodfacts.org/images/products/544/900/005/4227/front_en.563.200.jpg',
}
const oatMilkPer100Ml: OpenFoodFactsSearchHit = {
  code: '0052603043205',
  brands: ['xx:Pacific Foods'],
  serving_quantity_unit: 'ml',
  nutrition_data_per: '100ml',
  nutriments: {
    'energy-kcal_100g': 75.0,
    'energy-kj_100g': 317.916666666667,
    fat_100g: 3.33333333333333,
    carbohydrates_100g: 9.58333333333333,
    proteins_100g: 1.66666666666667,
  },
  product_name: 'Oat Milk',
  product_name_en: 'Oat Milk',
  image_front_small_url:
    'https://images.openfoodfacts.org/images/products/005/260/304/3205/front_en.20.200.jpg',
}
// Entered per serving, a serving in ml: Open Food Facts derives the values per 100 ml.
const oatMilkPerServing: OpenFoodFactsSearchHit = {
  code: '0036632081254',
  brands: ['xx:silk'],
  serving_quantity_unit: 'ml',
  nutrition_data_per: 'serving',
  nutriments: {
    'energy-kcal_100g': 41.7,
    fat_100g: 1.88,
    carbohydrates_100g: 6.25,
    proteins_100g: 0.417,
  },
  product_name: 'Oat Milk',
  product_name_en: 'Oat Milk',
}
// An 8-digit barcode, whose photo search writes in an unsplit folder. A drink entered in grams.
const oatMilkInGrams: OpenFoodFactsSearchHit = {
  code: '00737573',
  brands: ['xx:kirkland'],
  serving_quantity_unit: 'g',
  nutrition_data_per: '100g',
  nutriments: {
    'energy-kcal_100g': 50.0,
    'energy-kj_100g': 218.333333333333,
    fat_100g: 2.08333333333333,
    carbohydrates_100g: 6.66666666666667,
    proteins_100g: 1.25,
  },
  product_name: 'Oat milk',
  product_name_en: 'Oat milk',
  image_front_small_url:
    'https://images.openfoodfacts.org/images/products/00737573/front_en.3.200.jpg',
}
// No nutrients at all.
const nutellaWithoutValues: OpenFoodFactsSearchHit = {
  code: '0048424401621',
  brands: ['xx:nutella'],
  nutrition_data_per: '100g',
  product_name: 'Nutella',
  product_name_en: 'Nutella',
  image_front_small_url:
    'https://images.openfoodfacts.org/images/products/004/842/440/1621/front_de.3.200.jpg',
}
// Protein only, and an implausible amount of it.
const proteinOnly: OpenFoodFactsSearchHit = {
  code: '00000024',
  brands: ['xx:nutella'],
  serving_quantity_unit: 'g',
  nutrition_data_per: '100g',
  nutriments: { proteins_100g: 75.07508 },
  product_name: 'Croccante con pistacchi e miele',
  product_name_en: 'Nutella',
  image_front_small_url:
    'https://images.openfoodfacts.org/images/products/00000024/front_fr.41.200.jpg',
}

describe('fromOpenFoodFactsSearchHit', () => {
  it('maps a product to a food per 100 g, with its brand and front photo (0042285009330)', () => {
    expect(fromOpenFoodFactsSearchHit(nutella)).toEqual({
      source: 'open_food_facts',
      externalId: '0042285009330',
      name: 'Nutella',
      category: null,
      brand: 'nutella',
      imageUrl:
        'https://images.openfoodfacts.org/images/products/004/228/500/9330/front_en.3.200.jpg',
      preparation: null,
      serving: null,
      basis: { amount: 100, unit: 'g' },
      reference: { amount: 100, unit: 'g' },
      nutrients: { energyKcal: 540.54, proteinG: 5.405, carbohydrateG: 59.459, fatG: 29.73 },
    })
  })

  it.each([
    ['entered per 100 ml (0052603043205)', oatMilkPer100Ml, 'ml'],
    ['entered per 100 g but sold and served in ml (5449000054227)', cocaCola, 'ml'],
    ['entered per a serving in ml (0036632081254)', oatMilkPerServing, 'ml'],
    ['a drink entered in grams throughout stays per 100 g (00737573)', oatMilkInGrams, 'g'],
    ['a spread entered per 100 g (0042285009330)', nutella, 'g'],
    ['per 100 g, served by the ml (hand-made)', { ...nutella, serving_quantity_unit: 'ml' }, 'ml'],
    [
      'per a serving in grams, sold in ml (hand-made)',
      { ...cocaCola, nutrition_data_per: 'serving', serving_quantity_unit: 'g' },
      'g',
    ],
    [
      'per a serving of no stated unit (hand-made)',
      { ...nutella, nutrition_data_per: 'serving' },
      'g',
    ],
    [
      'per 100 ml, sold in grams (hand-made)',
      { ...nutella, nutrition_data_per: '100ml', product_quantity_unit: 'g' },
      'ml',
    ],
  ] satisfies [string, OpenFoodFactsSearchHit, 'g' | 'ml'][])(
    '%s: per 100 $2',
    (_case, hit, unit) => {
      const food = fromOpenFoodFactsSearchHit(hit)

      expect(food?.basis).toEqual({ amount: 100, unit })
      expect(food?.reference).toEqual({ amount: 100, unit })
      // The values are as reported: only the unit they refer to changes.
      expect(food?.nutrients.energyKcal).toBe(
        Math.round((hit.nutriments?.['energy-kcal_100g'] ?? Number.NaN) * 100) / 100,
      )
    },
  )

  it.each([
    ['no nutrients (0048424401621)', nutellaWithoutValues],
    ['protein only, no energy (00000024)', proteinOnly],
    [
      'energy below 0 (hand-made)',
      { ...nutella, nutriments: { ...nutella.nutriments, 'energy-kcal_100g': -1 } },
    ],
    [
      'no name in any field (hand-made)',
      { ...nutella, product_name: ' ', product_name_en: '', generic_name: undefined },
    ],
  ] satisfies [string, OpenFoodFactsSearchHit][])('skips a product with %s', (_case, hit) => {
    expect(fromOpenFoodFactsSearchHit(hit)).toBeNull()
  })

  it('converts kJ when kcal is missing, and prefers kcal when both are there (hand-made)', () => {
    const kilojoules = { ...nutella.nutriments, 'energy-kcal_100g': undefined }

    expect(
      fromOpenFoodFactsSearchHit({
        ...nutella,
        nutriments: { ...kilojoules, 'energy-kj_100g': 2261.6 },
      })?.nutrients.energyKcal,
    ).toBe(540.54)
    // Coca-Cola's 180 kJ would be 43.02 kcal.
    expect(fromOpenFoodFactsSearchHit(cocaCola)?.nutrients.energyKcal).toBe(42)
  })

  it('keeps a reported 0, and leaves a missing or negative macronutrient unknown (hand-made)', () => {
    expect(fromOpenFoodFactsSearchHit(cocaCola)?.nutrients).toEqual({
      energyKcal: 42,
      proteinG: 0,
      carbohydrateG: 10.6,
      fatG: 0,
    })
    const nutriments = { ...nutella.nutriments, proteins_100g: -2, fat_100g: undefined }
    expect(fromOpenFoodFactsSearchHit({ ...nutella, nutriments })?.nutrients).toMatchObject({
      proteinG: null,
      fatG: null,
    })
  })

  it.each([
    [
      'the English name first (00000024)',
      { ...proteinOnly, nutriments: nutella.nutriments },
      'Nutella',
    ],
    [
      'the main name without an English one, spaces collapsed (hand-made)',
      { ...nutella, product_name_en: undefined, product_name: ' Pâte  à\ttartiner ' },
      'Pâte à tartiner',
    ],
    [
      'the generic name without a product name (hand-made)',
      { ...cocaCola, product_name_en: '', product_name: '' },
      'Coca Cola',
    ],
  ] satisfies [string, OpenFoodFactsSearchHit, string][])(
    'names a product by %s',
    (_case, hit, name) => {
      expect(fromOpenFoodFactsSearchHit(hit)?.name).toBe(name)
    },
  )

  it.each([
    ['the main brand without its tag prefix (5449000054227)', cocaCola, 'Coca-Cola'],
    [
      'the first of several (hand-made)',
      { ...nutella, brands: ['xx:Ferrero', 'xx:Nutella'] },
      'Ferrero',
    ],
    ['none (hand-made)', { ...nutella, brands: undefined }, null],
    ['a blank tag (hand-made)', { ...nutella, brands: ['xx: '] }, null],
  ] satisfies [string, OpenFoodFactsSearchHit, string | null][])(
    'reads %s as the brand',
    (_case, hit, brand) => {
      expect(fromOpenFoodFactsSearchHit(hit)?.brand).toBe(brand)
    },
  )

  it('moves an 8-digit barcode photo to its lasting padded folder (00737573)', () => {
    expect(fromOpenFoodFactsSearchHit(oatMilkInGrams)?.imageUrl).toBe(
      'https://images.openfoodfacts.org/images/products/000/000/073/7573/front_en.3.200.jpg',
    )
  })

  it.each([
    ['none', undefined],
    [
      'plain http',
      'http://images.openfoodfacts.org/images/products/544/900/005/4227/front_en.563.200.jpg',
    ],
    [
      'another host',
      'https://images.openfoodfacts.org.example.com/images/products/544/900/005/4227/front_en.563.200.jpg',
    ],
    [
      'another photo than the front',
      'https://images.openfoodfacts.org/images/products/544/900/005/4227/nutrition_en.12.200.jpg',
    ],
    [
      'another size',
      'https://images.openfoodfacts.org/images/products/544/900/005/4227/front_en.563.400.jpg',
    ],
    [
      'a path that climbs out',
      'https://images.openfoodfacts.org/images/products/../../front_en.563.200.jpg',
    ],
    [
      'a query string',
      'https://images.openfoodfacts.org/images/products/544/900/005/4227/front_en.563.200.jpg?x=1',
    ],
  ])('passes no photo for %s (hand-made)', (_case, url) => {
    const food = fromOpenFoodFactsSearchHit({ ...cocaCola, image_front_small_url: url })

    expect(food?.imageUrl).toBeNull()
  })
})
