import { Button, Group, Stack } from '@mantine/core'
import {
  type BodyMeasurement,
  type BodyMeasurementInput,
  BodyMeasurementInputSchema,
  MEAL_LIMITS,
} from '@nouri-pilot/contracts'
import { useQueryClient } from '@tanstack/react-query'
import type { ReactNode } from 'react'
import { z } from 'zod'
import { FormError } from '@/components/form-error'
import { ModalDialog } from '@/components/modal-dialog'
import { BODY_METRICS, formatMeasure } from '@/features/body/body-values'
import { formatDay } from '@/features/meals/meal-values'
import type { Announce } from '@/features/shell/status-message'
import type { TrackingSource } from '@/features/tracking/tracking-source'
import { focusTarget, useDialogWrite } from '@/features/tracking/use-dialog-write'
import { readNumbers, ValuesDialog } from '@/features/tracking/values-dialog'

/** The check-ins list's heading: focus lands there when a deleted check-in's row is gone. */
export const CHECK_INS_HEADING_ID = 'body-check-ins'

export type BodyEditor = {
  /** A new check-in, for today unless another day is picked; that day's values are filled in. */
  openLog: (trigger: HTMLElement | null) => void
  /** One day's check-in. Its day is fixed: saving it for another day would copy it. */
  openEdit: (entry: BodyMeasurement, trigger: HTMLElement | null) => void
  askDelete: (entry: BodyMeasurement, trigger: HTMLElement | null) => void
  /** A write is running. */
  pending: boolean
  /** The dialogs. Render once per page. */
  dialogs: ReactNode
}

type Write = { source: TrackingSource; entry: BodyMeasurement | undefined }

/** Logging, editing and deleting body check-ins, with the dialogs that do it. */
export function useBodyEditor({
  source,
  measurements,
  today,
  announce,
}: {
  source: TrackingSource
  /** Newest first: the page's list, whose values a picked day fills in. */
  measurements: readonly BodyMeasurement[]
  today: string
  /** The page's status message, which confirms each save and delete. */
  announce: Announce
}): BodyEditor {
  const queryClient = useQueryClient()
  const settle = ({ source }: Write) =>
    queryClient.invalidateQueries({ queryKey: source.measurements.queryKey })
  const save = useDialogWrite<Write, { date: string; input: BodyMeasurementInput }>({
    scope: source,
    write: ({ source }, { date, input }) => source.saveMeasurement(date, input),
    settle,
  })
  const remove = useDialogWrite<Write & { entry: BodyMeasurement }, undefined>({
    scope: source,
    write: ({ source, entry }) => source.removeMeasurement(entry.date),
    settle,
  })

  const saving = save.dialog
  const deleting = remove.dialog
  const entry = saving?.payload.entry

  return {
    openLog: (trigger) => save.open({ source, entry: undefined }, trigger),
    openEdit: (entry, trigger) => save.open({ source, entry }, trigger),
    askDelete: (entry, trigger) => remove.open({ source, entry }, trigger),
    pending: save.pending || remove.pending,
    dialogs: (
      <>
        {saving && (
          <ValuesDialog
            open={saving.open}
            onClose={save.close}
            finalFocus={() => focusTarget(saving.trigger)}
            formKey={saving.key}
            title={entry ? 'Edit check-in' : 'Log a check-in'}
            description={entry ? formatDay(entry.date) : 'What you measured on one day.'}
            hint={
              entry
                ? 'Leave blank what you did not measure that day.'
                : 'Leave blank what you did not measure. A day that already has a check-in shows its values, and saving replaces them.'
            }
            fields={BODY_METRICS}
            values={entry}
            date={
              entry
                ? undefined
                : {
                    initial: today,
                    // The API takes the same days as for meals; a check-in is never in the future.
                    min: MEAL_LIMITS.firstDate,
                    max: today,
                    valuesOn: (date) => measurements.find((saved) => saved.date === date) ?? {},
                  }
            }
            blank="Not measured"
            submitLabel="Save check-in"
            pending={save.pending}
            error={save.error}
            onSubmit={(form) => {
              const result = BodyMeasurementInputSchema.safeParse(readNumbers(form, BODY_METRICS))
              // The date picker always holds a day, and only days between its min and max.
              const date = entry?.date ?? String(form.get('date'))
              if (result.success) {
                save.submit({ date, input: result.data }, () =>
                  announce(`Check-in for ${formatDay(date)} saved.`),
                )
              }
              return result.success ? undefined : z.prettifyError(result.error)
            }}
          />
        )}
        {deleting && (
          <ModalDialog
            opened={deleting.open}
            onClose={remove.close}
            // After a delete the row is gone: the list's heading takes focus.
            finalFocus={() =>
              focusTarget(deleting.done ? null : deleting.trigger, CHECK_INS_HEADING_ID)
            }
            title={`Delete the check-in for ${formatDay(deleting.payload.entry.date)}?`}
            description={`${summary(deleting.payload.entry)} will be removed. Days after it that had no value of their own then show the one before.`}
          >
            <Stack gap="md">
              {remove.error && <FormError message={remove.error} />}
              <Group justify="flex-end" gap="xs">
                {/* Focus starts on the choice that keeps the check-in. */}
                <Button
                  data-autofocus
                  variant="default"
                  disabled={remove.pending}
                  onClick={remove.close}
                >
                  Cancel
                </Button>
                {/* data-disabled, not disabled, keeps keyboard focus on the button while the
                    delete runs. */}
                <Button
                  color="red"
                  data-disabled={remove.pending || undefined}
                  aria-disabled={remove.pending || undefined}
                  onClick={() => {
                    if (remove.pending) return
                    const { date } = deleting.payload.entry
                    remove.submit(undefined, () =>
                      announce(`Deleted the check-in for ${formatDay(date)}.`),
                    )
                  }}
                >
                  {remove.pending ? 'Deleting…' : 'Delete'}
                </Button>
              </Group>
            </Stack>
          </ModalDialog>
        )}
      </>
    ),
  }
}

/** 'Weight 72.4 kg, Waist 81 cm': a check-in's measured values in words. */
export function summary(entry: BodyMeasurement): string {
  return BODY_METRICS.flatMap(({ name, label, unit }) => {
    const value = entry[name]
    return value === null ? [] : [`${label} ${formatMeasure(value, unit)}`]
  }).join(', ')
}
