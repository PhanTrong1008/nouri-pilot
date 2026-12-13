import { Box, Modal, Text } from '@mantine/core'
import type { ReactNode } from 'react'

type ModalDialogProps = {
  opened: boolean
  /** Escape or the close button asked to close. */
  onClose: () => void
  /** Where focus lands once the dialog has closed, on every close path. */
  finalFocus: () => HTMLElement
  title: ReactNode
  description: ReactNode
  /** Mantine's Modal size; its default, md, otherwise. */
  size?: string
  children: ReactNode
}

/**
 * Mantine's Modal as every dialog here uses it. Modal.Body becomes the dialog's accessible
 * description, so it holds the description alone and the content follows it. Mantine's own focus
 * return goes back to whatever had focus at opening; finalFocus can name another place, such as a
 * heading once the row that opened the dialog is gone. An outside click never closes it: in a form it
 * would discard what was typed.
 */
export function ModalDialog({
  opened,
  onClose,
  finalFocus,
  title,
  description,
  size,
  children,
}: ModalDialogProps) {
  return (
    <Modal.Root
      opened={opened}
      onClose={onClose}
      size={size}
      closeOnClickOutside={false}
      returnFocus={false}
      onExitTransitionEnd={() => finalFocus().focus()}
    >
      <Modal.Overlay />
      <Modal.Content>
        <Modal.Header>
          <Modal.Title>{title}</Modal.Title>
          <Modal.CloseButton aria-label="Close" />
        </Modal.Header>
        <Modal.Body>
          <Text component="div" size="sm" c="gray.7">
            {description}
          </Text>
        </Modal.Body>
        <Box px="md" pb="md">
          {children}
        </Box>
      </Modal.Content>
    </Modal.Root>
  )
}
