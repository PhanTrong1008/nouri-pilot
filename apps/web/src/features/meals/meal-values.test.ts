import {
  type FoodSearchResult,
  type Meal,
  MealInputSchema,
  type MealItem,
  MealReplaceSchema,
} from '@nouri-pilot/contracts'
import { describe, expect, it } from 'vitest'
import {
  currentTimeOf,
  foodSearchMessage,
  foodSources,
  formatAmount,
  formatDay,
  formatQuantity,
  formatWeekday,
  localDateOf,
  mealInputOf,
  numberOrNull,
  nutrientsFor,
  openFoodFactsPage,
  quantityFor,
  readMealForm,
  shiftDate,
  shownAmount,
  totalLabel,
  totalNutrition,
  withoutItem,
} from '@/features/meals/meal-values'

type ItemFields = Record<
  'description' | 'quantity' | 'unit' | 'energyKcal' | 'proteinG' | 'carbohydrateG' | 'fatG',
  string
>

const rice: ItemFields = {
  description: 'Rice',
  quantity: '150',
  unit: 'g',
  energyKcal: '195',
  proteinG: '4',
  carbohydrateG: '42',
  fatG: '0.4',
}

/** A meal form as the browser submits it: one set of item fields per row, in row order. */
function mealForm(...rows: ItemFields[]): FormData {
  const form = new FormData()
  form.append('mealType', 'lunch')
  form.append('localTime', '12:30')
  for (const row of rows) {
    for (const [name, value] of Object.entries(row)) form.append(name, value)
  }
  return form
}

const day = { localDate: '2026-12-05', timezone: 'Europe/Berlin' }

describe('numberOrNull', () => {
  it.each(['', '  ', undefined])('reads %j as unknown (null)', (value) => {
    expect(numberOrNull(value)).toBeNull()
  })

  it.each([
    ['0', 0],
    [' 12.5 ', 12.5],
  ])('reads %j as %d', (value, expected) => {
    expect(numberOrNull(value)).toBe(expected)
  })

  it('reads text that is not a number as NaN', () => {
    expect(numberOrNull('abc')).toBeNaN()
  })
})

describe('readMealForm', () => {
  // mealType and localTime come from the form; localDate and timezone from the arguments.
  it('reads the rows in order into a valid meal', () => {
    const beans = { ...rice, description: 'Beans', energyKcal: '', fatG: '0' }

    expect(readMealForm(mealForm({ ...rice, description: '  Rice ' }, beans), day)).toEqual({
      success: true,
      data: {
        mealType: 'lunch',
        localDate: '2026-12-05',
        localTime: '12:30',
        timezone: 'Europe/Berlin',
        items: [
          {
            description: 'Rice',
            quantity: 150,
            unit: 'g',
            energyKcal: 195,
            proteinG: 4,
            carbohydrateG: 42,
            fatG: 0.4,
          },
          // A blank nutrient is unknown (null); '0' stays 0.
          {
            description: 'Beans',
            quantity: 150,
            unit: 'g',
            energyKcal: null,
            proteinG: 4,
            carbohydrateG: 42,
            fatG: 0,
          },
        ],
      },
    })
  })

  it.each(['', 'abc'])('fails quantity %j at its item', (quantity) => {
    const result = readMealForm(mealForm({ ...rice, quantity }), day)

    expect(result.error?.issues.map(({ path }) => path)).toEqual([['items', 0, 'quantity']])
  })
})

describe('shiftDate', () => {
  it.each([
    ['2026-01-31', 1, '2026-02-01'],
    ['2026-12-31', 1, '2027-01-01'],
    ['2028-02-28', 1, '2028-02-29'],
    ['2028-03-01', -1, '2028-02-29'],
    // The US moves its clocks on this day; whole days never skip or repeat.
    ['2026-03-08', 1, '2026-03-09'],
  ])('moves %s by %i to %s', (date, days, expected) => {
    expect(shiftDate(date, days)).toBe(expected)
  })
})

describe('device clock', () => {
  // Both build and read the date in the machine's own zone, so the result never depends on it.
  it('reads the local calendar day', () => {
    expect(localDateOf(new Date(2026, 0, 5, 23, 59))).toBe('2026-01-05')
  })

  it('reads the local wall-clock time', () => {
    expect(currentTimeOf(new Date(2026, 0, 5, 7, 5))).toBe('07:05')
  })
})

describe('totalLabel', () => {
  it.each([
    [{ sum: 550, unknownItems: 0 }, 'kcal', '550 kcal'],
    // Energy is shown in whole kcal, grams to one decimal.
    [{ sum: 1234.5, unknownItems: 2 }, 'kcal', 'at least 1,235 kcal (2 foods unknown)'],
    [{ sum: 12.34, unknownItems: 1 }, 'g', 'at least 12.3 g (1 food unknown)'],
    // A lower bound of 0 says nothing, so it reads as unknown; a known 0 stays 0.
    [{ sum: 0, unknownItems: 1 }, 'g', 'Unknown (1 food unknown)'],
    [{ sum: 0.4, unknownItems: 2 }, 'kcal', 'Unknown (2 foods unknown)'],
    [{ sum: 0.4, unknownItems: 1 }, 'g', 'at least 0.4 g (1 food unknown)'],
    [{ sum: 0, unknownItems: 0 }, 'kcal', '0 kcal'],
  ])('labels %o %s as %j', (total, unit, expected) => {
    expect(totalLabel(total, unit)).toBe(expected)
  })
})

describe('shownAmount', () => {
  it.each([
    [1328.5, 'kcal', 1329],
    [1328.4, 'kcal', 1328],
    [12.25, 'g', 12.3],
    [0.04, 'g', 0],
    // Never -0, which Intl would write as '-0'.
    [-0.3, 'kcal', 0],
  ])('shows %d %s as %d', (value, unit, expected) => {
    expect(Object.is(shownAmount(value, unit), expected)).toBe(true)
  })
})

/** A stored food; ids are fixed so a test can name the one it removes. */
function storedItem(id: string, fields: Partial<MealItem>): MealItem {
  return {
    id,
    description: 'Food',
    quantity: 100,
    unit: 'g',
    energyKcal: 100,
    proteinG: 1,
    carbohydrateG: 1,
    fatG: 1,
    nutritionSource: 'user_entered',
    ...fields,
  }
}

const yogurt = storedItem('5f0d6a0e-7f0c-4f43-9a35-2d8a2d6a3e01', {
  description: 'Greek yogurt',
  quantity: 170,
  energyKcal: 150,
  proteinG: 17,
  carbohydrateG: 6,
  fatG: 4,
})
const granola = storedItem('5f0d6a0e-7f0c-4f43-9a35-2d8a2d6a3e02', {
  description: 'Homemade granola',
  quantity: 0.25,
  unit: 'cup',
  energyKcal: null,
  carbohydrateG: null,
})
const berries = storedItem('5f0d6a0e-7f0c-4f43-9a35-2d8a2d6a3e03', { description: 'Blueberries' })

const breakfast: Meal = {
  id: '9b2e4c1a-3d5f-4e6a-8b7c-1d2e3f4a5b6c',
  mealType: 'breakfast',
  eatenAt: '2026-12-05T07:15:00.000Z',
  timezone: 'Europe/Berlin',
  localDate: '2026-12-05',
  localTime: '08:15',
  version: '7',
  items: [yogurt, granola, berries],
}

/** What the form would send for a food: no id, no nutrition source. */
const inputOf = ({ id: _id, nutritionSource: _source, ...fields }: MealItem) => fields

describe('mealInputOf', () => {
  it('keeps the meal and every food, unknown values still null', () => {
    const input = mealInputOf(breakfast)

    expect(input).toEqual({
      mealType: 'breakfast',
      localDate: '2026-12-05',
      localTime: '08:15',
      timezone: 'Europe/Berlin',
      items: [inputOf(yogurt), inputOf(granola), inputOf(berries)],
    })
    expect(input.items[1]).toMatchObject({ energyKcal: null, carbohydrateG: null })
    expect(MealInputSchema.safeParse(input).success).toBe(true)
  })
})

describe('withoutItem', () => {
  it('removes only that food, keeps the order and carries the version that was read', () => {
    const body = withoutItem(breakfast, granola.id)

    expect(body).toEqual({
      ...mealInputOf(breakfast),
      items: [inputOf(yogurt), inputOf(berries)],
      version: '7',
    })
    expect(MealReplaceSchema.safeParse(body).success).toBe(true)
  })
})

// The rule of totalNutrition in services/api/src/lib/meal-rules.ts.
describe('totalNutrition', () => {
  it('counts an unknown value per nutrient instead of adding it as 0', () => {
    expect(totalNutrition([yogurt, granola, berries])).toEqual({
      energyKcal: { sum: 250, unknownItems: 1 },
      proteinG: { sum: 19, unknownItems: 0 },
      carbohydrateG: { sum: 7, unknownItems: 1 },
      fatG: { sum: 6, unknownItems: 0 },
    })
  })

  it('sums at the column scale, so decimals stay exact', () => {
    const items = [0.1, 0.2].map((value, index) =>
      storedItem(String(index), { energyKcal: value, proteinG: value }),
    )

    expect(totalNutrition(items)).toMatchObject({
      energyKcal: { sum: 0.3, unknownItems: 0 },
      proteinG: { sum: 0.3, unknownItems: 0 },
    })
  })

  it('is 0 with nothing unknown for no foods', () => {
    expect(totalNutrition([]).energyKcal).toEqual({ sum: 0, unknownItems: 0 })
  })
})

describe('formatAmount', () => {
  it('writes an unknown value as unknown, never 0', () => {
    expect(formatAmount(null, 'g')).toBe('unknown')
  })

  it('rounds to one decimal', () => {
    expect(formatAmount(12.125, 'g')).toBe('12.1 g')
  })

  it('writes energy in whole kcal', () => {
    expect(formatAmount(1328.5, 'kcal')).toBe('1,329 kcal')
    expect(formatAmount(100.4, 'kcal')).toBe('100 kcal')
  })
})

describe('formatQuantity', () => {
  it.each([
    [0.25, 'cup', '0.25 cup'],
    [0.001, 'kg', '0.001 kg'],
    [150, 'g', '150 g'],
    [999_999.999, 'g', '999,999.999 g'],
  ])('writes %d %s as %j, at the column scale', (value, unit, expected) => {
    expect(formatQuantity(value, unit)).toBe(expected)
  })
})

describe('formatDay', () => {
  it('writes the full en-US date', () => {
    expect(formatDay('2026-12-05')).toBe('Saturday, December 5, 2026')
  })
})

describe('formatWeekday', () => {
  it('names the calendar day itself, whatever the machine zone', () => {
    expect(formatWeekday('2026-12-07')).toBe('Monday')
  })
})

/** Values from USDA FoodData Central records (CC0), per 100 g. */
function usdaFood(
  fdcId: number,
  name: string,
  energyKcal: number | null,
  proteinG: number | null,
  carbohydrateG: number | null,
  fatG: number | null,
): FoodSearchResult {
  return {
    source: 'usda',
    externalId: String(fdcId),
    name,
    // Filling a row never reads these.
    category: null,
    brand: null,
    imageUrl: null,
    basis: { amount: 100, unit: 'g' },
    nutrients: { energyKcal, proteinG, carbohydrateG, fatG },
  }
}

/** Open Food Facts product 5449000054227 (ODbL), as the API maps it: per 100 ml. */
const cocaCola: FoodSearchResult = {
  source: 'open_food_facts',
  externalId: '5449000054227',
  name: 'Coca-Cola Original Taste',
  category: null,
  brand: 'Coca-Cola',
  imageUrl:
    'https://images.openfoodfacts.org/images/products/544/900/005/4227/front_en.563.200.jpg',
  basis: { amount: 100, unit: 'ml' },
  nutrients: { energyKcal: 42, proteinG: 0, carbohydrateG: 10.6, fatG: 0 },
}

const apple = usdaFood(2709215, 'Apple, raw', 61, 0.17, 14.8, 0.15)
// USDA reports -0.428 g carbohydrate by difference: unknown, never an invented 0.
const breastWithSkin = usdaFood(
  2727569,
  'Chicken, breast, meat and skin, raw',
  133,
  21.4,
  null,
  4.78,
)
const skinlessBreast = usdaFood(
  2646170,
  'Chicken, breast, boneless, skinless, raw',
  112,
  22.5,
  0,
  1.93,
)

describe('nutrientsFor', () => {
  it('scales the per-100 g values to the amount', () => {
    expect(nutrientsFor(apple, 200)).toEqual({
      energyKcal: 122,
      proteinG: 0.34,
      carbohydrateG: 29.6,
      fatG: 0.3,
    })
  })

  it('rounds to the column scale, so float noise never reaches the form', () => {
    // 14.8 × 1.5 is 22.200000000000003 in floating point.
    expect(nutrientsFor(apple, 150)).toEqual({
      energyKcal: 91.5,
      proteinG: 0.255,
      carbohydrateG: 22.2,
      fatG: 0.225,
    })
  })

  it('keeps an unknown value unknown', () => {
    expect(nutrientsFor(breastWithSkin, 50)).toEqual({
      energyKcal: 66.5,
      proteinG: 10.7,
      carbohydrateG: null,
      fatG: 2.39,
    })
  })

  it('keeps a reported 0 as 0, not unknown', () => {
    expect(nutrientsFor(skinlessBreast, 150).carbohydrateG).toBe(0)
  })
})

describe('quantityFor', () => {
  it.each([
    [null, 'g', 100],
    [150, 'g', 150],
    [150, ' g ', 150],
    [150, 'G', 150],
    // A unit that cannot be converted to the basis unit.
    [2, 'cup', 100],
    [Number.NaN, 'g', 100],
    [0, 'g', 100],
    [2_000_000, 'g', 100],
  ])('fills %s %j as %d g', (quantity, unit, expected) => {
    expect(quantityFor(apple, { quantity, unit })).toBe(expected)
  })

  it.each([
    [330, 'ml', 330],
    // The SI spelling.
    [330, 'mL', 330],
    [330, 'g', 100],
    [null, '', 100],
  ])('fills %s %j as %d ml for a food per 100 ml', (quantity, unit, expected) => {
    expect(quantityFor(cocaCola, { quantity, unit })).toBe(expected)
  })
})

describe('nutrientsFor a food per 100 ml', () => {
  it('scales by the millilitre', () => {
    expect(nutrientsFor(cocaCola, 330)).toEqual({
      energyKcal: 138.6,
      proteinG: 0,
      carbohydrateG: 34.98,
      fatG: 0,
    })
  })
})

describe('foodSources', () => {
  it.each([
    [[apple], 'Source: USDA FoodData Central.'],
    [[cocaCola], 'Source: Open Food Facts.'],
    [[apple, skinlessBreast, cocaCola], 'Sources: USDA FoodData Central and Open Food Facts.'],
    [[cocaCola, apple], 'Sources: Open Food Facts and USDA FoodData Central.'],
  ])('names the sources of the foods listed, in list order (%#)', (foods, expected) => {
    expect(foodSources(foods)).toBe(expected)
  })
})

describe('openFoodFactsPage', () => {
  it('links an Open Food Facts product to its page, and nothing else', () => {
    expect(openFoodFactsPage(cocaCola)).toBe(
      'https://world.openfoodfacts.org/product/5449000054227',
    )
    expect(openFoodFactsPage(apple)).toBeNull()
    expect(openFoodFactsPage({ ...cocaCola, externalId: null })).toBeNull()
  })
})

describe('foodSearchMessage', () => {
  const idle: Parameters<typeof foodSearchMessage>[0] = {
    text: '',
    searching: false,
    failed: false,
    configured: undefined,
    count: 0,
  }
  const tooShort = 'Type 2 or more letters to search foods.'
  const unavailable =
    'Food search is unavailable right now. You can still type the food and its nutrients.'
  const notSetUp =
    'Food search is not set up on this server. You can still type the food and its nutrients.'

  it.each([
    [{ text: 'a' }, tooShort],
    [{ text: 'a', failed: true }, tooShort],
    [{ text: 'apple', searching: true }, 'Searching…'],
    [{ text: 'apple', failed: true }, unavailable],
    [{ text: 'apple', configured: false, count: 0 }, notSetUp],
    [{ text: 'apple', configured: true, count: 0 }, 'No matching foods.'],
    [{ text: 'apple', configured: true, count: 3 }, undefined],
  ])('shows %o as %j', (state, expected) => {
    expect(foodSearchMessage({ ...idle, ...state })).toBe(expected)
  })
})
