import { useMutation } from '@tanstack/react-query'
import { useRef, useState } from 'react'

/** A dialog's latest opening. Closing only clears `open`, so it keeps its content while it animates out. */
export type DialogOpening<P> = {
  open: boolean
  /** Counts openings, so each one starts a fresh form. */
  key: number
  trigger: HTMLElement | null
  /** What it was opened on, its store included: the write goes there, whatever the page shows by then. */
  payload: P
  /** Its write succeeded. */
  done: boolean
}

type DialogWriteOptions<P, V> = {
  /** The page's store. When it changes (Back or Forward between the demo and the account), an open dialog closes unless its write is running. */
  scope: unknown
  write: (payload: P, value: V) => Promise<unknown>
  /** The refetch after a write. The dialog closes only once it resolves, so the page shows the result. */
  settle: (payload: P) => Promise<unknown>
}

/**
 * One dialog that writes at most once per opening, guarded as in use-meal-editor.tsx: the writing
 * ref blocks a second submit before isPending reaches the buttons, a failed write keeps the dialog
 * open with its error, to be tried again, and a write that succeeds closes it after `settle`.
 */
export function useDialogWrite<P, V>({ scope, write, settle }: DialogWriteOptions<P, V>) {
  const [dialog, setDialog] = useState<DialogOpening<P>>()
  const writing = useRef(false)
  const mutation = useMutation({
    mutationFn: ({ payload, value }: { payload: P; value: V }) => write(payload, value),
    onSettled: (_data, _error, { payload }) => settle(payload),
  })

  // Closing while rendering, not in an effect, never paints the stale dialog.
  const [shownScope, setShownScope] = useState(scope)
  if (shownScope !== scope) {
    setShownScope(scope)
    if (!mutation.isPending) setDialog((current) => current && { ...current, open: false })
  }

  return {
    dialog,
    pending: mutation.isPending,
    error: mutation.error?.message,
    open(payload: P, trigger: HTMLElement | null) {
      writing.current = false
      mutation.reset()
      setDialog((current) => ({
        open: true,
        key: (current?.key ?? 0) + 1,
        trigger,
        payload,
        done: false,
      }))
    },
    /** Escape, the close button or Cancel. A running write keeps the dialog open. */
    close() {
      if (!mutation.isPending) setDialog((current) => current && { ...current, open: false })
    },
    /** `onDone` runs after the dialog closes on success: announce the result there. */
    // shortcut: per-call callbacks fire only while this page is mounted, so a write that fails after
    // Back or Forward has left for another route shows its error nowhere. A MutationCache onError in
    // lib/query-client.ts, reporting to an app-level alert, would cover it.
    submit(value: V, onDone: () => void) {
      if (!dialog?.open || writing.current) return
      writing.current = true
      mutation.mutate(
        { payload: dialog.payload, value },
        {
          onSuccess: () => {
            setDialog((current) => current && { ...current, open: false, done: true })
            onDone()
          },
          onError: () => {
            writing.current = false
          },
        },
      )
    },
  }
}

/** The dialog's trigger if it is still on the page, else the element with `fallbackId`. */
export function focusTarget(trigger: HTMLElement | null, fallbackId = 'main'): HTMLElement {
  if (trigger?.isConnected) return trigger
  return document.getElementById(fallbackId) ?? document.getElementById('main') ?? document.body
}
