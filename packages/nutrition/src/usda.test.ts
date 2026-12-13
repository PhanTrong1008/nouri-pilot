/*
 * Fixtures copy values from FoodData Central search responses recorded on 2026-12-06 (public
 * domain, CC0), keeping only the fields the mapping reads. Hits marked hand-made are shaped like FDC
 * data to reach a rule no recorded hit shows. They test our mapping rules, not FDC's live behavior.
 */
import { describe, expect, it } from 'vitest'
import { fromUsdaSearchHit, type UsdaSearchHit } from './usda'

// Recorded hits. Entries keep the order and units search wrote them in (KCAL, G and kJ).
const appleRaw: UsdaSearchHit = {
  fdcId: 2709215,
  description: 'Apple, raw',
  dataType: 'Survey (FNDDS)',
  foodCategory: 'Apples',
  foodCode: 63101000,
  foodNutrients: [
    { nutrientId: 1003, unitName: 'G', value: 0.17 },
    { nutrientId: 1004, unitName: 'G', value: 0.15 },
    { nutrientId: 1005, unitName: 'G', value: 14.8 },
    { nutrientId: 1008, unitName: 'KCAL', value: 61 },
  ],
}
const chickenBreastRoll: UsdaSearchHit = {
  fdcId: 174608,
  description: 'Chicken breast, roll, oven-roasted',
  dataType: 'SR Legacy',
  foodCategory: 'Sausages and Luncheon Meats',
  foodNutrients: [
    { nutrientId: 1004, unitName: 'G', value: 7.65 },
    { nutrientId: 1005, unitName: 'G', value: 1.79 },
    { nutrientId: 1003, unitName: 'G', value: 14.6 },
    { nutrientId: 1008, unitName: 'KCAL', value: 134 },
    { nutrientId: 1062, unitName: 'kJ', value: 562 },
  ],
}
// 2047 comes before 2048 here, so picking by position would choose the wrong factor.
const chickenBreastRaw: UsdaSearchHit = {
  fdcId: 2646170,
  description: 'Chicken, breast, boneless, skinless, raw',
  dataType: 'Foundation',
  foodCategory: 'Poultry Products',
  foodNutrients: [
    { nutrientId: 1004, unitName: 'G', value: 1.93 },
    { nutrientId: 1003, unitName: 'G', value: 22.5 },
    { nutrientId: 1005, unitName: 'G', value: 0 },
    { nutrientId: 2047, unitName: 'KCAL', value: 106 },
    { nutrientId: 2048, unitName: 'KCAL', value: 112 },
  ],
}
const lunchmeat: UsdaSearchHit = {
  fdcId: 2759004,
  description: 'Lunchmeat, chicken breast, sliced',
  dataType: 'Foundation',
  foodCategory: 'Sausages and Luncheon Meats',
  foodNutrients: [
    { nutrientId: 1004, unitName: 'G', value: 2.46 },
    { nutrientId: 1003, unitName: 'G', value: 16.4 },
    { nutrientId: 1005, unitName: 'G', value: 3.1 },
    { nutrientId: 2047, unitName: 'KCAL', value: 100 },
  ],
}
const chickenBreastWithSkin: UsdaSearchHit = {
  fdcId: 2727569,
  description: 'Chicken, breast, meat and skin, raw',
  dataType: 'Foundation',
  foodCategory: 'Poultry Products',
  foodNutrients: [
    { nutrientId: 1004, unitName: 'G', value: 4.78 },
    { nutrientId: 1003, unitName: 'G', value: 21.4 },
    { nutrientId: 1005, unitName: 'G', value: -0.428 },
    { nutrientId: 2047, unitName: 'KCAL', value: 127 },
    { nutrientId: 2048, unitName: 'KCAL', value: 133 },
  ],
}

/** Hand-made: an SR Legacy hit with this name and food group, other fields from 174608. */
function srLegacyHit(description: string, foodCategory: string): UsdaSearchHit {
  return { ...chickenBreastRoll, description, foodCategory }
}

/** Hand-made: a Survey hit with this name, WWEIA category and food code, other fields from 2709215. */
function surveyHit(description: string, foodCategory: string, foodCode: number): UsdaSearchHit {
  return { ...appleRaw, description, foodCategory, foodCode }
}

const appleNutrients = { energyKcal: 61, proteinG: 0.17, carbohydrateG: 14.8, fatG: 0.15 }

/** Hand-made: the recorded apple with its protein entry (1003) replaced, or dropped without one. */
function appleWithProtein(entry?: UsdaSearchHit['foodNutrients'][number]): UsdaSearchHit {
  const others = appleRaw.foodNutrients.filter(({ nutrientId }) => nutrientId !== 1003)
  return { ...appleRaw, foodNutrients: entry ? [...others, entry] : others }
}

describe('fromUsdaSearchHit', () => {
  it('maps a Survey hit to a full food per 100 g (2709215)', () => {
    expect(fromUsdaSearchHit(appleRaw)).toEqual({
      source: 'usda',
      externalId: '2709215',
      name: 'Apple, raw',
      category: 'fruit',
      brand: null,
      imageUrl: null,
      preparation: null,
      serving: null,
      basis: { amount: 100, unit: 'g' },
      reference: { amount: 100, unit: 'g' },
      nutrients: appleNutrients,
    })
  })

  it.each([
    ['1008 before the kJ entry (174608)', chickenBreastRoll, 134],
    ['the specific factor (2048) before the general one (2646170)', chickenBreastRaw, 112],
    ['the general factor (2047) when it is the only one (2759004)', lunchmeat, 100],
    [
      'kJ converted when it is the only entry (hand-made: 1062 1100 kJ)',
      { ...appleRaw, foodNutrients: [{ nutrientId: 1062, unitName: 'kJ', value: 1100 }] },
      262.91,
    ],
    [
      '1008 before both Atwater factors (hand-made: 2047 59, 2048 60, 1008 61 KCAL)',
      {
        ...appleRaw,
        foodNutrients: [
          { nutrientId: 2047, unitName: 'KCAL', value: 59 },
          { nutrientId: 2048, unitName: 'KCAL', value: 60 },
          { nutrientId: 1008, unitName: 'KCAL', value: 61 },
        ],
      },
      61,
    ],
    [
      'the next entry when 1008 is null (hand-made: 1008 null, 2048 112 KCAL)',
      {
        ...appleRaw,
        foodNutrients: [
          { nutrientId: 1008, unitName: 'KCAL', value: null },
          { nutrientId: 2048, unitName: 'KCAL', value: 112 },
        ],
      },
      112,
    ],
  ])('takes energy from %s', (_case, hit, energyKcal) => {
    expect(fromUsdaSearchHit(hit)?.nutrients.energyKcal).toBe(energyKcal)
  })

  it('keeps a reported 0 as 0, not unknown (2646170)', () => {
    expect(fromUsdaSearchHit(chickenBreastRaw)?.nutrients.carbohydrateG).toBe(0)
  })

  it('leaves a negative value unknown, never 0 (2727569)', () => {
    expect(fromUsdaSearchHit(chickenBreastWithSkin)?.nutrients).toEqual({
      energyKcal: 133,
      proteinG: 21.4,
      carbohydrateG: null,
      fatG: 4.78,
    })
  })

  it.each([
    ['a missing entry (no 1003)', appleWithProtein()],
    ['an entry without a value', appleWithProtein({ nutrientId: 1003, unitName: 'G' })],
    [
      'an entry whose value is null',
      appleWithProtein({ nutrientId: 1003, unitName: 'G', value: null }),
    ],
    [
      'an entry in another unit (MG)',
      appleWithProtein({ nutrientId: 1003, unitName: 'MG', value: 170 }),
    ],
    ['an entry without a unit', appleWithProtein({ nutrientId: 1003, value: 0.17 })],
  ])('leaves protein unknown for %s (hand-made)', (_case, hit) => {
    expect(fromUsdaSearchHit(hit)?.nutrients).toEqual({ ...appleNutrients, proteinG: null })
  })

  it('compares units ignoring case (hand-made: kcal and g)', () => {
    const lowercase = appleRaw.foodNutrients.map((entry) => ({
      ...entry,
      unitName: entry.unitName?.toLowerCase(),
    }))

    expect(fromUsdaSearchHit({ ...appleRaw, foodNutrients: lowercase })?.nutrients).toEqual(
      appleNutrients,
    )
  })

  it.each([
    ['a Branded hit', { ...appleRaw, dataType: 'Branded' }],
    ['a blank description', { ...appleRaw, description: '  ' }],
  ])('skips %s (hand-made)', (_case, hit) => {
    expect(fromUsdaSearchHit(hit)).toBeNull()
  })

  it.each([
    ['a Survey hit, by its food code (2709215: 63101000)', appleRaw, 'fruit'],
    ['an SR Legacy hit, by its food group (174608)', chickenBreastRoll, 'meat'],
    ['a Foundation hit, by its food group (2646170)', chickenBreastRaw, 'poultry'],
    [
      'an egg filed under dairy, by its name (hand-made from SR Legacy 173424)',
      srLegacyHit('Egg, whole, cooked, hard-boiled', 'Dairy and Egg Products'),
      'egg',
    ],
    [
      'Eggnog, which is not an egg (hand-made from SR Legacy 171258)',
      srLegacyHit('Eggnog', 'Dairy and Egg Products'),
      'dairy',
    ],
    [
      'an egg roll outside dairy, which keeps its group (hand-made from SR Legacy 172103)',
      srLegacyHit('Egg rolls, pork, refrigerated, heated', 'Meals, Entrees, and Side Dishes'),
      'mixed_dish',
    ],
    [
      'a formula coded under milk, by its WWEIA category (hand-made from Survey 2705519)',
      surveyHit('Infant formula, Similac, NFS', 'Formula, prepared from powder', 11710030),
      'baby_food',
    ],
    [
      'a baby cereal coded under grains, by its WWEIA category (hand-made from Survey 2708492)',
      surveyHit('Baby Toddler cereal, oatmeal, dry', 'Baby food: cereals', 57804000),
      'baby_food',
    ],
  ])('maps the group of %s', (_case, hit, category) => {
    expect(fromUsdaSearchHit(hit)?.category).toBe(category)
  })

  it.each([
    [
      'a Survey recipe ingredient (hand-made from 2710788: 99995620)',
      { ...appleRaw, foodCategory: 'Not included in a food category', foodCode: 99995620 },
    ],
    [
      'a group that mixes every kind (hand-made from SR Legacy 167629)',
      srLegacyHit('Melon, banana (Navajo)', 'American Indian/Alaska Native Foods'),
    ],
    [
      'a Survey hit without a food code, its WWEIA name read only for baby foods (hand-made)',
      { ...appleRaw, foodCode: undefined },
    ],
    ['a hit without a group (hand-made)', { ...chickenBreastRaw, foodCategory: undefined }],
  ])('leaves the group unknown for %s', (_case, hit) => {
    expect(fromUsdaSearchHit(hit)).toMatchObject({ category: null })
  })

  it('trims the description (hand-made)', () => {
    expect(fromUsdaSearchHit({ ...appleRaw, description: ' Apple, raw ' })?.name).toBe('Apple, raw')
  })
})
