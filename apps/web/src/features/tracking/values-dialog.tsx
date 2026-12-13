import { Button, Group, SimpleGrid, Stack, Text, TextInput } from '@mantine/core'
import { type ReactNode, type SubmitEvent, useState } from 'react'
import { DayPickerInput } from '@/components/day-picker-input'
import { FormError } from '@/components/form-error'
import { ModalDialog } from '@/components/modal-dialog'
import { numberOrNull } from '@/features/meals/meal-values'

/** One number a values dialog asks for. Blank reads as null (not set), never 0. */
export type NumberField = {
  name: string
  label: string
  unit: string
  min: number
  max: number
  /** 1 for whole numbers. */
  step: 1 | 'any'
}

/** Values by field name; other keys, such as a check-in's date, are ignored. */
type Values = Partial<Record<string, number | string | null>>

/** The fields' values by name, null for a blank one. The contract schema checks them next. */
export function readNumbers(form: FormData, fields: readonly NumberField[]) {
  return Object.fromEntries(
    fields.map(({ name }) => [name, numberOrNull(form.get(name) ?? undefined)]),
  )
}

/** A day picked before the values, such as a check-in's. Picking another day refills the values. */
export type DateChoice = {
  initial: string
  min: string
  max: string
  /** The values already saved on `date`, which the fields then show. */
  valuesOn: (date: string) => Values
}

type ValuesDialogProps = {
  open: boolean
  /** Escape, the close button or Cancel asked to close. */
  onClose: () => void
  /** Where focus lands on every close path. */
  finalFocus: () => HTMLElement
  /** Changes on every opening, so each one starts a fresh form. */
  formKey: number
  title: string
  description: ReactNode
} & ValuesFormProps

/** Goals and body check-ins: a few optional numbers, saved together. */
export function ValuesDialog({
  open,
  onClose,
  finalFocus,
  formKey,
  title,
  description,
  ...form
}: ValuesDialogProps) {
  return (
    <ModalDialog
      opened={open}
      onClose={onClose}
      finalFocus={finalFocus}
      title={title}
      description={description}
    >
      <ValuesForm key={formKey} {...form} onCancel={onClose} />
    </ModalDialog>
  )
}

type ValuesFormProps = {
  fields: readonly NumberField[]
  /** The fields' starting values; with `date`, the values saved on the picked day instead. */
  values?: Values
  date?: DateChoice
  /** What a blank field means, as its placeholder. */
  blank: string
  /** A sentence above the fields. */
  hint: ReactNode
  submitLabel: string
  pending: boolean
  /** The last failed write, as the API worded it. */
  error: string | undefined
  /** Reads and checks the form; a returned problem is shown instead of saving. */
  onSubmit: (form: FormData) => string | undefined
}

/**
 * A native form with uncontrolled number fields, like the meal form: the browser's constraint check
 * (min, max, step) runs first, then onSubmit checks what was read with the contract schema. The
 * modal focuses the field marked data-autofocus when it opens: the date, else the first number.
 */
function ValuesForm({
  fields,
  values,
  date,
  blank,
  hint,
  submitLabel,
  pending,
  error,
  onSubmit,
  onCancel,
}: ValuesFormProps & { onCancel: () => void }) {
  const [day, setDay] = useState(date?.initial)
  const [problem, setProblem] = useState<string>()

  const shown = date ? date.valuesOn(day ?? '') : (values ?? {})

  function submit(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault()
    setProblem(onSubmit(new FormData(event.currentTarget)))
  }

  const message = problem ?? error

  return (
    <form onSubmit={submit}>
      <Stack gap="md">
        {date && (
          // The picked day goes into the form as a hidden `date` field. It is never blank (a picked
          // day cannot be cleared) and min and max bound the days it offers.
          <DayPickerInput
            data-autofocus
            label="Date"
            name="date"
            minDate={date.min}
            maxDate={date.max}
            value={day}
            onChange={(next) => {
              if (next) setDay(next)
            }}
            maw={192}
          />
        )}
        <Text size="sm" c="gray.7">
          {hint}
        </Text>
        {/* A new day remounts the fields with that day's values; the date field keeps focus. */}
        <SimpleGrid key={day} cols={2}>
          {fields.map((field, index) => (
            <TextInput
              key={field.name}
              data-autofocus={!date && index === 0 ? true : undefined}
              label={`${field.label} (${field.unit})`}
              name={field.name}
              type="number"
              inputMode={field.step === 1 ? 'numeric' : 'decimal'}
              step={field.step}
              min={field.min}
              max={field.max}
              placeholder={blank}
              defaultValue={shown[field.name] ?? ''}
            />
          ))}
        </SimpleGrid>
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
            {pending ? 'Saving…' : submitLabel}
          </Button>
        </Group>
      </Stack>
    </form>
  )
}
