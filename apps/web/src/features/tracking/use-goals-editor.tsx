import {
  BODY_LIMITS,
  GOAL_LIMITS,
  type Goals,
  type GoalsInput,
  GoalsInputSchema,
} from '@nouri-pilot/contracts'
import { useQueryClient } from '@tanstack/react-query'
import type { ReactNode } from 'react'
import { z } from 'zod'
import type { Announce } from '@/features/shell/status-message'
import type { TrackingSource } from '@/features/tracking/tracking-source'
import { focusTarget, useDialogWrite } from '@/features/tracking/use-dialog-write'
import { type NumberField, readNumbers, ValuesDialog } from '@/features/tracking/values-dialog'

const dailyGoal = (name: string, label: string, unit: string, max: number): NumberField => ({
  name,
  label,
  unit,
  min: GOAL_LIMITS.minDaily,
  max,
  step: 1,
})

/** Which goals a dialog edits: the daily nutrition goals (Overview) or the weight goal (Body metrics). */
export type GoalSet = 'nutrition' | 'weight'

const goalDialogs = {
  nutrition: {
    title: 'Daily goals',
    description: 'Calories and macros to aim for each day.',
    hint: 'Leave a goal blank to have none. The same goals apply to every day, past days included.',
    fields: [
      dailyGoal('energyKcal', 'Calories', 'kcal', GOAL_LIMITS.maxEnergyKcal),
      dailyGoal('proteinG', 'Protein', 'g', GOAL_LIMITS.maxGrams),
      dailyGoal('carbohydrateG', 'Carbs', 'g', GOAL_LIMITS.maxGrams),
      dailyGoal('fatG', 'Fat', 'g', GOAL_LIMITS.maxGrams),
    ],
    submit: 'Save goals',
    saved: 'Daily goals saved.',
  },
  weight: {
    title: 'Weight goal',
    description: 'The weight you are working toward. Your weight chart shows it as a line.',
    hint: 'Leave it blank to have no weight goal.',
    fields: [
      {
        name: 'weightKg',
        label: 'Goal weight',
        unit: 'kg',
        min: BODY_LIMITS.minValue,
        max: BODY_LIMITS.maxWeightKg,
        step: 'any',
      },
    ],
    submit: 'Save goal',
    saved: 'Weight goal saved.',
  },
} satisfies Record<GoalSet, { fields: NumberField[] } & Record<string, unknown>>

export type GoalsEditor = {
  /** Opens a goal dialog filled with `goals`, the ones the page shows. */
  open: (set: GoalSet, goals: Goals, trigger: HTMLElement | null) => void
  /** A save is running. */
  pending: boolean
  /** The dialog. Render once per page. */
  dialogs: ReactNode
}

/** Editing the goals, from the Overview (daily nutrition goals) or Body metrics (weight goal). */
export function useGoalsEditor({
  source,
  announce,
}: {
  source: TrackingSource
  /** The page's status message, which confirms each save. */
  announce: Announce
}): GoalsEditor {
  const queryClient = useQueryClient()
  const editor = useDialogWrite<{ source: TrackingSource; set: GoalSet; goals: Goals }, GoalsInput>(
    {
      scope: source,
      // The answer is the goals query's whole value, so it goes straight into the cache; settle
      // still refetches, as for every write.
      write: async ({ source }, input) => {
        const goals = await source.saveGoals(input)
        queryClient.setQueryData(source.goals.queryKey, goals)
      },
      settle: ({ source }) => queryClient.invalidateQueries({ queryKey: source.goals.queryKey }),
    },
  )
  const { dialog } = editor
  const shown = dialog && goalDialogs[dialog.payload.set]

  return {
    open: (set, goals, trigger) => editor.open({ source, set, goals }, trigger),
    pending: editor.pending,
    dialogs: (
      <>
        {dialog && shown && (
          <ValuesDialog
            open={dialog.open}
            onClose={editor.close}
            finalFocus={() => focusTarget(dialog.trigger)}
            formKey={dialog.key}
            title={shown.title}
            description={shown.description}
            hint={shown.hint}
            fields={shown.fields}
            values={dialog.payload.goals}
            blank="No goal"
            submitLabel={shown.submit}
            pending={editor.pending}
            error={editor.error}
            onSubmit={(form) => {
              // PUT replaces every goal, so the goals this dialog does not show go back as read.
              // shortcut: last write wins; a goal changed in another tab since this dialog opened is
              // overwritten. A version check like the meals' would catch it.
              const result = GoalsInputSchema.safeParse({
                ...dialog.payload.goals,
                ...readNumbers(form, shown.fields),
              })
              if (result.success) editor.submit(result.data, () => announce(shown.saved))
              return result.success ? undefined : z.prettifyError(result.error)
            }}
          />
        )}
      </>
    ),
  }
}
