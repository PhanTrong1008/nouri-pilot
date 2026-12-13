import {
  Button,
  Fieldset,
  Grid,
  Group,
  NativeSelect,
  SimpleGrid,
  Stack,
  Text,
  TextInput,
} from '@mantine/core'
import { TimeInput } from '@mantine/dates'
import {
  type FoodSearchResult,
  MEAL_LIMITS,
  type Meal,
  type MealInput,
  type MealItem,
  type MealType,
  MealTypeSchema,
} from '@nouri-pilot/contracts'
import { Plus, Trash2 } from 'lucide-react'
import { type SubmitEvent, useRef, useState } from 'react'
import { flushSync } from 'react-dom'
import { z } from 'zod'
import { FormError } from '@/components/form-error'
import { CreditLink, FoodField, OpenFoodFactsCredit } from '@/features/meals/food-field'
import type { MealSource } from '@/features/meals/meal-source'
import {
  browserTimeZone,
  currentTimeOf,
  FOOD_SOURCE_NAMES,
  mealTypeLabel,
  notBlank,
  numberOrNull,
  nutrientsFor,
  openFoodFactsPage,
  quantityFor,
  readMealForm,
} from '@/features/meals/meal-values'

type MealFormProps = {
  /** The meal being edited, as last read (its version included); undefined for a new meal. */
  meal?: Meal | undefined
  /** The viewed day: a new meal's localDate. */
  date: string
  /** A new meal's preselected type: a category's Add food. */
  defaultMealType?: MealType | undefined
  /** The food chosen in the diary: its Food field takes focus instead of the Meal select. */
  focusItemId?: string | undefined
  pending: boolean
  /** The last save failure, as the API worded it (ApiRequestError.message). */
  error?: string | undefined
  /** Suggestions for each row's Food field, from the store the dialog was opened on. */
  foodSearch: MealSource['foodSearch']
  onSubmit: (input: MealInput) => void
  onCancel: () => void
}

type Row = { key: number; item?: MealItem | undefined }

// Keys only need to be unique within the page; a row keeps its key when other rows are removed.
let nextRowKey = 0
const newRow = (item?: MealItem): Row => ({ key: nextRowKey++, item })

const nutrientFields = [
  { name: 'energyKcal', label: 'Energy (kcal)', max: MEAL_LIMITS.maxEnergyKcal },
  { name: 'proteinG', label: 'Protein (g)', max: MEAL_LIMITS.maxGrams },
  { name: 'carbohydrateG', label: 'Carbohydrate (g)', max: MEAL_LIMITS.maxGrams },
  { name: 'fatG', label: 'Fat (g)', max: MEAL_LIMITS.maxGrams },
] as const

const mealTypes = [
  { value: '', label: 'Choose…' },
  ...MealTypeSchema.options.map((mealType) => ({
    value: mealType,
    label: mealTypeLabel(mealType),
  })),
]

/**
 * Adds or edits a meal with all its foods: a native form with uncontrolled fields. The
 * browser's constraint check runs first, because a half-typed number such as `1e` reads as blank in
 * FormData and would otherwise be saved as unknown. The contract schema then checks what
 * readMealForm reads, and nothing is sent unless it passes.
 *
 * The dialog's focus trap starts at the field marked data-autofocus: the chosen food's Food field
 * when an edit came from its row, else the Meal select.
 */
export function MealForm({
  meal,
  date,
  defaultMealType,
  focusItemId,
  pending,
  error,
  foodSearch,
  onSubmit,
  onCancel,
}: MealFormProps) {
  const [rows, setRows] = useState(() =>
    meal ? meal.items.map((item) => newRow(item)) : [newRow()],
  )
  // Read once: a defaultValue that changed on a later render would move an untouched time field.
  const [now] = useState(() => currentTimeOf(new Date()))
  const [problem, setProblem] = useState<string>()
  const addFood = useRef<HTMLButtonElement>(null)

  function submit(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault()
    // A new meal takes the viewed day and this browser's zone; an edit keeps the meal's own.
    const result = readMealForm(new FormData(event.currentTarget), {
      localDate: meal?.localDate ?? date,
      timezone: meal?.timezone ?? browserTimeZone(),
    })
    if (!result.success) return setProblem(z.prettifyError(result.error))
    setProblem(undefined)
    onSubmit(result.data)
  }

  const message = problem ?? error

  return (
    <form onSubmit={submit}>
      <Stack gap="md">
        <SimpleGrid cols={2} maw={448}>
          <NativeSelect
            data-autofocus={focusItemId === undefined || undefined}
            label="Meal"
            name="mealType"
            required
            defaultValue={meal?.mealType ?? defaultMealType ?? ''}
            data={mealTypes}
          />
          <TimeInput label="Time" name="localTime" required defaultValue={meal?.localTime ?? now} />
        </SimpleGrid>
        <Text size="sm" c="gray.7">
          Leave a value blank when you don't know it: blank is saved as unknown, not as 0.
        </Text>
        {rows.map((row, index) => (
          <MealItemFields
            key={row.key}
            item={row.item}
            position={index + 1}
            autofocus={focusItemId !== undefined && row.item?.id === focusItemId}
            foodSearch={foodSearch}
            canRemove={rows.length > 1}
            onRemove={() => {
              // The focused Remove button leaves with its row. flushSync renders the list first,
              // which re-enables Add another food when the meal was at the food limit.
              flushSync(() => setRows((current) => current.filter(({ key }) => key !== row.key)))
              addFood.current?.focus()
            }}
          />
        ))}
        <Group>
          <Button
            ref={addFood}
            variant="default"
            leftSection={<Plus size={16} />}
            disabled={rows.length >= MEAL_LIMITS.itemsPerMeal}
            onClick={() => setRows((current) => [...current, newRow()])}
          >
            Add another food
          </Button>
        </Group>
        {message && <FormError message={message} />}
        <Group justify="flex-end" gap="xs">
          <Button variant="default" disabled={pending} onClick={onCancel}>
            Cancel
          </Button>
          {/* data-disabled, not disabled, keeps keyboard focus on the button while the save runs. */}
          <Button
            type="submit"
            data-disabled={pending || undefined}
            aria-disabled={pending || undefined}
            onClick={(event) => {
              if (pending) event.preventDefault()
            }}
          >
            {pending ? 'Saving…' : 'Save meal'}
          </Button>
        </Group>
      </Stack>
    </form>
  )
}

type MealItemFieldsProps = {
  item: MealItem | undefined
  position: number
  /** The row of the food that takes focus when the form opens. */
  autofocus: boolean
  foodSearch: MealSource['foodSearch']
  canRemove: boolean
  onRemove: () => void
}

/**
 * The picked food's name, linked to its page where the source's licence asks for a link back to
 * the product (Open Food Facts).
 */
function FoodName({ food }: { food: FoodSearchResult }) {
  const page = openFoodFactsPage(food)
  return page === null ? food.name : <CreditLink href={page}>{food.name}</CreditLink>
}

/**
 * One food's fields, a MealItem in the contract. The UI says food everywhere, so the group is
 * Food N. Every row uses the same field names; readMealForm reads them in row order.
 *
 * A food picked in the Food field fills the row, and the row follows it until the user takes it
 * over: a Quantity edit rescales the nutrients from the food's per-100 g (or ml) values, and an
 * edit to the unit or a nutrient stops the following. The inputs stay uncontrolled; the fill
 * assigns their values directly. The following lives only in this open form: a saved item reopens
 * as numbers.
 */
function MealItemFields({
  item,
  position,
  autofocus,
  foodSearch,
  canRemove,
  onRemove,
}: MealItemFieldsProps) {
  const fieldset = useRef<HTMLFieldSetElement>(null)
  // The picked food, while its per-100 g (or ml) values drive the row.
  const [food, setFood] = useState<FoodSearchResult>()

  /** One of this row's own inputs, by field name. */
  function field(name: string): HTMLInputElement | undefined {
    const element = fieldset.current?.elements.namedItem(name)
    return element instanceof HTMLInputElement ? element : undefined
  }

  const read = (name: string) => field(name)?.value ?? ''

  /** Assigning .value fires no change event, so a fill never stops the following. null is blank. */
  function write(values: Record<string, string | number | null>) {
    for (const [name, value] of Object.entries(values)) {
      const input = field(name)
      if (input) input.value = value === null ? '' : String(value)
    }
  }

  function pick(picked: FoodSearchResult) {
    const quantity = quantityFor(picked, {
      quantity: numberOrNull(read('quantity')),
      unit: read('unit'),
    })
    // Every nutrient is replaced, a blank (unknown) one included: the pick is explicit, and keeping
    // a typed value would mix two records in one food.
    write({ quantity, unit: picked.basis.unit, ...nutrientsFor(picked, quantity) })
    setFood(picked)
  }

  // From here the row is the user's own: every value stays as it is.
  const release = () => setFood(undefined)

  return (
    <Fieldset ref={fieldset} legend={`Food ${position}`}>
      <Stack gap="sm">
        <Grid gap="sm">
          <Grid.Col span={{ base: 12, sm: 6 }}>
            <FoodField
              defaultValue={item?.description}
              autofocus={autofocus}
              search={foodSearch}
              onPick={pick}
            />
          </Grid.Col>
          <Grid.Col span={{ base: 6, sm: 3 }}>
            <TextInput
              label="Quantity"
              name="quantity"
              type="number"
              inputMode="decimal"
              step="any"
              required
              min={MEAL_LIMITS.minQuantity}
              max={MEAL_LIMITS.maxQuantity}
              defaultValue={item?.quantity}
              onChange={(event) => {
                // A blank or half-typed number keeps the values; the browser's constraint check
                // blocks the save, as it does for any row.
                const amount = numberOrNull(event.currentTarget.value)
                if (food && amount !== null && Number.isFinite(amount) && amount > 0) {
                  write(nutrientsFor(food, amount))
                }
              }}
            />
          </Grid.Col>
          <Grid.Col span={{ base: 6, sm: 3 }}>
            <TextInput
              label="Unit"
              name="unit"
              required
              {...notBlank}
              maxLength={MEAL_LIMITS.unitLength}
              defaultValue={item?.unit ?? 'g'}
              onChange={release}
            />
          </Grid.Col>
        </Grid>
        <SimpleGrid cols={{ base: 2, sm: 4 }} spacing="sm">
          {nutrientFields.map(({ name, label, max }) => (
            // An unknown value stays blank, so saving the edit keeps it unknown.
            <TextInput
              key={name}
              label={label}
              name={name}
              type="number"
              inputMode="decimal"
              step="any"
              min={0}
              max={max}
              placeholder="unknown"
              defaultValue={item?.[name] ?? ''}
              onChange={release}
            />
          ))}
        </SimpleGrid>
        <Group>
          <Button
            variant="subtle"
            color="gray"
            size="xs"
            leftSection={<Trash2 size={14} />}
            disabled={!canRemove}
            onClick={onRemove}
          >
            Remove food {position}
          </Button>
        </Group>
        {food && (
          <Text size="xs" c="gray.7">
            Filled from {FOOD_SOURCE_NAMES[food.source]}: <FoodName food={food} />. The nutrients
            scale with the quantity until you edit a nutrient or the unit.
          </Text>
        )}
        {food?.source === 'open_food_facts' && <OpenFoodFactsCredit />}
      </Stack>
    </Fieldset>
  )
}
