import { Button, Group, Stack } from '@mantine/core'
import type { Meal, MealItem } from '@nouri-pilot/contracts'
import { FormError } from '@/components/form-error'
import { ModalDialog } from '@/components/modal-dialog'

type DeleteFoodDialogProps = {
  open: boolean
  meal: Meal
  item: MealItem
  pending: boolean
  /** The last failure, as the API worded it; the dialog stays open to show it. */
  error: string | undefined
  onConfirm: () => void
  /** Escape, the close button or Cancel asked to close. */
  onClose: () => void
  /** Where focus lands on every close path. */
  finalFocus: () => HTMLElement
}

/** Confirms removing one food. It says when the food is the meal's last, so the meal goes too. */
export function DeleteFoodDialog({
  open,
  meal,
  item,
  pending,
  error,
  onConfirm,
  onClose,
  finalFocus,
}: DeleteFoodDialogProps) {
  return (
    <ModalDialog
      opened={open}
      onClose={onClose}
      finalFocus={finalFocus}
      title={`Delete ${item.description}?`}
      description={
        meal.items.length === 1
          ? `It is the only food in this ${meal.mealType} (${meal.localTime}), so the whole meal is deleted.`
          : `It is removed from your ${meal.mealType} at ${meal.localTime}; the meal's other foods stay.`
      }
    >
      <Stack gap="md">
        {error && <FormError message={error} />}
        <Group justify="flex-end" gap="xs">
          {/* Focus starts on the choice that keeps the food. */}
          <Button data-autofocus variant="default" disabled={pending} onClick={onClose}>
            Cancel
          </Button>
          {/* data-disabled, not disabled, keeps keyboard focus on the button while the delete runs. */}
          <Button
            color="red"
            data-disabled={pending || undefined}
            aria-disabled={pending || undefined}
            onClick={() => {
              if (!pending) onConfirm()
            }}
          >
            {pending ? 'Deleting…' : 'Delete'}
          </Button>
        </Group>
      </Stack>
    </ModalDialog>
  )
}
