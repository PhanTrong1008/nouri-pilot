import {
  Anchor,
  Combobox,
  Group,
  ScrollArea,
  Stack,
  Text,
  TextInput,
  useCombobox,
} from '@mantine/core'
import { FOOD_SEARCH_LIMITS, type FoodSearchResult, MEAL_LIMITS } from '@nouri-pilot/contracts'
import { useQuery } from '@tanstack/react-query'
import { useEffect, useState } from 'react'
import { foodImage } from '@/features/foods/food-image'
import { FoodThumbnail } from '@/features/foods/food-thumbnail'
import type { MealSource } from '@/features/meals/meal-source'
import {
  foodCount,
  foodSearchMessage,
  foodSources,
  formatAmount,
  formatQuantity,
  notBlank,
} from '@/features/meals/meal-values'

type FoodFieldProps = {
  /** The saved description when editing; undefined for a new row. */
  defaultValue: string | undefined
  /** The dialog's focus starts here: an edit opened at this food. */
  autofocus: boolean
  search: MealSource['foodSearch']
  onPick: (food: FoodSearchResult) => void
}

/** A credit's link, in a new tab so the form keeps its place. */
export function CreditLink({ href, children }: { href: string; children: string }) {
  return (
    // Underlined: its colour alone does not set it apart from the text around it.
    <Anchor href={href} target="_blank" rel="noreferrer" inherit underline="always">
      {children}
    </Anchor>
  )
}

/** The credit Open Food Facts' licences ask for: the source with a link, and each licence. */
export function OpenFoodFactsCredit() {
  return (
    <Text size="xs" c="gray.7">
      Products from <CreditLink href="https://world.openfoodfacts.org">Open Food Facts</CreditLink>{' '}
      contributors, under the{' '}
      <CreditLink href="https://opendatacommons.org/licenses/odbl/1-0/">ODbL</CreditLink>; photos
      under{' '}
      <CreditLink href="https://creativecommons.org/licenses/by-sa/3.0/">CC BY-SA 3.0</CreditLink>.
    </Text>
  )
}

/** `value` once it has stopped changing for `ms`: one search per pause in typing, not per key. */
function useDebounced<T>(value: T, ms: number): T {
  const [debounced, setDebounced] = useState(value)
  useEffect(() => {
    const timer = setTimeout(() => setDebounced(value), ms)
    return () => clearTimeout(timer)
  }, [value, ms])
  return debounced
}

/**
 * '100 g: energy 61 kcal, protein 0.2 g, carbs 14.8 g, fat 0.2 g', 'carbs unknown' for a value the
 * provider does not give. Commas, never middle dots, which some screen readers read aloud.
 */
function perBasis({ basis, nutrients }: FoodSearchResult): string {
  const { energyKcal, proteinG, carbohydrateG, fatG } = nutrients
  const line = [
    `${formatQuantity(basis.amount, basis.unit)}: energy ${formatAmount(energyKcal, 'kcal')}`,
    `protein ${formatAmount(proteinG, 'g')}`,
    `carbs ${formatAmount(carbohydrateG, 'g')}`,
    `fat ${formatAmount(fatG, 'g')}`,
  ].join(', ')
  // A no-break space keeps each value on the line of its unit in the narrow popup ('15' / 'g').
  return line.replace(/(\d) /g, '$1 ')
}

/** An option's value. A barcode and an FDC id could be the same string, so the source leads. */
const foodKey = (food: FoodSearchResult) => `${food.source} ${food.externalId ?? food.name}`

/**
 * A meal row's Food input, with suggestions from USDA FoodData Central and Open Food Facts. Typing 2
 * or more characters opens the list and searches once typing pauses; a pick (a click, or ↓ then
 * Enter) names the food here and hands it to the row through onPick. Free text is the main mode, so
 * a click never opens the list and nothing is highlighted until the user moves to an item: ignoring
 * the list leaves an ordinary text field, and Enter still submits the form. Escape closes an open
 * list and leaves the dialog open; with the list closed it reaches the dialog.
 */
export function FoodField({ defaultValue, autofocus, search, onPick }: FoodFieldProps) {
  const combobox = useCombobox({ onDropdownClose: () => combobox.resetSelectedOption() })
  const [text, setText] = useState(defaultValue ?? '')
  const open = combobox.dropdownOpened
  const query = useDebounced(text.trim(), 300)
  const settled = query === text.trim()
  const long = query.length >= FOOD_SEARCH_LIMITS.minQueryLength
  // Only while the list is open and typing has paused: a pick, Tab or the opening of an edit sends
  // nothing, and a reopen waits for the pause like any other edit, never searching the old text.
  const result = useQuery({ ...search(query), enabled: open && settled && long })
  // Nothing until the debounce settles, so the list never shows, and a pick never takes, a result
  // for older text.
  const foods = settled && long && result.data ? result.data.foods : []
  const illustrated = foods.some((food) => foodImage(food).kind === 'illustration')
  const fromOpenFoodFacts = foods.some((food) => food.source === 'open_food_facts')
  // A disabled query with no data reports isPending, so without the length check the list would
  // be aria-busy while it shows the too-short message. isPending stays: it keeps a request paused
  // offline on "Searching…" instead of "No matching foods."
  const searching =
    text.trim().length >= FOOD_SEARCH_LIMITS.minQueryLength &&
    (!settled || result.isPending || result.isFetching)

  return (
    <Combobox
      store={combobox}
      position="bottom-start"
      onOptionSubmit={(key) => {
        const food = foods.find((candidate) => foodKey(candidate) === key)
        if (!food) return
        setText(food.name.slice(0, MEAL_LIMITS.descriptionLength))
        onPick(food)
        combobox.closeDropdown()
      }}
    >
      <Combobox.Target withExpandedAttribute>
        <TextInput
          data-autofocus={autofocus || undefined}
          label="Food"
          name="description"
          required
          {...notBlank}
          maxLength={MEAL_LIMITS.descriptionLength}
          placeholder="Search or type a food"
          value={text}
          onChange={(event) => {
            setText(event.currentTarget.value)
            combobox.openDropdown()
            // A highlight belongs to the list it was made in, never to the next search's.
            combobox.resetSelectedOption()
          }}
          onBlur={() => combobox.closeDropdown()}
        />
      </Combobox.Target>
      <Combobox.Dropdown miw={288} aria-busy={searching || undefined}>
        {/* One live region, mounted with the list (Mantine keeps a closed list in the page): the
            count while foods are listed, else why none are. */}
        <Combobox.Header role="status" c="gray.7">
          {foods.length > 0
            ? `${foodCount(foods.length)}. ${foodSources(foods)}`
            : foodSearchMessage({
                text,
                searching,
                failed: result.isError,
                configured: result.data?.configured,
                count: foods.length,
              })}
        </Combobox.Header>
        <Combobox.Options>
          <ScrollArea.Autosize mah={288} type="scroll">
            {foods.map((food) => (
              <Combobox.Option key={foodKey(food)} value={foodKey(food)}>
                <Group gap="sm" wrap="nowrap">
                  <FoodThumbnail image={foodImage(food)} />
                  {/* Text, never HTML: names come from the provider. The name wraps rather than
                      truncates: the preparation ("raw", "grilled") is often its last word. The
                      lines keep the option's colour, which turns white when it is highlighted. */}
                  <Stack gap={2} miw={0}>
                    <Text size="sm" fw={500}>
                      {food.name}
                    </Text>
                    {food.brand && <Text size="xs">{food.brand}</Text>}
                    <Text size="xs">{perBasis(food)}</Text>
                  </Stack>
                </Group>
              </Combobox.Option>
            ))}
          </ScrollArea.Autosize>
        </Combobox.Options>
        {/* Visible, not a tooltip, so touch and keyboard users get them too. Screen readers skip
            the photos (they have no alt text), so the illustrative note needs no announcement,
            and the status line already names each source. Both follow the foods listed, not
            which photos have loaded. */}
        {(illustrated || fromOpenFoodFacts) && (
          <Combobox.Footer>
            <Stack gap={4}>
              {illustrated && (
                <Text size="xs" c="gray.7">
                  Photos are illustrative. Your portion, ingredients and preparation may differ.
                </Text>
              )}
              {/* The list closes when focus leaves the input, so these links are pointer-only
                  here; a row a product fills repeats them for keyboard users. */}
              {fromOpenFoodFacts && <OpenFoodFactsCredit />}
            </Stack>
          </Combobox.Footer>
        )}
      </Combobox.Dropdown>
    </Combobox>
  )
}
