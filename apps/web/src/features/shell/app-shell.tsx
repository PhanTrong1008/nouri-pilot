import {
  Burger,
  Button,
  Container,
  Group,
  AppShell as MantineAppShell,
  Stack,
  Text,
  useMantineTheme,
} from '@mantine/core'
import { useDisclosure, useMediaQuery } from '@mantine/hooks'
import { useSearch } from '@tanstack/react-router'
import type { ReactNode } from 'react'
import { useSession } from '@/features/auth/use-session'
import classes from '@/features/shell/app-shell.module.css'
import { DemoBanner } from '@/features/shell/demo-banner'
import { Brand, SidebarContent } from '@/features/shell/sidebar'

/**
 * The frame around every page: a 240px sidebar from Mantine's sm breakpoint (768px), and below
 * that a top bar whose Burger opens the same sidebar over the page.
 */
export function AppShell({ children }: { children: ReactNode }) {
  const session = useSession()
  const { demo } = useSearch({ strict: false })
  const theme = useMantineTheme()
  // Read while rendering (there is no server render), so the first paint is already right.
  const wide = useMediaQuery(`(min-width: ${theme.breakpoints.sm})`, undefined, {
    getInitialValueInEffect: false,
  })
  const [navOpen, nav] = useDisclosure(false)
  // A window widened past sm shows the sidebar anyway; closing keeps it from reopening when the
  // window narrows again.
  if (wide && navOpen) nav.close()

  return (
    <MantineAppShell
      header={{ height: { base: 56, sm: 0 } }}
      navbar={{ width: 240, breakpoint: 'sm', collapsed: { mobile: !navOpen } }}
      padding={{ base: 'md', sm: 'xl' }}
    >
      <Button component="a" href="#main" variant="default" className={classes.skipLink}>
        Skip to content
      </Button>
      <MantineAppShell.Header hiddenFrom="sm">
        <Group h="100%" px="md" justify="space-between">
          <Brand onNavigate={nav.close} />
          <Burger
            opened={navOpen}
            onClick={nav.toggle}
            size="sm"
            aria-label="Open navigation"
            aria-expanded={navOpen}
            aria-controls="navigation"
          />
        </Group>
      </MantineAppShell.Header>
      {/* Below sm a closed sidebar only slides off screen, so inert keeps its links out of the Tab
          order and away from screen readers until the Burger opens it. */}
      <MantineAppShell.Navbar id="navigation" aria-label="Main" inert={!wide && !navOpen}>
        <SidebarContent session={session} onNavigate={nav.close} />
      </MantineAppShell.Navbar>
      {/* Focused only programmatically (the skip link), never tabbed to. */}
      <MantineAppShell.Main id="main" tabIndex={-1}>
        <Container size={1520} px={0}>
          <Stack gap="lg">
            {demo && <DemoBanner />}
            {children}
            <Text size="xs" c="gray.7">
              Not a substitute for medical or dietary advice.
            </Text>
          </Stack>
        </Container>
      </MantineAppShell.Main>
    </MantineAppShell>
  )
}
