import { Button, Card, Code, Stack, Text, TextInput, Title } from '@mantine/core'
import { createFileRoute, redirect, useNavigate } from '@tanstack/react-router'
import { type SubmitEvent, useState } from 'react'
import { AnchorLink } from '@/components/router-links'
import { PageHeader } from '@/features/shell/page-header'
import { auth, getSession } from '@/lib/auth'

export const Route = createFileRoute('/sign-in')({
  staticData: { title: 'Sign in' },
  // Someone already signed in goes straight to their overview.
  beforeLoad: async () => {
    if (await getSession()) throw redirect({ to: '/overview' })
  },
  component: SignIn,
})

function SignIn() {
  return (
    <Stack gap="lg" align="flex-start">
      <PageHeader />
      {auth ? (
        <SignInCard client={auth} />
      ) : (
        <Text maw="65ch">
          Sign-in is not configured. Set <Code>VITE_SUPABASE_URL</Code> and{' '}
          <Code>VITE_SUPABASE_PUBLISHABLE_KEY</Code> in <Code>apps/web/.env</Code>.
        </Text>
      )}
      <Text size="sm" c="gray.7">
        Just looking?{' '}
        <AnchorLink to="/overview" search={{ demo: true }} inherit fw={500} underline="always">
          Explore the demo
        </AnchorLink>
      </Text>
    </Stack>
  )
}

function SignInCard({ client }: { client: NonNullable<typeof auth> }) {
  const navigate = useNavigate()
  const [mode, setMode] = useState<'sign-in' | 'sign-up'>('sign-in')
  const [message, setMessage] = useState<string>()
  const [pending, setPending] = useState(false)
  const signingUp = mode === 'sign-up'

  async function submit(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault()
    const form = new FormData(event.currentTarget)
    const credentials = {
      email: String(form.get('email')),
      password: String(form.get('password')),
    }

    setPending(true)
    setMessage(undefined)
    const { data, error } = signingUp
      ? await client.signUp(credentials)
      : await client.signInWithPassword(credentials)
    setPending(false)

    if (error) return setMessage(error.message)
    // A project that requires email confirmation returns no session until the link is followed.
    if (!data.session) return setMessage('Check your email to confirm your account, then sign in.')
    await navigate({ to: '/overview' })
  }

  return (
    <Card withBorder padding="lg" w="100%" maw={448}>
      <Stack gap="md">
        <Stack gap={4}>
          <Title order={2} size="h4">
            {signingUp ? 'Create an account' : 'Welcome back'}
          </Title>
          <Text size="sm" c="gray.7">
            {signingUp
              ? 'Choose the email address and password you will sign in with.'
              : 'Sign in with your email address and password.'}
          </Text>
        </Stack>
        <form onSubmit={submit}>
          <Stack gap="md">
            <TextInput label="Email" name="email" type="email" autoComplete="email" required />
            <TextInput
              label="Password"
              name="password"
              type="password"
              autoComplete={signingUp ? 'new-password' : 'current-password'}
              required
            />
            {/* An alert, not a status: the message arrives together with its region, and screen
                readers announce only an alert reliably that way. */}
            {message && (
              <Text role="alert" size="sm">
                {message}
              </Text>
            )}
            {/* data-disabled, not disabled, keeps keyboard focus on the button while the request
                runs. */}
            <Button
              type="submit"
              size="md"
              fullWidth
              data-disabled={pending || undefined}
              aria-disabled={pending || undefined}
              onClick={(event) => {
                if (pending) event.preventDefault()
              }}
            >
              {signingUp ? 'Create account' : 'Sign in'}
            </Button>
            <Button
              variant="subtle"
              fullWidth
              onClick={() => {
                setMode(signingUp ? 'sign-in' : 'sign-up')
                setMessage(undefined)
              }}
            >
              {signingUp ? 'Already have an account? Sign in' : 'New here? Create an account'}
            </Button>
          </Stack>
        </form>
      </Stack>
    </Card>
  )
}
