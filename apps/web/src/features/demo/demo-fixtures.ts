import type {
  BodyMeasurement,
  BodyMeasurementInput,
  FoodCategory,
  FoodSearchResult,
  Goals,
  MealInput,
  MealItemInput,
  MealType,
} from '@nouri-pilot/contracts'
import { localDateOf, shiftDate } from '@/features/meals/meal-values'
import type { ActivityEntry, DailyMetrics, DayTracking } from '@/features/tracking/tracking'

/*
 * The demo's sample data, and the only place it lives, so no component hardcodes a number. Days are
 * counted back from today (0 is today, 1 yesterday): the sample covers today and the 13 days before
 * it, so the current and the previous week both have data. Nothing here is a recommendation.
 */

/** The demo's goals, never advice: what the demo store starts with. */
export const DEMO_GOALS: Goals = {
  energyKcal: 2000,
  proteinG: 120,
  carbohydrateG: 220,
  fatG: 65,
  weightKg: 70,
}

/** Today and the 13 days before it. */
const SAMPLE_DAYS = 14

/** A meal without its day and zone, which demoMeals fills in. */
type MealTemplate = Omit<MealInput, 'localDate' | 'timezone'>

/** One food, amount first, then kcal and protein, carbohydrate and fat in grams. null is unknown. */
function food(
  description: string,
  quantity: number,
  unit: string,
  energyKcal: number | null,
  proteinG: number | null,
  carbohydrateG: number | null,
  fatG: number | null,
): MealItemInput {
  return { description, quantity, unit, energyKcal, proteinG, carbohydrateG, fatG }
}

function meal(mealType: MealType, localTime: string, items: MealItemInput[]): MealTemplate {
  return { mealType, localTime, items }
}

/** Today so far: no dinner yet, so the diary shows an empty category next to logged ones. */
const TODAY: MealTemplate[] = [
  meal('breakfast', '08:15', [
    food('Greek yogurt, plain 2%', 200, 'g', 146, 20, 8, 4),
    food('Blueberries', 75, 'g', 43, 0.5, 10.9, 0.2),
    food('Granola', 40, 'g', 180, 4, 25.6, 6.8),
  ]),
  meal('lunch', '12:40', [
    food('Grilled chicken breast', 150, 'g', 248, 46.5, 0, 5.4),
    food('Quinoa, cooked', 185, 'g', 222, 8.1, 39.4, 3.6),
    food('Side salad with olive oil dressing', 1, 'bowl', 130, 2, 7, 11),
  ]),
  meal('snack', '15:30', [
    food('Apple', 1, 'medium', 95, 0.5, 25, 0.3),
    food('Almonds', 28, 'g', 164, 6, 6.1, 14.2),
  ]),
]

/** Complete days, repeated from two days ago back to the start of the sample. */
const FULL_DAYS: MealTemplate[][] = [
  // About 1,415 kcal known: the soup's energy and fat are unknown, so its totals read "at least".
  [
    meal('breakfast', '07:45', [
      food('Rolled oats', 50, 'g', 190, 6.6, 33.9, 3.3),
      food('Milk, 2%', 250, 'ml', 122, 8.1, 11.7, 4.8),
      food('Banana', 1, 'medium', 105, 1.3, 27, 0.4),
    ]),
    meal('lunch', '12:30', [
      food('Homemade lentil soup', 1, 'bowl', null, 18, 40, null),
      food('Whole-grain bread', 2, 'slice', 160, 8, 28, 2.2),
    ]),
    meal('snack', '16:00', [
      food('Hummus', 60, 'g', 100, 4.7, 8.6, 5.8),
      food('Carrot sticks', 100, 'g', 41, 0.9, 9.6, 0.2),
    ]),
    meal('dinner', '19:15', [
      food('Baked salmon', 150, 'g', 309, 33, 0, 18.6),
      food('Brown rice, cooked', 195, 'g', 216, 5, 44.8, 1.8),
      food('Steamed broccoli', 150, 'g', 53, 3.6, 10.5, 0.6),
      food('Olive oil', 1, 'tbsp', 119, 0, 0, 13.5),
    ]),
  ],
  // About 2,344 kcal: the day over the goal.
  [
    meal('breakfast', '08:00', [
      food('Scrambled eggs', 3, 'egg', 273, 18.3, 3, 20.4),
      food('Sourdough toast', 2, 'slice', 230, 9, 44, 1.6),
      food('Butter', 10, 'g', 72, 0.1, 0, 8.1),
      food('Orange juice', 250, 'ml', 112, 1.7, 25.8, 0.5),
    ]),
    meal('lunch', '13:00', [
      food('Chicken burrito', 1, 'serving', 760, 40, 86, 26),
      food('Tortilla chips', 30, 'g', 142, 2, 18.6, 6.8),
    ]),
    meal('snack', '16:30', [food('Chocolate chip cookies', 2, 'cookie', 196, 2.2, 26.4, 9.6)]),
    meal('dinner', '19:30', [
      food('Spaghetti bolognese', 350, 'g', 520, 28, 62, 16),
      food('Parmesan, grated', 10, 'g', 39, 3.6, 0.3, 2.6),
    ]),
  ],
  // About 1,858 kcal, with two snacks.
  [
    meal('breakfast', '07:30', [
      food('Whole-grain toast', 2, 'slice', 160, 8, 28, 2.2),
      food('Avocado', 70, 'g', 112, 1.4, 6, 10.3),
      food('Poached egg', 1, 'egg', 72, 6.3, 0.4, 4.8),
    ]),
    meal('lunch', '12:45', [
      food('Turkey and cheese sandwich', 1, 'sandwich', 420, 28, 38, 16),
      food('Apple', 1, 'medium', 95, 0.5, 25, 0.3),
    ]),
    meal('snack', '15:45', [
      food('Whey protein shake', 300, 'ml', 120, 24, 3, 1.5),
      food('Banana', 1, 'medium', 105, 1.3, 27, 0.4),
    ]),
    meal('dinner', '19:00', [
      food('Chicken stir-fry with vegetables', 350, 'g', 420, 38, 22, 18),
      food('Jasmine rice, cooked', 180, 'g', 234, 4.9, 51, 0.5),
    ]),
    meal('snack', '21:00', [food('Dark chocolate, 70%', 20, 'g', 120, 1.6, 9.2, 8.5)]),
  ],
  // About 1,872 kcal; the wine's energy is alcohol, beyond its macros.
  [
    meal('breakfast', '08:10', [
      food('Overnight oats with chia', 250, 'g', 330, 12, 48, 10),
      food('Coffee with oat milk', 300, 'ml', 60, 1, 8, 2.5),
    ]),
    meal('lunch', '12:15', [
      food('Tuna and bean salad', 1, 'bowl', 450, 36, 30, 20),
      food('Whole-grain crackers', 30, 'g', 130, 3, 20, 4.5),
    ]),
    meal('snack', '16:00', [
      food('Cottage cheese', 150, 'g', 147, 16.5, 5.1, 6.5),
      food('Pineapple', 100, 'g', 50, 0.5, 13.1, 0.1),
    ]),
    meal('dinner', '19:45', [
      food('Vegetable pizza', 2, 'slice', 560, 24, 70, 20),
      food('Green salad', 100, 'g', 20, 1.5, 3.5, 0.2),
      food('Red wine', 150, 'ml', 125, 0.1, 3.8, 0),
    ]),
  ],
  // About 1,889 kcal; the sparkling water is a known 0, which is not the same as unknown.
  [
    meal('breakfast', '07:50', [food('Banana peanut butter smoothie', 400, 'ml', 380, 16, 48, 14)]),
    meal('lunch', '13:10', [
      food('Chicken Caesar wrap', 1, 'wrap', 540, 34, 42, 26),
      food('Sparkling water', 330, 'ml', 0, 0, 0, 0),
    ]),
    meal('snack', '16:20', [
      food('Greek yogurt with honey', 170, 'g', 190, 15, 22, 4.5),
      food('Clementines', 2, 'fruit', 70, 1.3, 17.8, 0.2),
    ]),
    meal('dinner', '19:20', [
      food('Beef and bean chili', 350, 'g', 430, 32, 34, 17),
      food('Cornbread', 1, 'piece', 198, 4.4, 28, 7.2),
      food('Cheddar, shredded', 20, 'g', 81, 4.6, 0.3, 6.6),
    ]),
  ],
]

function mealsOn(daysAgo: number): MealTemplate[] {
  if (daysAgo === 0) return TODAY
  // Yesterday stays empty on purpose, so the demo has an empty day next to full ones.
  if (daysAgo >= 2 && daysAgo < SAMPLE_DAYS)
    return FULL_DAYS[(daysAgo - 2) % FULL_DAYS.length] ?? []
  return []
}

/** The sample meals, dated back from `today` in `timezone`: what the demo store starts with. */
export function demoMeals(today: string, timezone: string): MealInput[] {
  return Array.from({ length: SAMPLE_DAYS }, (_, daysAgo) =>
    mealsOn(daysAgo).map((template) => ({
      ...template,
      localDate: shiftDate(today, -daysAgo),
      timezone,
    })),
  ).flat()
}

type RecordedMetrics = Pick<DailyMetrics, 'waterMl' | 'steps'>

/** Indexed by days ago, today first (today's values are so far). */
const METRICS: RecordedMetrics[] = [
  { waterMl: 1250, steps: 6240 },
  { waterMl: 1500, steps: 4120 },
  { waterMl: 2250, steps: 7480 },
  { waterMl: 1750, steps: 10120 },
  { waterMl: 2000, steps: 6930 },
  { waterMl: 1500, steps: 5410 },
  { waterMl: 2500, steps: 11205 },
  { waterMl: 1750, steps: 6020 },
  { waterMl: 1250, steps: 9640 },
  { waterMl: 2000, steps: 7310 },
  { waterMl: 2250, steps: 4870 },
  { waterMl: 1750, steps: 8450 },
  { waterMl: 2000, steps: 9120 },
  { waterMl: 1500, steps: 5230 },
]

/** Days without sample data (upcoming, or before the sample): nothing recorded. */
const NOTHING_RECORDED: RecordedMetrics = { waterMl: 0, steps: 0 }

const WALK: ActivityEntry = { id: 'walk', name: 'Brisk walk', minutes: 35, energyKcal: 180 }
const STRENGTH: ActivityEntry = {
  id: 'strength',
  name: 'Strength training',
  minutes: 40,
  energyKcal: 210,
}
const CYCLING: ActivityEntry = { id: 'cycling', name: 'Cycling', minutes: 45, energyKcal: 380 }
const YOGA: ActivityEntry = { id: 'yoga', name: 'Yoga', minutes: 30, energyKcal: 110 }

/** Indexed by days ago, today first; [] is a rest day. */
const ACTIVITY: ActivityEntry[][] = [
  [WALK, YOGA],
  [],
  [STRENGTH],
  [WALK],
  [CYCLING],
  [],
  [STRENGTH, WALK],
  [YOGA],
  [WALK],
  [CYCLING],
  [],
  [STRENGTH],
  [WALK],
  [YOGA],
]

/** The demo's metrics and activity on `date`. Never null: the demo tracks everything. */
export function demoTracking(date: string): DayTracking {
  // Both dates parse as UTC midnight, so the difference is a whole number of days.
  const daysAgo = (Date.parse(localDateOf(new Date())) - Date.parse(date)) / 86_400_000
  return {
    metrics: { waterGoalMl: 2000, stepsGoal: 8000, ...(METRICS[daysAgo] ?? NOTHING_RECORDED) },
    activity: ACTIVITY[daysAgo] ?? [],
  }
}

/**
 * Check-ins by days ago, newest first: a weigh-in most mornings, and a tape measure at the start
 * and a week later. Height is measured once, so it, and the bust measured with it, carry forward
 * from the oldest check-in. Yesterday has none, so its weight carries forward from two days ago.
 */
const CHECK_INS: [daysAgo: number, values: Partial<BodyMeasurementInput>][] = [
  [0, { weightKg: 72.4 }],
  [2, { weightKg: 72.6 }],
  [3, { weightKg: 72.5 }],
  [5, { weightKg: 72.8 }],
  [6, { weightKg: 72.7, bodyFatPercent: 27.1, waistCm: 81, hipsCm: 101.5 }],
  [8, { weightKg: 72.9 }],
  [9, { weightKg: 73 }],
  [11, { weightKg: 73.1 }],
  [12, { weightKg: 72.9 }],
  [
    13,
    { weightKg: 73.2, heightCm: 168, bodyFatPercent: 27.5, bustCm: 94, waistCm: 82, hipsCm: 102 },
  ],
]

const NOT_MEASURED: BodyMeasurementInput = {
  weightKg: null,
  heightCm: null,
  bodyFatPercent: null,
  bustCm: null,
  waistCm: null,
  hipsCm: null,
}

/** The sample check-ins, dated back from `today`: what the demo store starts with. */
export function demoMeasurements(today: string): BodyMeasurement[] {
  return CHECK_INS.map(([daysAgo, values]) => ({
    date: shiftDate(today, -daysAgo),
    ...NOT_MEASURED,
    ...values,
  }))
}

/**
 * One FoodData Central record per 100 g, with the group the API maps it to: kcal, then protein,
 * carbohydrate and fat in grams.
 */
function usda(
  fdcId: number,
  name: string,
  category: FoodCategory,
  energyKcal: number | null,
  proteinG: number | null,
  carbohydrateG: number | null,
  fatG: number | null,
): FoodSearchResult {
  return {
    source: 'usda',
    externalId: String(fdcId),
    name,
    category,
    brand: null,
    imageUrl: null,
    basis: { amount: 100, unit: 'g' },
    nutrients: { energyKcal, proteinG, carbohydrateG, fatG },
  }
}

/**
 * One Open Food Facts product as the API maps it: no category, its brand, its front photo (the path
 * under Open Food Facts' image host), then the basis unit, kcal, and protein, carbohydrate and fat
 * in grams.
 */
function product(
  barcode: string,
  name: string,
  brand: string,
  photo: string,
  unit: 'g' | 'ml',
  energyKcal: number,
  proteinG: number,
  carbohydrateG: number,
  fatG: number,
): FoodSearchResult {
  return {
    source: 'open_food_facts',
    externalId: barcode,
    name,
    category: null,
    brand,
    imageUrl: `https://images.openfoodfacts.org/images/products/${photo}`,
    basis: { amount: 100, unit },
    nutrients: { energyKcal, proteinG, carbohydrateG, fatG },
  }
}

/**
 * Saved search results, so the demo's food search works with no account and no key: USDA FoodData
 * Central foods first, then Open Food Facts products, as the API lists them. The USDA values
 * (public domain, CC0) were copied from responses recorded on 2026-12-06 (the banana and the rice
 * on 2026-12-08) and mapped by the API's rules (packages/nutrition/src/usda.ts, whose tests use
 * some of the same records): per 100 g, null where USDA gives no value or a negative one. The demo
 * never calls a provider's search.
 */
export const DEMO_FOODS: readonly FoodSearchResult[] = [
  // Survey (FNDDS): the group from the food code (6x fruit, 56 rice).
  usda(2709215, 'Apple, raw', 'fruit', 61, 0.17, 14.8, 0.15),
  usda(2709196, 'Apple, dried', 'fruit', 243, 0.93, 65.89, 0.32),
  usda(2709294, 'Apple, candied', 'fruit', 134, 1.34, 29.61, 2.15),
  usda(2709224, 'Banana, raw', 'fruit', 97, 0.74, 22.71, 0.28),
  usda(2708408, 'Rice, white, cooked, no added fat', 'grain', 129, 2.67, 27.99, 0.28),
  // Foundation: energy from the Atwater specific factors (2048); USDA reports carbohydrate as 0.
  usda(2646170, 'Chicken, breast, boneless, skinless, raw', 'poultry', 112, 22.5, 0, 1.93),
  // Foundation: USDA reports -0.428 g carbohydrate by difference, so it is unknown here.
  usda(2727569, 'Chicken, breast, meat and skin, raw', 'poultry', 133, 21.4, null, 4.78),
  // Foundation: energy from the general factors (2047), its only energy value.
  usda(2759004, 'Lunchmeat, chicken breast, sliced', 'meat', 100, 16.4, 3.1, 2.46),
  // SR Legacy.
  usda(170903, 'Yogurt, Greek, plain, lowfat', 'dairy', 73, 9.95, 3.94, 1.92),
  // Foundation (2019), with energy as 1008.
  usda(330137, 'Yogurt, Greek, plain, nonfat', 'dairy', 61, 10.3, 3.64, 0.37),

  // Saved Open Food Facts search results (data ODbL, contents DbCL), recorded on 2026-12-09 and
  // mapped by the API's rules (packages/nutrition/src/open-food-facts.ts). Their photos are not
  // saved: the browser loads them from Open Food Facts (CC BY-SA 3.0), the demo's only requests
  // to a third party, and only when one of these products is listed.
  product(
    '0042285009330',
    'Nutella',
    'nutella',
    '004/228/500/9330/front_en.3.200.jpg',
    'g',
    540.54,
    5.405,
    59.459,
    29.73,
  ),
  // Entered per 100 g but sold in ml, so the API reads it per 100 ml.
  product(
    '5449000054227',
    'Coca-Cola Original Taste',
    'Coca-Cola',
    '544/900/005/4227/front_en.563.200.jpg',
    'ml',
    42,
    0,
    10.6,
    0,
  ),
  product(
    '0052603043205',
    'Oat Milk',
    'Pacific Foods',
    '005/260/304/3205/front_en.20.200.jpg',
    'ml',
    75,
    1.667,
    9.583,
    3.333,
  ),
]
