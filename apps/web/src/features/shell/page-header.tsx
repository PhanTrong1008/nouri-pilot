import { Group, Stack, Text, Title } from '@mantine/core'
import { useMatches } from '@tanstack/react-router'
import { type ReactNode, useEffect } from 'react'

type PageHeaderProps = {
  /** A short line under the title, such as the selected day. */
  subtitle?: ReactNode
  /** The page's own controls, on the right of the title. */
  actions?: ReactNode
}

/**
 * A page's title row. The h1, and the document title, are the route's staticData.title (every route
 * file declares one and renders this, and the architecture guard checks), so they cannot drift.
 */
export function PageHeader({ subtitle, actions }: PageHeaderProps) {
  // The deepest match that declares a title names the page.
  const title = useMatches({
    select: (matches) => matches.findLast((match) => match.staticData.title)?.staticData.title,
  })

  // Every address is its own page, so the tab and the history entry name it too (WCAG 2.4.2), not
  // only index.html's 'NouriPilot'.
  useEffect(() => {
    document.title = title ? `${title} · NouriPilot` : 'NouriPilot'
  }, [title])

  return (
    <Group justify="space-between" align="flex-end" gap="lg">
      <Stack gap={4} miw={0}>
        <Title order={1} textWrap="balance">
          {title}
        </Title>
        {subtitle && (
          <Text component="div" size="sm" c="gray.7">
            {subtitle}
          </Text>
        )}
      </Stack>
      {actions && <Group gap="xs">{actions}</Group>}
    </Group>
  )
}
