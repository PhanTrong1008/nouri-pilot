import { notifications } from '@mantine/notifications'
import { CircleCheck } from 'lucide-react'

/** Shows a message that confirms a save or a delete. */
export type Announce = (text: string) => void

/**
 * Confirms a save or a delete with a notification that closes after five seconds. A new message
 * replaces the last one, so two never stack. Mantine gives it role="alert", so screen readers read
 * it out even while the dialog it came from is still closing.
 */
export const announce: Announce = (message) => {
  notifications.clean()
  notifications.show({
    message,
    color: 'teal',
    icon: <CircleCheck size={18} />,
    autoClose: 5000,
  })
}
