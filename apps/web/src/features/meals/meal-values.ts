import {
  FOOD_SEARCH_LIMITS,
  type FoodSearchResult,
  type FoodSource,
  MEAL_LIMITS,
  type Meal,
  type MealInput,
  MealInputSchema,
  type MealItem,
  type MealItemInput,
  type MealReplace,
  type MealType,
  type NutrientTotal,
  type NutritionTotals,
} from '@nouri-pilot/contracts'

const pad = (value: number) => String(value).padStart(2, '0')

/** The calendar day of `date` on this device, YYYY-MM-DD. */
export function localDateOf(date: Date): string {
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`
}

/** The wall-clock time of `date` on this device, HH:MM. */
export function currentTimeOf(date: Date): string {
  return `${pad(date.getHours())}:${pad(date.getMinutes())}`
}

/** The IANA zone this browser reports, such as Europe/Berlin. */
export function browserTimeZone(): string {
  return Intl.DateTimeFormat().resolvedOptions().timeZone
}

/** `date` moved by whole days. Works in UTC, so daylight saving time never skips or repeats a day. */
export function shiftDate(date: string, days: number): string {
  const day = new Date(`${date}T00:00:00Z`)
  day.setUTCDate(day.getUTCDate() + days)
  return day.toISOString().slice(0, 10)
}

/** 'Saturday, December 5, 2026' for '2026-12-05'. en-US like the rest of the interface's text. */
export function formatDay(date: string): string {
  return new Date(`${date}T00:00:00Z`).toLocaleDateString('en-US', {
    dateStyle: 'full',
    timeZone: 'UTC',
  })
}

/** 'Saturday' for '2026-12-05', read like formatDay. */
export function formatWeekday(date: string): string {
  return new Date(`${date}T00:00:00Z`).toLocaleDateString('en-US', {
    weekday: 'long',
    timeZone: 'UTC',
  })
}

const amount = new Intl.NumberFormat('en-US', { maximumFractionDigits: 1 })

/**
 * A value as the interface shows it: energy in whole kcal, every other unit to one decimal. Only the
 * display rounds; stored values and sums keep full precision. Figures worked out from shown ones
 * (remaining, over) start from this, so the numbers on screen add up.
 */
export function shownAmount(value: number, unit: string): number {
  const scale = unit === 'kcal' ? 1 : 10
  // `|| 0` turns -0, which Intl writes as '-0', into 0.
  return Math.round(value * scale) / scale || 0
}

/** '12.1 g' or '1,329 kcal', or 'unknown' for a value nobody entered (null), never shown as 0. */
export function formatAmount(value: number | null, unit: string): string {
  return value === null ? 'unknown' : `${amount.format(shownAmount(value, unit))} ${unit}`
}

const quantity = new Intl.NumberFormat('en-US', { maximumFractionDigits: 3 })

/** '0.25 cup': a quantity at its column's scale, numeric(10,3), so the list matches the edit form. */
export function formatQuantity(value: number, unit: string): string {
  return `${quantity.format(value)} ${unit}`
}

/** '1 food', '2 foods': the interface calls a meal item a food. */
export function foodCount(count: number): string {
  return `${count} ${count === 1 ? 'food' : 'foods'}`
}

/** Each food source's name, as its credit names it. */
export const FOOD_SOURCE_NAMES: Record<FoodSource, string> = {
  usda: 'USDA FoodData Central',
  open_food_facts: 'Open Food Facts',
  custom: 'Custom foods',
}

/**
 * 'Source: USDA FoodData Central.', or 'Sources: USDA FoodData Central and Open Food Facts.': the
 * sources of the foods listed, in list order.
 */
export function foodSources(foods: readonly FoodSearchResult[]): string {
  const names = [...new Set(foods.map((food) => FOOD_SOURCE_NAMES[food.source]))]
  const list = new Intl.ListFormat('en-US').format(names)
  return `${names.length === 1 ? 'Source' : 'Sources'}: ${list}.`
}

/** The product's page on Open Food Facts, which its licence asks to link; null for other foods. */
export function openFoodFactsPage({ source, externalId }: FoodSearchResult): string | null {
  return source === 'open_food_facts' && externalId !== null
    ? `https://world.openfoodfacts.org/product/${encodeURIComponent(externalId)}`
    : null
}

/**
 * A lower bound that shows as 0 (some foods have no value, the rest add up to nothing shown) says
 * nothing, so it reads as unknown, never 'at least 0'. A known 0 stays 0.
 */
export function isUnknownTotal({ sum, unknownItems }: NutrientTotal, unit: string): boolean {
  return unknownItems > 0 && shownAmount(sum, unit) === 0
}

/** A total that never presents a partial sum as complete: 'at least 550 kcal (2 foods unknown)'. */
export function totalLabel(total: NutrientTotal, unit: string): string {
  if (total.unknownItems === 0) return formatAmount(total.sum, unit)
  const note = `(${foodCount(total.unknownItems)} unknown)`
  if (isUnknownTotal(total, unit)) return `Unknown ${note}`
  return `at least ${formatAmount(total.sum, unit)} ${note}`
}

/**
 * Per nutrient, the sum of the known values and the number of foods whose value is unknown: a mirror
 * of totalNutrition in services/api/src/lib/meal-rules.ts (the web may import only the contracts).
 * Unknown (null) is never added as 0, so while unknownItems is above 0 the sum is a lower bound. The
 * demo store totals its days with it and the diary its categories and meals, so no total differs
 * from the API's day totals by float rounding.
 */
export function totalNutrition(items: readonly MealItem[]): NutritionTotals {
  return {
    energyKcal: total(
      items.map((item) => item.energyKcal),
      100,
    ), // numeric(9,2)
    proteinG: total(
      items.map((item) => item.proteinG),
      1000,
    ), // numeric(9,3)
    carbohydrateG: total(
      items.map((item) => item.carbohydrateG),
      1000,
    ),
    fatG: total(
      items.map((item) => item.fatG),
      1000,
    ),
  }
}

/** Sums at the column's scale as integers, so 0.1 + 0.2 is exactly 0.3. */
function total(values: readonly (number | null)[], scale: number): NutrientTotal {
  let scaledSum = 0
  let unknownItems = 0
  for (const value of values) {
    if (value === null) unknownItems += 1
    else scaledSum += Math.round(value * scale)
  }
  return { sum: scaledSum / scale, unknownItems }
}

/** A stored meal as the input that saves it unchanged: the start of any change made outside the form. */
export function mealInputOf(meal: Meal): MealInput {
  return {
    mealType: meal.mealType,
    localDate: meal.localDate,
    localTime: meal.localTime,
    timezone: meal.timezone,
    items: meal.items.map(
      ({ description, quantity, unit, energyKcal, proteinG, carbohydrateG, fatG }) => ({
        description,
        quantity,
        unit,
        energyKcal,
        proteinG,
        carbohydrateG,
        fatG,
      }),
    ),
  }
}

/**
 * The PUT body that removes one food and keeps the others in order. It carries the version that was
 * read, so the API refuses it if the meal changed since (409 conflict) instead of dropping foods the
 * user never saw.
 * shortcut: the kept foods go back as user input, so the API stores them as user_entered, which every
 * food is today. Once foods come from the catalog or an AI estimate, carry their provenance in the
 * replace body (or add a per-food delete) so that removing one food never relabels the others.
 */
export function withoutItem(meal: Meal, itemId: string): MealReplace {
  const input = mealInputOf({ ...meal, items: meal.items.filter(({ id }) => id !== itemId) })
  return { ...input, version: meal.version }
}

export function mealTypeLabel(mealType: MealType): string {
  return mealType.charAt(0).toUpperCase() + mealType.slice(1)
}

/** A blank number field means unknown (null), never 0. Unparseable text becomes NaN, which the schema rejects. */
export function numberOrNull(value: FormDataEntryValue | undefined): number | null {
  const text = typeof value === 'string' ? value.trim() : ''
  return text === '' ? null : Number(text)
}

/**
 * The contract's trim().min(1) for the browser's own check, which then names the field: `required`
 * alone accepts a value of only spaces. JavaScript's \s is the whitespace that trim() removes.
 */
export const notBlank = { pattern: String.raw`\s*\S[\s\S]*`, title: 'Must not be blank' }

type Nutrients = Pick<MealItemInput, 'energyKcal' | 'proteinG' | 'carbohydrateG' | 'fatG'>

/**
 * A food's nutrients for `amount` of its basis unit (150 for 150 g of a per-100 g food, 250 for
 * 250 ml of a per-100 ml one), at the columns' scale: kcal to 2 decimals, grams to 3. Always from
 * the per-basis values, so rescaling never compounds rounding. Unknown (null) stays unknown; a
 * reported 0 stays 0.
 */
export function nutrientsFor(food: FoodSearchResult, amount: number): Nutrients {
  const factor = amount / food.basis.amount
  const scaled = (value: number | null, decimals: number) =>
    value === null ? null : Math.round(value * factor * 10 ** decimals) / 10 ** decimals
  const { energyKcal, proteinG, carbohydrateG, fatG } = food.nutrients
  return {
    energyKcal: scaled(energyKcal, 2), // numeric(9,2)
    proteinG: scaled(proteinG, 3), // numeric(9,3)
    carbohydrateG: scaled(carbohydrateG, 3),
    fatG: scaled(fatG, 3),
  }
}

/**
 * The quantity a picked food fills in: the row's own when its unit (trimmed, case ignored) is the
 * food's basis unit and the quantity is within MEAL_LIMITS, otherwise the basis amount (100 g or
 * 100 ml).
 */
export function quantityFor(
  food: FoodSearchResult,
  row: { quantity: number | null; unit: string },
): number {
  const { quantity } = row
  const own =
    row.unit.trim().toLowerCase() === food.basis.unit &&
    quantity !== null &&
    quantity >= MEAL_LIMITS.minQuantity &&
    quantity <= MEAL_LIMITS.maxQuantity
  return own ? quantity : food.basis.amount
}

/**
 * The one message the Food field's list shows while it has no results, or undefined when it has
 * results. Checked in order: too short, searching, failed, not configured, no match.
 */
export function foodSearchMessage(state: {
  text: string
  searching: boolean
  failed: boolean
  /** false: the server said it has no food provider. undefined: no answer yet. */
  configured: boolean | undefined
  count: number
}): string | undefined {
  if (state.count > 0) return undefined
  if (state.text.trim().length < FOOD_SEARCH_LIMITS.minQueryLength) {
    return `Type ${FOOD_SEARCH_LIMITS.minQueryLength} or more letters to search foods.`
  }
  if (state.searching) return 'Searching…'
  if (state.failed) {
    return 'Food search is unavailable right now. You can still type the food and its nutrients.'
  }
  if (state.configured === false) {
    return 'Food search is not set up on this server. You can still type the food and its nutrients.'
  }
  return 'No matching foods.'
}

/**
 * Reads a meal form (one set of item fields per row, in row order) into MealInput and validates it
 * with the contract. The day and zone are not form fields: a new meal takes the viewed day and the
 * browser's zone, and an edit keeps the meal's own.
 */
export function readMealForm(
  form: FormData,
  { localDate, timezone }: Pick<MealInput, 'localDate' | 'timezone'>,
) {
  const column = (name: string) => form.getAll(name)
  const quantities = column('quantity')
  const units = column('unit')
  const energy = column('energyKcal')
  const protein = column('proteinG')
  const carbohydrate = column('carbohydrateG')
  const fat = column('fatG')
  return MealInputSchema.safeParse({
    mealType: form.get('mealType'),
    localDate,
    localTime: form.get('localTime'),
    timezone,
    items: column('description').map((description, row) => ({
      description,
      quantity: numberOrNull(quantities[row]),
      unit: units[row],
      energyKcal: numberOrNull(energy[row]),
      proteinG: numberOrNull(protein[row]),
      carbohydrateG: numberOrNull(carbohydrate[row]),
      fatG: numberOrNull(fat[row]),
    })),
  })
}
