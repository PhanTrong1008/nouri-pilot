import { expect, type Locator, type Page, test } from '@playwright/test'

// The demo needs no account: its sample meals, goals and check-ins live in the tab's memory and every
// page load seeds them again, so each test starts from the same day and nothing it writes outlives it.

type Food = { name: string; quantity: string; energy: string }

// A required field's label ends in Mantine's asterisk ('Meal *'), which getByLabel reads, so the meal
// form's labels are matched as substrings.

/** Opens the header's Log meal dialog and fills in a dinner made of `foods`, without saving it. */
async function fillDinner(page: Page, ...foods: Food[]) {
  await page.getByRole('button', { name: 'Log meal' }).click()
  const dialog = page.getByRole('dialog', { name: 'Log a meal' })
  await dialog.getByLabel('Meal').selectOption({ label: 'Dinner' })
  for (const [index, food] of foods.entries()) {
    if (index > 0) await dialog.getByRole('button', { name: 'Add another food' }).click()
    const fields = dialog.getByRole('group', { name: `Food ${index + 1}` })
    await fields.getByLabel('Food').fill(food.name)
    await fields.getByLabel('Quantity').fill(food.quantity)
    await fields.getByLabel('Energy (kcal)', { exact: true }).fill(food.energy)
  }
  return dialog
}

/** Logs a dinner made of `foods` through the header's Log meal dialog. */
async function logDinner(page: Page, ...foods: Food[]) {
  const dialog = await fillDinner(page, ...foods)
  await dialog.getByRole('button', { name: 'Save meal' }).click()
  await expect(dialog).toBeHidden()
  // Focus goes back to the button that opened the dialog.
  await expect(page.getByRole('button', { name: 'Log meal' })).toBeFocused()
}

/** The day's calories, from the diary's summary line ('3 meals · 1,228 kcal'). */
async function dayKcal(page: Page): Promise<number> {
  const summary = await page.getByText(/^\d+ meals? · /).textContent()
  const kcal = Number(summary?.match(/([\d,.]+) kcal$/)?.[1]?.replaceAll(',', ''))
  // NaN would make every comparison below pass (Object.is(NaN, NaN)), so an unreadable line fails.
  expect(kcal).not.toBeNaN()
  return kcal
}

const curry = { name: 'Lentil curry', quantity: '300', energy: '640' }

test('opens the overview without an account', async ({ page }) => {
  await page.goto('/overview?demo=true')

  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Overview')
  await expect(page).toHaveTitle('Overview · NouriPilot')
  await expect(
    page.getByText(
      'Sample data. Changes stay in this browser tab and are never saved to an account.',
    ),
  ).toBeVisible()
  const week = page.getByRole('navigation', { name: /^Week of / })
  await expect(week.getByRole('listitem')).toHaveCount(7)
  await expect(week.getByRole('link', { name: /, today$/ })).toHaveAttribute('aria-current', 'page')
  await expect(page.getByRole('heading', { name: 'Calories & nutrition' })).toBeVisible()
  await expect(page.getByRole('radio', { name: 'Day' })).toBeChecked()
  await expect(page.getByText('kcal eaten')).toBeVisible()
})

test('switches the nutrition card to the week chart and its summary', async ({ page }) => {
  await page.goto('/overview?demo=true')
  const card = page.getByRole('region', { name: 'Calories & nutrition' })
  // The radio itself is hidden behind its label, which takes the click.
  await card.getByRole('radiogroup').getByText('Week', { exact: true }).click()

  await expect(page).toHaveURL(/[?&]view=week/)
  await expect(card.getByRole('radio', { name: 'Week' })).toBeChecked()
  const week = card
  await expect(week.getByRole('application', { name: 'Calories eaten per day' })).toBeVisible()
  await expect(week.getByText('Days logged')).toBeVisible()
  await expect(week.getByText(/^You logged meals on \d+ of \d+ days?/)).toBeVisible()
  // The chart's numbers as a table for screen readers: a header row and the seven days.
  await expect(
    week.getByRole('table', { name: 'Calories eaten per day' }).getByRole('row'),
  ).toHaveCount(8)
})

test('moves to the previous day and back to today, keeping the demo and the view', async ({
  page,
}) => {
  await page.goto('/overview?demo=true&view=week')
  // The strip's one current day, named like 'Sat 5 December 2026', with ', today' for today.
  const current = page
    .getByRole('navigation', { name: /^Week of / })
    .locator('[aria-current="page"]')
  await expect(current).toHaveAccessibleName(/, today$/)

  await page.getByRole('link', { name: 'Previous day', exact: true }).click()
  await expect(page).toHaveURL((url) => url.searchParams.has('date'))
  const search = new URL(page.url()).searchParams
  expect([search.get('demo'), search.get('view')]).toEqual(['true', 'week'])
  const date = search.get('date') ?? ''
  expect(date).toMatch(/^\d{4}-\d{2}-\d{2}$/)
  await expect(current).toHaveAccessibleName(
    new RegExp(`^\\w{3} ${Number(date.slice(8))} \\w+ \\d{4}$`),
  )

  // Today needs no date in the address, so the page's plain URL always opens the current day.
  await page.getByRole('button', { name: 'Today', exact: true }).click()
  await expect(page).toHaveURL((url) => !url.searchParams.has('date'))
  const back = new URL(page.url()).searchParams
  expect([back.get('demo'), back.get('view')]).toEqual(['true', 'week'])
  await expect(current).toHaveAccessibleName(/, today$/)
})

test('logs a meal into the diary and the day total', async ({ page }) => {
  await page.goto('/overview?demo=true')
  const before = await dayKcal(page)

  await logDinner(page, curry)

  await expect(page.getByText('Dinner saved.')).toBeVisible()
  await expect(
    page
      .getByRole('table', { name: 'Dinner foods' })
      .getByRole('row', { name: /^Lentil curry 300 g 640 kcal/ }),
  ).toBeVisible()
  await expect.poll(() => dayKcal(page)).toBe(before + 640)
})

test('logs one meal when Save meal is double-clicked', async ({ page }) => {
  await page.goto('/overview?demo=true')
  const before = await dayKcal(page)

  const dialog = await fillDinner(page, curry)
  await dialog.getByRole('button', { name: 'Save meal' }).dblclick()
  await expect(dialog).toBeHidden()

  // Log meal is enabled again only when no write is running and the diary has been read again, so
  // a second meal would be listed by now.
  await expect(page.getByRole('button', { name: 'Log meal' })).toBeEnabled()
  await expect(
    page.getByRole('table', { name: 'Dinner foods' }).getByRole('row', { name: /^Lentil curry / }),
  ).toHaveCount(1)
  expect(await dayKcal(page)).toBe(before + 640)
})

test('returns focus to Log meal when the dialog is closed with Escape', async ({ page }) => {
  await page.goto('/overview?demo=true')
  const logMeal = page.getByRole('button', { name: 'Log meal' })
  await logMeal.click()
  const dialog = page.getByRole('dialog', { name: 'Log a meal' })
  // The form takes focus when it opens, so Escape reaches the dialog.
  await expect(dialog.getByLabel('Meal')).toBeFocused()

  await page.keyboard.press('Escape')

  await expect(dialog).toBeHidden()
  await expect(logMeal).toBeFocused()
})

test('edits a food in its row', async ({ page }) => {
  await page.goto('/overview?demo=true')
  await logDinner(page, curry)

  await page.getByRole('button', { name: 'Actions for Lentil curry' }).click()
  await page.getByRole('menuitem', { name: 'Edit' }).click()
  const dialog = page.getByRole('dialog', { name: 'Edit dinner' })
  // The dialog opens at the food that was chosen.
  await expect(dialog.getByLabel('Food')).toBeFocused()
  await dialog.getByLabel('Quantity').fill('450')
  await dialog.getByLabel('Energy (kcal)', { exact: true }).fill('960')
  await dialog.getByRole('button', { name: 'Save meal' }).click()
  await expect(dialog).toBeHidden()

  await expect(page.getByRole('row', { name: /^Lentil curry 450 g 960 kcal/ })).toBeVisible()
  await expect(page.getByRole('row', { name: /^Lentil curry 300 g/ })).toHaveCount(0)
})

test('asks before deleting a food, then removes it', async ({ page }) => {
  await page.goto('/overview?demo=true')
  const before = await dayKcal(page)
  await logDinner(page, curry, { name: 'Naan', quantity: '90', energy: '260' })
  const naan = page.getByRole('row', { name: /^Naan / })
  const curryRow = page.getByRole('row', { name: /^Lentil curry / })
  const naanActions = page.getByRole('button', { name: 'Actions for Naan' })
  const deleteItem = page.getByRole('menuitem', { name: 'Delete' })
  const dinner = page.getByRole('heading', { level: 3, name: 'Dinner' })

  await naanActions.click()
  await deleteItem.click()
  const confirm = page.getByRole('dialog', { name: 'Delete Naan?' })
  await expect(confirm).toContainText("the meal's other foods stay")
  await confirm.getByRole('button', { name: 'Cancel' }).click()
  await expect(confirm).toBeHidden()
  await expect(naan).toBeVisible()
  // Nothing was deleted, so focus goes back to the food's own actions button.
  await expect(naanActions).toBeFocused()

  await naanActions.click()
  await deleteItem.click()
  await confirm.getByRole('button', { name: 'Delete', exact: true }).click()
  await expect(confirm).toBeHidden()
  await expect(page.getByText('Deleted Naan.')).toBeVisible()
  await expect(naan).toHaveCount(0)
  await expect(curryRow).toBeVisible()
  // The row and its actions button are gone, so focus goes to the category's heading.
  await expect(dinner).toBeFocused()

  // The meal's last food takes the meal with it.
  await page.getByRole('button', { name: 'Actions for Lentil curry' }).click()
  await deleteItem.click()
  const last = page.getByRole('dialog', { name: 'Delete Lentil curry?' })
  await expect(last).toContainText('so the whole meal is deleted')
  await last.getByRole('button', { name: 'Delete', exact: true }).click()
  await expect(curryRow).toHaveCount(0)
  await expect(dinner).toBeFocused()
  await expect.poll(() => dayKcal(page)).toBe(before)
})

test('leaves the demo for the home page', async ({ page }) => {
  await page.goto('/overview?demo=true')
  await page.getByRole('link', { name: 'Exit demo' }).click()

  await expect(page).toHaveURL('/')
  await expect(page.getByRole('heading', { level: 1 })).toHaveText(
    'Meals, macros and training in one place',
  )
  // A client-side navigation renames the tab too.
  await expect(page).toHaveTitle('Meals, macros and training in one place · NouriPilot')
  await expect(page.getByRole('link', { name: 'Exit demo' })).toHaveCount(0)
})

test('shows the food diary page with its day totals', async ({ page }) => {
  await page.goto('/meals?demo=true')

  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Food diary')
  await expect(page).toHaveTitle('Food diary · NouriPilot')
  await expect(page.getByRole('heading', { name: 'Day totals' })).toBeVisible()
  for (const category of ['Breakfast', 'Lunch', 'Dinner', 'Snacks']) {
    await expect(page.getByRole('heading', { level: 3, name: category })).toBeVisible()
  }
  // The totals report the same day as the diary.
  const kcal = `${(await dayKcal(page)).toLocaleString('en-US')} kcal`
  await expect(page.getByRole('definition').filter({ hasText: kcal })).toBeVisible()
})

// The demo's food search answers from saved USDA FoodData Central records and Open Food Facts
// products, in the tab. Its options live in a portal, outside the dialog.

/** Expects each of a row's fields, found by its label, to hold its value. */
async function expectValues(fields: Locator, values: Record<string, string>) {
  for (const [label, value] of Object.entries(values)) {
    await expect(fields.getByLabel(label)).toHaveValue(value)
  }
}

test('fills a food from the food search and scales it with the quantity', async ({ page }) => {
  await page.goto('/overview?demo=true')
  const before = await dayKcal(page)
  // No foods yet: the dialog with Dinner picked.
  const dialog = await fillDinner(page)
  const fields = dialog.getByRole('group', { name: 'Food 1' })

  await fields.getByLabel('Food').pressSequentially('apple')
  await expect(page.getByText('3 foods. Source: USDA FoodData Central.')).toBeVisible()
  await page.getByRole('option', { name: /^Apple, raw 100 g: energy 61 kcal/ }).click()

  await expectValues(fields, {
    Food: 'Apple, raw',
    Quantity: '100',
    Unit: 'g',
    'Energy (kcal)': '61',
    'Protein (g)': '0.17',
    'Carbohydrate (g)': '14.8',
    'Fat (g)': '0.15',
  })
  await expect(fields.getByText(/^Filled from USDA FoodData Central: Apple, raw\./)).toBeVisible()

  await fields.getByLabel('Quantity').fill('200')
  await expectValues(fields, {
    'Energy (kcal)': '122',
    'Protein (g)': '0.34',
    'Carbohydrate (g)': '29.6',
    'Fat (g)': '0.3',
  })
  await dialog.getByRole('button', { name: 'Save meal' }).click()
  await expect(dialog).toBeHidden()

  await expect(
    page
      .getByRole('table', { name: 'Dinner foods' })
      .getByRole('row', { name: /^Apple, raw 200 g 122 kcal/ }),
  ).toBeVisible()
  await expect.poll(() => dayKcal(page)).toBe(before + 122)
})

test('picks a food with the keyboard, keeps an unknown value blank, and Escape closes only the list', async ({
  page,
}) => {
  await page.goto('/overview?demo=true')
  const dialog = await fillDinner(page)
  const first = dialog.getByRole('group', { name: 'Food 1' })
  const firstFood = first.getByLabel('Food')

  await firstFood.pressSequentially('meat and skin')
  await expect(
    page.getByRole('option', { name: /^Chicken, breast, meat and skin, raw/ }),
  ).toBeVisible()
  await page.keyboard.press('ArrowDown')
  await page.keyboard.press('Enter')

  // Enter picked the food instead of submitting the form, and focus stayed in Food.
  await expect(firstFood).toBeFocused()
  // USDA reports a negative carbohydrate for this food, so it stays blank: unknown, never 0.
  await expectValues(first, {
    Food: 'Chicken, breast, meat and skin, raw',
    Quantity: '100',
    'Energy (kcal)': '133',
    'Protein (g)': '21.4',
    'Carbohydrate (g)': '',
    'Fat (g)': '4.78',
  })

  // Editing a nutrient makes the row the user's own: the quantity no longer rescales it.
  await first.getByLabel('Carbohydrate (g)', { exact: true }).fill('1')
  await expect(first.getByText(/^Filled from USDA FoodData Central/)).toBeHidden()
  await first.getByLabel('Quantity').fill('150')
  await expect(first.getByLabel('Energy (kcal)', { exact: true })).toHaveValue('133')

  await dialog.getByRole('button', { name: 'Add another food' }).click()
  const secondFood = dialog.getByRole('group', { name: 'Food 2' }).getByLabel('Food')
  await secondFood.pressSequentially('yo')
  await expect(page.getByRole('option', { name: /^Yogurt, Greek, plain, lowfat/ })).toBeVisible()

  // Escape with the list open closes only the list, and the typed text stays.
  await page.keyboard.press('Escape')
  await expect(page.getByRole('listbox')).toBeHidden()
  await expect(dialog).toBeVisible()
  await expect(secondFood).toHaveValue('yo')

  // A click does not open the list. With it closed, one Escape closes the dialog, also in a field
  // where a food was picked.
  await firstFood.click()
  await expect(firstFood).toHaveValue('Chicken, breast, meat and skin, raw')
  await expect(page.getByRole('listbox')).toBeHidden()
  await page.keyboard.press('Escape')
  await expect(dialog).toBeHidden()
  await expect(page.getByRole('button', { name: 'Log meal' })).toBeFocused()
})

test('stops following a picked food when its unit is edited', async ({ page }) => {
  await page.goto('/overview?demo=true')
  const dialog = await fillDinner(page)
  const fields = dialog.getByRole('group', { name: 'Food 1' })

  await fields.getByLabel('Food').pressSequentially('apple')
  await page.getByRole('option', { name: /^Apple, raw 100 g: energy 61 kcal/ }).click()

  // Editing the unit makes the row the user's own too: 2 cup is not 2 g, so no rescale.
  await fields.getByLabel('Unit').fill('cup')
  await expect(fields.getByText(/^Filled from USDA FoodData Central/)).toBeHidden()
  await fields.getByLabel('Quantity').fill('2')
  await expect(fields.getByLabel('Energy (kcal)', { exact: true })).toHaveValue('61')
})

/** The option's thumbnail picture, once loaded and shown (a loaded file has a natural width). */
async function expectPhoto(option: Locator, file: RegExp) {
  const photo = option.locator('img')
  await expect(photo).toHaveAttribute('src', file)
  await expect(photo).toHaveJSProperty('naturalWidth', 192)
  await expect(photo).toHaveCSS('opacity', '1')
}

test('shows a photo or a category icon beside each food, and says photos are illustrative', async ({
  page,
}) => {
  await page.goto('/overview?demo=true')
  const dialog = await fillDinner(page)
  const food = dialog.getByRole('group', { name: 'Food 1' }).getByLabel('Food')
  const note = page.getByText(
    'Photos are illustrative. Your portion, ingredients and preparation may differ.',
  )

  await food.pressSequentially('apple')
  await expectPhoto(page.getByRole('option', { name: /^Apple, raw / }), /apple-red.*\.webp/)
  // No photo fairly shows a dried apple: its category's icon instead (lucide names each icon in its
  // class: fruit's is the apple), and no picture to fail.
  const dried = page.getByRole('option', { name: /^Apple, dried / })
  await expect(dried.locator('svg.lucide-apple')).toBeVisible()
  await expect(dried.locator('img')).toHaveCount(0)
  await expect(note).toBeVisible()

  // Without a photo in the list, there is nothing to qualify. Another category, another icon.
  await food.fill('yogurt')
  const yogurt = page.getByRole('option', { name: /^Yogurt, Greek, plain, lowfat/ })
  await expect(yogurt.locator('svg.lucide-milk')).toBeVisible()
  await expect(page.getByRole('listbox').locator('img')).toHaveCount(0)
  await expect(note).toBeHidden()
})

test('falls back to the icon when a photo fails, and the list still picks by keyboard', async ({
  page,
}) => {
  // Only the picture: the dev server also serves the file's import as a module of the same name.
  await page.route(/apple-red.*\.webp/, (route) =>
    route.request().resourceType() === 'image' ? route.abort() : route.fallback(),
  )
  await page.goto('/overview?demo=true')
  const dialog = await fillDinner(page)
  const fields = dialog.getByRole('group', { name: 'Food 1' })
  const food = fields.getByLabel('Food')

  await food.pressSequentially('apple')
  const apple = page.getByRole('option', { name: /^Apple, raw / })
  // The failed picture is gone, not a broken-image icon: the category icon stays in its place.
  await expect(apple.locator('svg.lucide-apple')).toBeVisible()
  await expect(apple.locator('img')).toHaveCount(0)

  // A later search's photos load as usual.
  await food.fill('banana')
  await expectPhoto(page.getByRole('option', { name: /^Banana, raw / }), /banana.*\.webp/)

  await page.keyboard.press('ArrowDown')
  await page.keyboard.press('Enter')
  await expectValues(fields, { Food: 'Banana, raw', Quantity: '100', 'Energy (kcal)': '97' })
})

/**
 * Every Open Food Facts photo in these tests: a 150 by 200 picture drawn here, so no request leaves
 * for Open Food Facts and no CC BY-SA photo is committed.
 */
const STAND_IN_PHOTO =
  '<svg xmlns="http://www.w3.org/2000/svg" width="150" height="200"><rect width="150" height="200" fill="#b91c1c"/></svg>'

/** Answers Open Food Facts' image host with the stand-in, and fails any other request to it. */
async function standInForOpenFoodFacts(page: Page) {
  await page.route(/^https:\/\/([\w-]+\.)*openfoodfacts\.org\//, (route) =>
    route.request().url().startsWith('https://images.openfoodfacts.org/images/products/')
      ? route.fulfill({ contentType: 'image/svg+xml', body: STAND_IN_PHOTO })
      : route.abort(),
  )
}

test('lists a packaged product with its brand, photo and credit, and fills it per 100 ml', async ({
  page,
}) => {
  await standInForOpenFoodFacts(page)
  await page.goto('/overview?demo=true')
  const dialog = await fillDinner(page)
  const fields = dialog.getByRole('group', { name: 'Food 1' })
  const food = fields.getByLabel('Food')

  // Generic foods first, then packaged products.
  await food.pressSequentially('at')
  await expect(
    page.getByText('6 foods. Sources: USDA FoodData Central and Open Food Facts.'),
  ).toBeVisible()
  await expect(page.getByRole('option').last()).toHaveAccessibleName(/^Oat Milk Pacific Foods /)

  await food.fill('cola')
  await expect(page.getByText('1 food. Source: Open Food Facts.')).toBeVisible()
  // The name, then the brand, then the values per 100 ml.
  const cola = page.getByRole('option', {
    name: /^Coca-Cola Original Taste Coca-Cola 100 ml: energy 42 kcal/,
  })
  const photo = cola.locator('img')
  await expect(photo).toHaveAttribute(
    'src',
    'https://images.openfoodfacts.org/images/products/544/900/005/4227/front_en.563.200.jpg',
  )
  await expect(photo).toHaveAttribute('referrerpolicy', 'no-referrer')
  await expect(photo).toHaveJSProperty('naturalWidth', 150)
  await expect(photo).toHaveCSS('opacity', '1')
  // The pack is drawn whole.
  await expect(photo).toHaveCSS('object-fit', 'contain')
  // The product's own photo is not illustrative, and its licences ask for this credit.
  await expect(page.getByText(/^Photos are illustrative/)).toBeHidden()
  for (const [name, href] of [
    ['Open Food Facts', 'https://world.openfoodfacts.org'],
    ['ODbL', 'https://opendatacommons.org/licenses/odbl/1-0/'],
    ['CC BY-SA 3.0', 'https://creativecommons.org/licenses/by-sa/3.0/'],
  ] as const) {
    await expect(page.getByRole('link', { name, exact: true })).toHaveAttribute('href', href)
  }

  await cola.click()
  await expectValues(fields, {
    Food: 'Coca-Cola Original Taste',
    Quantity: '100',
    Unit: 'ml',
    'Energy (kcal)': '42',
    'Protein (g)': '0',
    'Carbohydrate (g)': '10.6',
    'Fat (g)': '0',
  })
  await expect(
    fields.getByText(/^Filled from Open Food Facts: Coca-Cola Original Taste\./),
  ).toBeVisible()
  // The picked product links to its page, and the row repeats the credit, where keyboard users can
  // reach its links: the list closes when focus leaves the Food field.
  const productPage = fields.getByRole('link', { name: 'Coca-Cola Original Taste' })
  await expect(productPage).toHaveAttribute(
    'href',
    'https://world.openfoodfacts.org/product/5449000054227',
  )
  await productPage.focus()
  for (const name of ['Open Food Facts', 'ODbL', 'CC BY-SA 3.0']) {
    await page.keyboard.press('Tab')
    await expect(fields.getByRole('link', { name, exact: true })).toBeFocused()
  }

  // A can, by the millilitre.
  await fields.getByLabel('Quantity').fill('330')
  await expectValues(fields, { 'Energy (kcal)': '138.6', 'Carbohydrate (g)': '34.98' })
})

// Goals and body metrics. The store starts with the sample's goals (2,000 kcal, 120 g protein,
// 220 g carbs and 65 g fat a day, and 70 kg) and its check-ins, dated back from today: a weigh-in on
// most days but not yesterday, and the tape measure 13 and 6 days ago.

/** Today on the browser's calendar, YYYY-MM-DD: the day the demo dates its sample back from. */
function browserToday(page: Page): Promise<string> {
  return page.evaluate(() => {
    const now = new Date()
    const pad = (part: number) => String(part).padStart(2, '0')
    return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`
  })
}

/** The day `days` before `date`, counted in UTC, so a clock change never skips or repeats a day. */
function daysBefore(date: string, days: number): string {
  const day = new Date(`${date}T00:00:00Z`)
  day.setUTCDate(day.getUTCDate() - days)
  return day.toISOString().slice(0, 10)
}

/** 'Wednesday, December 9, 2026': how buttons, dialogs and messages name a day. */
function longDay(date: string): string {
  return new Date(`${date}T00:00:00Z`).toLocaleDateString('en-US', {
    dateStyle: 'full',
    timeZone: 'UTC',
  })
}

/** '9 December 2026': how the date picker's calendar names a day. */
function calendarDay(date: string): string {
  return new Date(`${date}T00:00:00Z`).toLocaleDateString('en-GB', {
    dateStyle: 'long',
    timeZone: 'UTC',
  })
}

/** 'Dec 9, 2026': how lists, notes and date pickers write a day. */
function shortDay(date: string): string {
  return new Date(`${date}T00:00:00Z`).toLocaleDateString('en-US', {
    dateStyle: 'medium',
    timeZone: 'UTC',
  })
}

/**
 * A figure's values: the definitions beside the term that reads exactly `term`, in its row of a
 * description list (the value, then any note). A progress bar's definition is aria-hidden, so
 * getByRole leaves it out.
 */
function figure(page: Page, term: string): Locator {
  return page
    .getByRole('term')
    .filter({ hasText: new RegExp(`^${term}$`) })
    .locator('..')
    .getByRole('definition')
}

test('edits the daily goals on the overview, and the food diary uses them', async ({ page }) => {
  await page.goto('/overview?demo=true')
  const editGoals = page.getByRole('button', { name: 'Edit goals' })
  await expect(
    page.getByText('Daily goal: 2,000 kcal · 120 g protein · 220 g carbs · 65 g fat'),
  ).toBeVisible()

  await editGoals.click()
  const dialog = page.getByRole('dialog', { name: 'Daily goals' })
  const calories = dialog.getByLabel('Calories (kcal)', { exact: true })
  await expect(calories).toBeFocused()
  await expectValues(dialog, {
    'Calories (kcal)': '2000',
    'Protein (g)': '120',
    'Carbs (g)': '220',
    'Fat (g)': '65',
  })
  await calories.fill('2200')
  // A blank goal is no goal, never a goal of 0.
  await dialog.getByLabel('Protein (g)', { exact: true }).clear()
  await dialog.getByRole('button', { name: 'Save goals' }).click()
  await expect(dialog).toBeHidden()
  await expect(page.getByText('Daily goals saved.')).toBeVisible()
  await expect(editGoals).toBeFocused()

  await expect(page.getByText('Daily goal: 2,200 kcal · 220 g carbs · 65 g fat')).toBeVisible()
  await expect(figure(page, 'Daily goal')).toHaveText('2,200 kcal')
  const eaten = await dayKcal(page)
  await expect(figure(page, 'Remaining')).toHaveText(
    `${(2200 - eaten).toLocaleString('en-US')} kcal left`,
  )
  const macros = page.getByRole('region', { name: 'Calories & nutrition' }).getByRole('listitem')
  await expect(macros.filter({ hasText: 'Protein' })).toContainText('No target')
  await expect(macros.filter({ hasText: 'Carbs' })).toContainText('of 220 g')

  // The sidebar keeps ?demo=true, and its client-side navigation keeps the tab's store and goals.
  await page
    .getByRole('navigation', { name: 'Main' })
    .getByRole('link', { name: 'Food diary' })
    .click()
  await expect(page).toHaveURL('/meals?demo=true')
  // Energy, carbs and fat have a goal; protein has none.
  await expect(page.getByText(/ daily goal$/)).toHaveText([
    'of 2,200 kcal daily goal',
    'of 220 g daily goal',
    'of 65 g daily goal',
  ])
})

test("shows the day's weight on the overview, carried forward from the last weigh-in", async ({
  page,
}) => {
  await page.goto('/overview?demo=true')
  const today = await browserToday(page)
  // Today has a weigh-in of its own.
  await expect(figure(page, 'Weight')).toHaveText('72.4 kg')

  // Yesterday has none: it shows the one before, and says when that was.
  await page.goto(`/overview?demo=true&date=${daysBefore(today, 1)}`)
  await expect(figure(page, 'Weight')).toHaveText(
    `72.6 kg Weighed ${shortDay(daysBefore(today, 2))}`,
    { useInnerText: true },
  )

  await page.getByRole('main').getByRole('link', { name: 'Body metrics' }).click()
  await expect(page).toHaveURL('/body?demo=true')
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Body metrics')
})

test('shows the latest weight against its goal, and each measurement as last measured', async ({
  page,
}) => {
  await page.goto('/body?demo=true')
  const today = await browserToday(page)

  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Body metrics')
  await expect(page).toHaveTitle('Body metrics · NouriPilot')
  await expect(figure(page, 'Current')).toHaveText('72.4 kg')
  await expect(figure(page, 'Goal')).toHaveText(['70 kg', '2.4 kg above goal'])
  // Since the first weigh-in, with a minus sign (U+2212), not a hyphen.
  await expect(figure(page, 'Change')).toHaveText([
    '−0.8 kg',
    `since ${shortDay(daysBefore(today, 13))}`,
  ])
  await expect(page.getByRole('application', { name: 'Weight over time' })).toBeVisible()

  // Each value carries forward until a later check-in has one: height was measured only once.
  for (const [term, value, daysAgo] of [
    ['Weight', '72.4 kg', 0],
    ['Height', '168 cm', 13],
    ['Body fat', '27.1%', 6],
    ['Bust', '94 cm', 13],
    ['Waist', '81 cm', 6],
    ['Hips', '101.5 cm', 6],
  ] as const) {
    await expect(figure(page, term)).toHaveText(
      `${value} ${shortDay(daysBefore(today, daysAgo))}`,
      { useInnerText: true },
    )
  }

  // Every check-in, newest first.
  const checkIns = page.getByRole('button', { name: /^Actions for the check-in for / })
  await expect(checkIns).toHaveCount(10)
  await expect(checkIns.first()).toHaveAccessibleName(
    `Actions for the check-in for ${longDay(today)}`,
  )
  await expect(checkIns.last()).toHaveAccessibleName(
    `Actions for the check-in for ${longDay(daysBefore(today, 13))}`,
  )
})

test('logs a check-in for a day without one, and the overview weighs that day with it', async ({
  page,
}) => {
  await page.goto('/body?demo=true')
  const today = await browserToday(page)
  const yesterday = daysBefore(today, 1)
  const checkIns = page.getByRole('button', { name: /^Actions for the check-in for / })
  await expect(checkIns).toHaveCount(10)

  const logCheckIn = page.getByRole('button', { name: 'Log a check-in' })
  await logCheckIn.click()
  const dialog = page.getByRole('dialog', { name: 'Log a check-in' })
  const date = dialog.getByLabel('Date', { exact: true })
  // The form opens on today, with today's check-in filled in: saving would replace it.
  await expect(date).toBeFocused()
  await expect(date).toHaveText(shortDay(today))
  await expectValues(dialog, { 'Weight (kg)': '72.4', 'Waist (cm)': '' })

  // Yesterday has no check-in, so its fields are blank, and a blank check-in is not saved. The
  // calendar opens on today's month, so yesterday can be a month back.
  await date.click()
  if (yesterday.slice(0, 7) !== today.slice(0, 7)) {
    await page.getByRole('button', { name: 'Previous month' }).click()
  }
  await page.getByRole('button', { name: calendarDay(yesterday), exact: true }).click()
  await expect(date).toHaveText(shortDay(yesterday))
  await expectValues(dialog, { 'Weight (kg)': '', 'Waist (cm)': '' })
  await dialog.getByRole('button', { name: 'Save check-in' }).click()
  await expect(dialog.getByRole('alert')).toContainText('Enter at least one measurement')
  await expect(dialog).toBeVisible()

  await dialog.getByLabel('Weight (kg)', { exact: true }).fill('72.2')
  await dialog.getByLabel('Waist (cm)', { exact: true }).fill('80.5')
  await dialog.getByRole('button', { name: 'Save check-in' }).click()
  await expect(dialog).toBeHidden()
  await expect(page.getByText(`Check-in for ${longDay(yesterday)} saved.`)).toBeVisible()
  await expect(logCheckIn).toBeFocused()
  await expect(checkIns).toHaveCount(11)
  // Yesterday's row has its two values in their columns (weight, height, body fat, bust, waist,
  // hips), then the actions button.
  const notMeasured = '—Not measured'
  await expect(
    page
      .getByRole('row')
      .filter({ hasText: shortDay(yesterday) })
      .getByRole('cell'),
  ).toHaveText(['72.2 kg', notMeasured, notMeasured, notMeasured, '80.5 cm', notMeasured, ''])
  // The waist is now yesterday's; the weight is still today's.
  await expect(figure(page, 'Waist')).toHaveText(`80.5 cm ${shortDay(yesterday)}`, {
    useInnerText: true,
  })

  // Yesterday has a weigh-in of its own now, so the overview carries none forward to it.
  await page
    .getByRole('navigation', { name: 'Main' })
    .getByRole('link', { name: 'Overview' })
    .click()
  await page.getByRole('link', { name: 'Previous day', exact: true }).click()
  await expect(page).toHaveURL((url) => url.searchParams.get('date') === yesterday)
  await expect(figure(page, 'Weight')).toHaveText('72.2 kg')
})

test('edits a check-in in its row and sets the weight goal', async ({ page }) => {
  await page.goto('/body?demo=true')
  const today = longDay(await browserToday(page))
  const actions = page.getByRole('button', { name: `Actions for the check-in for ${today}` })

  await actions.click()
  await page.getByRole('menuitem', { name: 'Edit' }).click()
  const dialog = page.getByRole('dialog', { name: 'Edit check-in' })
  await expect(dialog).toHaveAccessibleDescription(today)
  // The day is fixed, so there is no Date field and the form opens at the first value.
  await expect(dialog.getByLabel('Date', { exact: true })).toHaveCount(0)
  const weight = dialog.getByLabel('Weight (kg)', { exact: true })
  await expect(weight).toBeFocused()
  await expect(weight).toHaveValue('72.4')
  await weight.fill('71.8')
  await dialog.getByRole('button', { name: 'Save check-in' }).click()
  await expect(dialog).toBeHidden()
  await expect(page.getByText(`Check-in for ${today} saved.`)).toBeVisible()
  await expect(actions).toBeFocused()
  await expect(figure(page, 'Current')).toHaveText('71.8 kg')
  await expect(figure(page, 'Goal')).toHaveText(['70 kg', '1.8 kg above goal'])

  const editGoal = page.getByRole('button', { name: 'Edit goal' })
  await editGoal.click()
  const goalDialog = page.getByRole('dialog', { name: 'Weight goal' })
  const goal = goalDialog.getByLabel('Goal weight (kg)', { exact: true })
  await expect(goal).toBeFocused()
  await expect(goal).toHaveValue('70')
  await goal.fill('72.5')
  await goalDialog.getByRole('button', { name: 'Save goal' }).click()
  await expect(goalDialog).toBeHidden()
  await expect(page.getByText('Weight goal saved.')).toBeVisible()
  await expect(editGoal).toBeFocused()
  await expect(figure(page, 'Goal')).toHaveText(['72.5 kg', '0.7 kg below goal'])

  // Saving replaces every goal, so the dialog sent the daily goals back unchanged.
  await page
    .getByRole('navigation', { name: 'Main' })
    .getByRole('link', { name: 'Overview' })
    .click()
  await expect(
    page.getByText('Daily goal: 2,000 kcal · 120 g protein · 220 g carbs · 65 g fat'),
  ).toBeVisible()
})

test('asks before deleting a check-in, then removes it', async ({ page }) => {
  await page.goto('/body?demo=true')
  const today = await browserToday(page)
  const actions = page.getByRole('button', {
    name: `Actions for the check-in for ${longDay(today)}`,
  })
  const deleteItem = page.getByRole('menuitem', { name: 'Delete' })

  await actions.click()
  await deleteItem.click()
  const confirm = page.getByRole('dialog', {
    name: `Delete the check-in for ${longDay(today)}?`,
  })
  await expect(confirm).toContainText('Weight 72.4 kg will be removed.')
  await confirm.getByRole('button', { name: 'Cancel' }).click()
  await expect(confirm).toBeHidden()
  // Nothing was deleted, so focus goes back to the check-in's own actions button.
  await expect(actions).toBeFocused()

  await actions.click()
  await deleteItem.click()
  await confirm.getByRole('button', { name: 'Delete', exact: true }).click()
  await expect(confirm).toBeHidden()
  await expect(page.getByText(`Deleted the check-in for ${longDay(today)}.`)).toBeVisible()
  await expect(actions).toHaveCount(0)
  // The row and its actions button are gone, so focus goes to the list's heading.
  await expect(page.getByRole('heading', { level: 2, name: 'Check-ins' })).toBeFocused()
  // The latest weigh-in is now the one from two days ago.
  await expect(figure(page, 'Current')).toHaveText('72.6 kg')
  await expect(page.getByText(`Last weighed on ${shortDay(daysBefore(today, 2))}`)).toBeVisible()
})
