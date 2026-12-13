import {
  Badge,
  Divider,
  Group,
  type MantineBreakpoint,
  NavLink,
  Stack,
  Text,
  ThemeIcon,
  UnstyledButton,
} from '@mantine/core'
import type { Session } from '@supabase/auth-js'
import { Link, useLocation, useSearch } from '@tanstack/react-router'
import {
  ChartLine,
  Dumbbell,
  LayoutDashboard,
  Leaf,
  type LucideIcon,
  NotebookText,
  Scale,
  Settings,
  Sparkles,
} from 'lucide-react'
import { NavLinkLink } from '@/components/router-links'
import { UserMenu } from '@/features/shell/user-menu'

type SidebarContentProps = {
  /** undefined while the stored session loads. */
  session: Session | null | undefined
  /** Called when a link is followed, so the sidebar can close below sm. */
  onNavigate?: () => void
}

/** Brand, main navigation and the account entry. AppShell's navbar is the Main landmark. */
export function SidebarContent({ session, onNavigate }: SidebarContentProps) {
  // Carried between Overview and Food diary, so switching pages keeps the selected day and the demo.
  const { date, demo } = useSearch({ strict: false })
  const keep = { date, demo }
  const pathname = useLocation({ select: (location) => location.pathname })

  return (
    <Stack h="100%" gap="lg" p="md">
      {/* Below sm the top bar shows the brand. */}
      <Brand onNavigate={onNavigate} visibleFrom="sm" />
      <Stack gap={4} flex={1}>
        <NavLinkLink
          to="/overview"
          search={keep}
          activeOptions={{ includeSearch: false }}
          onClick={onNavigate}
          active={pathname === '/overview'}
          label="Overview"
          leftSection={<LayoutDashboard size={20} />}
        />
        <NavLinkLink
          to="/meals"
          search={keep}
          activeOptions={{ includeSearch: false }}
          onClick={onNavigate}
          active={pathname === '/meals'}
          label="Food diary"
          leftSection={<NotebookText size={20} />}
        />
        <NavLinkLink
          to="/body"
          search={{ demo }}
          activeOptions={{ includeSearch: false }}
          onClick={onNavigate}
          active={pathname === '/body'}
          label="Body metrics"
          leftSection={<Scale size={20} />}
        />
        <DeferredItem label="AI assistant" icon={Sparkles} />
        <DeferredItem label="Workouts" icon={Dumbbell} />
        <DeferredItem label="Insights" icon={ChartLine} />
        {/* The demo has no account to configure. */}
        {session && !demo && (
          <NavLinkLink
            to="/account"
            onClick={onNavigate}
            active={pathname === '/account'}
            label="Settings"
            leftSection={<Settings size={20} />}
            mt="auto"
          />
        )}
      </Stack>
      {/* Nothing while the session loads, so the sidebar never flashes the wrong state. */}
      {session !== undefined && (
        <>
          <Divider />
          <UserMenu session={session} demo={demo === true} onNavigate={onNavigate} />
        </>
      )}
    </Stack>
  )
}

type BrandProps = { onNavigate?: () => void; visibleFrom?: MantineBreakpoint }

/** The home link. The tile's icon is decorative, so the accessible name is exactly "NouriPilot". */
export function Brand({ onNavigate, visibleFrom }: BrandProps) {
  return (
    <UnstyledButton
      component={Link}
      to="/"
      onClick={onNavigate}
      visibleFrom={visibleFrom}
      w="fit-content"
    >
      <Group gap="sm" wrap="nowrap">
        <ThemeIcon size={36} radius="md">
          <Leaf size={20} />
        </ThemeIcon>
        <Text size="lg" fw={600}>
          NouriPilot
        </Text>
      </Group>
    </UnstyledButton>
  )
}

/** A planned destination: never a link, and marked "Soon" in words, not by colour alone. */
function DeferredItem({ label, icon: Icon }: { label: string; icon: LucideIcon }) {
  return (
    <NavLink
      disabled
      label={label}
      leftSection={<Icon size={20} />}
      rightSection={
        <Badge variant="light" color="gray" size="sm">
          Soon
        </Badge>
      }
    />
  )
}
