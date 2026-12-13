import type { Meal, MealInput, MealItem, MealType } from '@nouri-pilot/contracts'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { type ReactNode, useRef, useState } from 'react'
import { DeleteFoodDialog } from '@/features/meals/delete-food-dialog'
import { MealDialog } from '@/features/meals/meal-dialog'
import type { MealSource } from '@/features/meals/meal-source'
import { mealTypeLabel, withoutItem } from '@/features/meals/meal-values'
import type { Announce } from '@/features/shell/status-message'

export type MealEditor = {
  /** Log meal (no type) or a category's Add food (its type preselected). */
  openCreate: (mealType: MealType | undefined, trigger: HTMLElement | null) => void
  /** Edit a meal, with focus on the item that was chosen. */
  openEdit: (meal: Meal, itemId: string | undefined, trigger: HTMLElement | null) => void
  /** Confirm, then remove one food; the meal's last food deletes the meal. */
  askDelete: (meal: Meal, item: MealItem, trigger: HTMLElement | null) => void
  /** A write is running. */
  pending: boolean
  /** The meal dialog and the delete confirmation. Render once per page. */
  dialogs: ReactNode
}

/**
 * The meal dialog's latest opening: a new meal (with or without a type) or an edit. Closing only
 * clears `open`, so the content stays in place while the dialog animates out.
 */
type MealDialogState = {
  open: boolean
  /** Counts openings, so each one starts a fresh form. */
  key: number
  /** The store it was opened on: its save goes there, whatever the page shows by then. */
  source: MealSource
  /** The day it was opened on: a new meal's localDate. */
  date: string
  trigger: HTMLElement | null
  /** A category's Add food; undefined for Log meal and for an edit. */
  mealType?: MealType | undefined
  /** The meal being edited, as read when editing began (its version included). */
  meal?: Meal | undefined
  focusItemId?: string | undefined
  /** The category of the meal just saved. */
  savedType?: MealType | undefined
}

type DeleteState = {
  open: boolean
  /** The store it was opened on: its delete goes there, whatever the page shows by then. */
  source: MealSource
  meal: Meal
  item: MealItem
  trigger: HTMLElement | null
  /** The food is gone, and its row with it. */
  deleted: boolean
}

/** A save, to the store its dialog was opened on. */
type SaveWrite = Pick<MealDialogState, 'source' | 'meal'> & { input: MealInput }
/** A delete, to the store its confirmation was opened on. */
type DeleteWrite = Pick<DeleteState, 'source' | 'meal' | 'item'>

/**
 * Where focus lands when a dialog closes: the control that opened it, or, when that control is gone
 * (an edit can move a meal to another category, a delete removes its row), the heading of the
 * meal's category in the diary.
 */
function returnFocus(trigger: HTMLElement | null, mealType: MealType | undefined): HTMLElement {
  if (trigger?.isConnected) return trigger
  return (
    (mealType && document.getElementById(`food-diary-${mealType}`)) ||
    document.getElementById('main') ||
    document.body
  )
}

/** Adding, editing and deleting a day's meals, with the dialogs that do it. */
export function useMealEditor({
  source,
  date,
  announce,
}: {
  source: MealSource
  date: string
  /** The page's status message, which confirms each save and delete. */
  announce: Announce
}): MealEditor {
  const queryClient = useQueryClient()
  const [dialog, setDialog] = useState<MealDialogState>()
  const [deleting, setDeleting] = useState<DeleteState>()
  // One write per opening, and only while its dialog is open. Set before mutate, it holds from the
  // first click: isPending reaches the buttons only a task later, and a closing dialog's form stays
  // clickable while it animates out. Either gap let a double click, or Enter pressed twice, log the
  // meal twice.
  const writing = useRef(false)

  // Each write names its dialog's store, so mutationFn never reads the page's: Back or Forward
  // between the demo and the account cannot send a meal to the other one. The day carries totals
  // computed by the server, so writes invalidate that store instead of patching the cache.
  // onSettled returns the refetch: a mutation stays pending until the list shows its result.
  const refresh = (source: MealSource) => queryClient.invalidateQueries({ queryKey: source.key })
  const save = useMutation({
    mutationFn: ({ source, meal, input }: SaveWrite) =>
      meal ? source.replace(meal.id, { ...input, version: meal.version }) : source.create(input),
    onSettled: (_meal, _error, { source }) => refresh(source),
  })
  const remove = useMutation({
    // A meal keeps at least one food, so removing its last one deletes the meal.
    mutationFn: async ({ source, meal, item }: DeleteWrite) => {
      if (meal.items.length === 1) await source.remove(meal.id)
      else await source.replace(meal.id, withoutItem(meal, item.id))
    },
    onSettled: (_data, _error, { source }) => refresh(source),
  })

  // Back and Forward can change the day, or switch between the demo and the account, under an open
  // dialog. It then closes, since it no longer matches the page, unless its write is running: that
  // write's result, or its error, belongs in it. Closing while rendering, not in an effect, never
  // paints the stale dialog. mealSource returns one of two constant objects, compared with `!==`.
  const [shown, setShown] = useState({ source, date })
  if (shown.source !== source || shown.date !== date) {
    setShown({ source, date })
    if (!save.isPending) setDialog((current) => current && { ...current, open: false })
    if (!remove.isPending) setDeleting((current) => current && { ...current, open: false })
  }

  function openDialog(
    opening: Pick<MealDialogState, 'trigger' | 'mealType' | 'meal' | 'focusItemId'>,
  ) {
    writing.current = false
    save.reset()
    setDialog((current) => ({ ...opening, open: true, key: (current?.key ?? 0) + 1, source, date }))
  }

  // A failed write leaves its dialog open with the error, to be tried again.
  const allowRetry = () => {
    writing.current = false
  }

  // Closing waits for the per-call onSuccess. TanStack Query runs it after onSettled's refetch has
  // resolved, so the list is fresh and the triggers are enabled again when focus returns to them.
  // useMutation's own onSuccess runs before the refetch, while they are still disabled.
  // shortcut: per-call callbacks fire only while this page is mounted, so a write that fails after
  // Back or Forward has left for another route (/account, say) shows its error nowhere. A
  // MutationCache onError in lib/query-client.ts, reporting to an app-level alert, would cover it.
  function submit(input: MealInput) {
    if (!dialog?.open || writing.current) return
    writing.current = true
    save.mutate(
      { source: dialog.source, meal: dialog.meal, input },
      {
        onSuccess: () => {
          setDialog((current) => current && { ...current, open: false, savedType: input.mealType })
          announce(`${mealTypeLabel(input.mealType)} saved.`)
        },
        onError: allowRetry,
      },
    )
  }

  function confirmDelete() {
    if (!deleting?.open || writing.current) return
    writing.current = true
    const { source, meal, item } = deleting
    remove.mutate(
      { source, meal, item },
      {
        onSuccess: () => {
          setDeleting((current) => current && { ...current, open: false, deleted: true })
          announce(`Deleted ${item.description}.`)
        },
        onError: allowRetry,
      },
    )
  }

  return {
    openCreate: (mealType, trigger) => openDialog({ mealType, trigger }),
    openEdit: (meal, itemId, trigger) => openDialog({ meal, focusItemId: itemId, trigger }),
    askDelete: (meal, item, trigger) => {
      writing.current = false
      remove.reset()
      setDeleting({ open: true, source, meal, item, trigger, deleted: false })
    },
    pending: save.isPending || remove.isPending,
    dialogs: (
      <>
        {dialog && (
          <MealDialog
            open={dialog.open}
            // A running save keeps the dialog open: its result, or its error, belongs here.
            onClose={() => {
              if (!save.isPending) setDialog({ ...dialog, open: false })
            }}
            finalFocus={() =>
              returnFocus(
                dialog.trigger,
                dialog.savedType ?? dialog.meal?.mealType ?? dialog.mealType,
              )
            }
            formKey={dialog.key}
            meal={dialog.meal}
            date={dialog.date}
            defaultMealType={dialog.mealType}
            focusItemId={dialog.focusItemId}
            pending={save.isPending}
            error={save.error?.message}
            foodSearch={dialog.source.foodSearch}
            onSubmit={submit}
          />
        )}
        {deleting && (
          <DeleteFoodDialog
            open={deleting.open}
            meal={deleting.meal}
            item={deleting.item}
            pending={remove.isPending}
            error={remove.error?.message}
            onConfirm={confirmDelete}
            onClose={() => {
              if (!remove.isPending) setDeleting({ ...deleting, open: false })
            }}
            // After a delete the row is gone: the category heading takes focus.
            finalFocus={() =>
              returnFocus(deleting.deleted ? null : deleting.trigger, deleting.meal.mealType)
            }
          />
        )}
      </>
    ),
  }
}
