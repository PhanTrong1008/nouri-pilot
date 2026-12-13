import type { Meal, MealInput, MealType } from '@nouri-pilot/contracts'
import { ModalDialog } from '@/components/modal-dialog'
import { MealForm } from '@/features/meals/meal-form'
import type { MealSource } from '@/features/meals/meal-source'
import { browserTimeZone, formatDay } from '@/features/meals/meal-values'

type MealDialogProps = {
  open: boolean
  /** Escape, the close button or Cancel asked to close. */
  onClose: () => void
  /** Where focus lands on every close path. */
  finalFocus: () => HTMLElement
  /** Changes on every opening, so each one starts a fresh form. */
  formKey: number
  /** The meal being edited; undefined for a new meal. */
  meal: Meal | undefined
  /** The day the dialog was opened on: a new meal's localDate. */
  date: string
  defaultMealType: MealType | undefined
  focusItemId: string | undefined
  pending: boolean
  error: string | undefined
  /** Food suggestions from the store the dialog was opened on, the one its save goes to. */
  foodSearch: MealSource['foodSearch']
  onSubmit: (input: MealInput) => void
}

/** Log meal, a category's Add food and a food's Edit all open this dialog. */
export function MealDialog({ open, onClose, finalFocus, formKey, ...form }: MealDialogProps) {
  const { meal, date } = form
  // The zone is named only when it is not this browser's, for a meal logged while travelling.
  const zone = meal && meal.timezone !== browserTimeZone() ? ` (${meal.timezone})` : ''

  return (
    <ModalDialog
      opened={open}
      onClose={onClose}
      finalFocus={finalFocus}
      size="xl"
      title={meal ? `Edit ${meal.mealType}` : 'Log a meal'}
      description={`${formatDay(meal?.localDate ?? date)}${zone}`}
    >
      <MealForm key={formKey} {...form} onCancel={onClose} />
    </ModalDialog>
  )
}
