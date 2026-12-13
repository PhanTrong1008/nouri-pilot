import { Avatar, Button, Group, Menu, Text, UnstyledButton } from '@mantine/core'
import type { Session } from '@supabase/auth-js'
import { Link, useNavigate } from '@tanstack/react-router'
import { ChevronsUpDown, LogIn, LogOut, Settings, UserRound } from 'lucide-react'
import { signOut } from '@/lib/auth'

type UserMenuProps = {
  session: Session | null
  demo: boolean
  /** Called when a menu action leaves the page, so the sidebar can close below sm. */
  onNavigate?: () => void
}

/** The foot of the sidebar: the account menu, the demo visitor's way out, or Sign in. */
export function UserMenu({ session, demo, onNavigate }: UserMenuProps) {
  const navigate = useNavigate()

  if (!session && !demo) {
    return (
      <Button
        component={Link}
        to="/sign-in"
        onClick={onNavigate}
        variant="default"
        fullWidth
        leftSection={<LogIn size={16} />}
      >
        Sign in
      </Button>
    )
  }

  async function leave() {
    await signOut()
    onNavigate?.()
    await navigate({ to: '/sign-in' })
  }

  const name = demo ? 'Demo visitor' : (session?.user.email ?? 'Your account')

  return (
    <Menu position="top-start" width="target">
      <Menu.Target>
        <UnstyledButton w="100%" p="xs">
          <Group gap="sm" wrap="nowrap">
            <Avatar aria-hidden radius="xl" size={32} color="teal">
              {demo ? <UserRound size={16} /> : name.charAt(0).toUpperCase()}
            </Avatar>
            <Text size="sm" fw={500} truncate flex={1}>
              {name}
            </Text>
            <ChevronsUpDown size={16} />
          </Group>
        </UnstyledButton>
      </Menu.Target>
      <Menu.Dropdown>
        {demo ? (
          <>
            <Menu.Item
              component={Link}
              to="/"
              onClick={onNavigate}
              leftSection={<LogOut size={16} />}
            >
              Exit demo
            </Menu.Item>
            {/* Someone signed in leaves the demo for their own account, so Sign in is only for visitors. */}
            {!session && (
              <Menu.Item
                component={Link}
                to="/sign-in"
                onClick={onNavigate}
                leftSection={<LogIn size={16} />}
              >
                Sign in
              </Menu.Item>
            )}
          </>
        ) : (
          <>
            <Menu.Item
              component={Link}
              to="/account"
              onClick={onNavigate}
              leftSection={<Settings size={16} />}
            >
              Settings
            </Menu.Item>
            <Menu.Item onClick={leave} leftSection={<LogOut size={16} />}>
              Sign out
            </Menu.Item>
          </>
        )}
      </Menu.Dropdown>
    </Menu>
  )
}
