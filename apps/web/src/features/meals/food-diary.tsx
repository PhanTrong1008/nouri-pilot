import {
  ActionIcon,
  Button,
  Card,
  Divider,
  Group,
  Menu,
  Stack,
  Table,
  Text,
  ThemeIcon,
  Title,
  VisuallyHidden,
} from '@mantine/core'
import {
  type Meal,
  type MealItem,
  type MealListResponse,
  type MealType,
  MealTypeSchema,
} from '@nouri-pilot/contracts'
import {
  Apple,
  Coffee,
  EllipsisVertical,
  type LucideIcon,
  NotebookPen,
  Pencil,
  Plus,
  Salad,
  Trash2,
  UtensilsCrossed,
} from 'lucide-react'
import { Fragment, useRef } from 'react'
import classes from '@/features/meals/food-diary.module.css'
import {
  browserTimeZone,
  foodCount,
  formatAmount,
  formatQuantity,
  formatWeekday,
  mealTypeLabel,
  totalLabel,
  totalNutrition,
} from '@/features/meals/meal-values'

export type FoodDiaryProps = {
  day: MealListResponse
  /** A write is running: add buttons and row actions are disabled. */
  disabled: boolean
  onAdd: (mealType: MealType, trigger: HTMLElement) => void
  onEdit: (meal: Meal, itemId: string, trigger: HTMLElement) => void
  onDelete: (meal: Meal, item: MealItem, trigger: HTMLElement) => void
}

/** The diary's sections, in MealTypeSchema order. Snacks are listed under a plural heading. */
const categories: Record<MealType, { heading: string; icon: LucideIcon }> = {
  breakfast: { heading: 'Breakfast', icon: Coffee },
  lunch: { heading: 'Lunch', icon: Salad },
  dinner: { heading: 'Dinner', icon: UtensilsCrossed },
  snack: { heading: 'Snacks', icon: Apple },
}

/** The macro columns. Below 36rem of card width they fold into one line under the name. */
const macros = [
  { key: 'proteinG', label: 'Protein', short: 'P' },
  { key: 'carbohydrateG', label: 'Carbs', short: 'C' },
  { key: 'fatG', label: 'Fat', short: 'F' },
] as const

/** The selected day's meals by category, then by meal, with one row per food. */
export function FoodDiary({ day, disabled, onAdd, onEdit, onDelete }: FoodDiaryProps) {
  const count = day.meals.length

  return (
    <Card withBorder padding="lg">
      <Stack gap="md">
        <Stack gap={4}>
          <Title order={2} size="h4">
            Food diary
          </Title>
          {/* An empty day has no summary line: EmptyDay below already says so. */}
          {count > 0 && (
            <Text size="sm" c="gray.7">
              {`${count} ${count === 1 ? 'meal' : 'meals'} · ${totalLabel(day.totals.energyKcal, 'kcal')}`}
            </Text>
          )}
        </Stack>
        <Stack gap="md" className={classes.diary}>
          {count === 0 && <EmptyDay date={day.date} />}
          {MealTypeSchema.options.map((mealType, index) => (
            <Fragment key={mealType}>
              {(index > 0 || count === 0) && <Divider />}
              <Category
                mealType={mealType}
                meals={day.meals.filter((meal) => meal.mealType === mealType)}
                disabled={disabled}
                onAdd={onAdd}
                onEdit={onEdit}
                onDelete={onDelete}
              />
            </Fragment>
          ))}
        </Stack>
      </Stack>
    </Card>
  )
}

function EmptyDay({ date }: { date: string }) {
  return (
    <Group gap="sm" wrap="nowrap">
      <ThemeIcon variant="light" size={40} radius="md">
        <NotebookPen size={20} />
      </ThemeIcon>
      <Stack gap={2}>
        <Text fw={500}>Nothing logged for {formatWeekday(date)}</Text>
        <Text c="gray.7">Use Log meal, or add food to a meal below.</Text>
      </Stack>
    </Group>
  )
}

type CategoryProps = Omit<FoodDiaryProps, 'day'> & { mealType: MealType; meals: readonly Meal[] }

function Category({ mealType, meals, disabled, onAdd, onEdit, onDelete }: CategoryProps) {
  const { heading, icon: Icon } = categories[mealType]
  const name = heading.toLowerCase()

  return (
    <Stack gap="sm">
      <Group gap="sm" wrap="nowrap">
        <ThemeIcon variant="light" size={32} radius="md">
          <Icon size={16} />
        </ThemeIcon>
        <Group gap="xs" align="baseline" flex={1} miw={0}>
          {/* Focusable from script only: a dialog returns focus here when its trigger is gone. */}
          <Title order={3} size="h5" id={`food-diary-${mealType}`} tabIndex={-1}>
            {heading}
          </Title>
          {meals.length > 0 && (
            <Text size="sm" c="gray.7">
              {totalLabel(totalNutrition(meals.flatMap((meal) => meal.items)).energyKcal, 'kcal')}
            </Text>
          )}
        </Group>
        <Button
          variant="default"
          size="xs"
          leftSection={<Plus size={14} />}
          disabled={disabled}
          onClick={(event) => onAdd(mealType, event.currentTarget)}
        >
          Add food<VisuallyHidden component="span"> to {name}</VisuallyHidden>
        </Button>
      </Group>
      {meals.length === 0 ? (
        <Text size="sm" c="gray.7">
          No {name} logged yet.
        </Text>
      ) : (
        <FoodTable
          mealType={mealType}
          meals={meals}
          disabled={disabled}
          onEdit={onEdit}
          onDelete={onDelete}
        />
      )}
    </Stack>
  )
}

const hasUnknown = (item: MealItem) =>
  [item.energyKcal, item.proteinG, item.carbohydrateG, item.fatG].includes(null)

function FoodTable({ mealType, meals, disabled, onEdit, onDelete }: Omit<CategoryProps, 'onAdd'>) {
  return (
    <Stack gap="xs">
      {/* Scrolls sideways if an unusually long amount cannot fit, instead of widening the page. */}
      <Table.ScrollContainer minWidth={0} type="native">
        <Table tabularNums horizontalSpacing="xs" aria-label={`${mealTypeLabel(mealType)} foods`}>
          <Table.Thead>
            {/* Every column but the name has a set width, so the name takes the room they leave
                and the four categories' tables line up. A longer value widens its column. */}
            <Table.Tr>
              <Table.Th>Food</Table.Th>
              <Table.Th w={80}>Amount</Table.Th>
              <Table.Th w={88} ta="right">
                Energy
              </Table.Th>
              {macros.map(({ key, label }) => (
                <Table.Th key={key} w={72} ta="right" className={classes.macro}>
                  {label}
                </Table.Th>
              ))}
              <Table.Th w={48}>
                <VisuallyHidden component="span">Actions</VisuallyHidden>
              </Table.Th>
            </Table.Tr>
          </Table.Thead>
          {meals.map((meal) => (
            <Table.Tbody key={meal.id}>
              <Table.Tr>
                <Table.Th scope="rowgroup" colSpan={7} fz="xs" fw={400} c="gray.7">
                  <Text span inherit fw={600} c="bright">
                    {meal.localTime}
                  </Text>
                  {/* The zone is named only when it is not this browser's. */}
                  {meal.timezone !== browserTimeZone() && ` (${meal.timezone})`} ·{' '}
                  {foodCount(meal.items.length)} ·{' '}
                  {totalLabel(totalNutrition(meal.items).energyKcal, 'kcal')}
                </Table.Th>
              </Table.Tr>
              {meal.items.map((item) => (
                <Table.Tr key={item.id}>
                  <Table.Th scope="row" fw={500}>
                    {item.description}
                    <Text component="div" size="xs" fw={400} c="gray.7" className={classes.folded}>
                      {macros.map(({ key, label, short }, index) => (
                        <Fragment key={key}>
                          {index > 0 && ' · '}
                          {/* Lines break between macros, never inside one. */}
                          <span className={classes.nowrap}>
                            <span aria-hidden="true">{short}</span>
                            <VisuallyHidden component="span">{label}</VisuallyHidden>{' '}
                            <Value value={item[key]} unit="g" />
                          </span>
                        </Fragment>
                      ))}
                    </Text>
                  </Table.Th>
                  <Table.Td className={classes.nowrap}>
                    {formatQuantity(item.quantity, item.unit)}
                  </Table.Td>
                  <Table.Td ta="right" className={classes.nowrap}>
                    <Value value={item.energyKcal} unit="kcal" />
                  </Table.Td>
                  {macros.map(({ key }) => (
                    <Table.Td key={key} ta="right" className={`${classes.nowrap} ${classes.macro}`}>
                      <Value value={item[key]} unit="g" />
                    </Table.Td>
                  ))}
                  <Table.Td>
                    <FoodActions
                      meal={meal}
                      item={item}
                      disabled={disabled}
                      onEdit={onEdit}
                      onDelete={onDelete}
                    />
                  </Table.Td>
                </Table.Tr>
              ))}
            </Table.Tbody>
          ))}
        </Table>
      </Table.ScrollContainer>
      {meals.some((meal) => meal.items.some(hasUnknown)) && (
        <Text size="xs" c="gray.7">
          — unknown value, not counted as 0
        </Text>
      )}
    </Stack>
  )
}

type FoodActionsProps = Pick<FoodDiaryProps, 'disabled' | 'onEdit' | 'onDelete'> & {
  meal: Meal
  item: MealItem
}

/**
 * A food's Edit and Delete, in a menu. Its items close with it, so the dialogs they open take the
 * menu's button as their trigger, and focus comes back to it.
 */
function FoodActions({ meal, item, disabled, onEdit, onDelete }: FoodActionsProps) {
  const button = useRef<HTMLButtonElement>(null)

  return (
    <Menu position="bottom-end">
      <Menu.Target>
        <ActionIcon
          ref={button}
          variant="subtle"
          color="gray"
          aria-label={`Actions for ${item.description}`}
          disabled={disabled}
        >
          <EllipsisVertical size={16} />
        </ActionIcon>
      </Menu.Target>
      <Menu.Dropdown>
        <Menu.Item
          leftSection={<Pencil size={14} />}
          onClick={() => {
            if (button.current) onEdit(meal, item.id, button.current)
          }}
        >
          Edit
        </Menu.Item>
        <Menu.Item
          color="red.9"
          leftSection={<Trash2 size={14} />}
          onClick={() => {
            if (button.current) onDelete(meal, item, button.current)
          }}
        >
          Delete
        </Menu.Item>
      </Menu.Dropdown>
    </Menu>
  )
}

/** A value, or an em dash read out as "unknown": a value nobody entered is never shown as 0. */
function Value({ value, unit }: { value: number | null; unit: string }) {
  if (value !== null) return formatAmount(value, unit)
  return (
    <>
      <span aria-hidden="true">—</span>
      <VisuallyHidden component="span">unknown</VisuallyHidden>
    </>
  )
}
