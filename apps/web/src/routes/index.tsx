import {
  Badge,
  Box,
  Card,
  Divider,
  Group,
  SimpleGrid,
  Stack,
  Text,
  ThemeIcon,
  Title,
} from '@mantine/core'
import { createFileRoute, redirect } from '@tanstack/react-router'
import { ArrowRight, CalendarRange, NotebookText, Scale, Search, Target } from 'lucide-react'
import { ButtonLink } from '@/components/router-links'
import { PageHeader } from '@/features/shell/page-header'
import { ApiStatus } from '@/features/status/api-status'
import { getSession } from '@/lib/auth'

export const Route = createFileRoute('/')({
  staticData: { title: 'Meals, macros and training in one place' },
  // Someone signed in has their own overview to go to.
  beforeLoad: async () => {
    if (await getSession()) throw redirect({ to: '/overview' })
  },
  component: Home,
})

const workingFeatures = [
  {
    icon: NotebookText,
    name: 'Meal logging with day totals',
    detail:
      'Log foods with amounts, calories and macros. Each day adds them up, and a value you leave blank is never counted as 0.',
  },
  {
    icon: Search,
    name: 'Food search',
    detail:
      "Search USDA FoodData Central and Open Food Facts from the meal dialog, see each packaged product's photo, and fill a food's nutrients.",
  },
  {
    icon: CalendarRange,
    name: 'The week view',
    detail: 'A week of calories at a glance, with a short summary of the days you logged.',
  },
  {
    icon: Target,
    name: 'Goals',
    detail:
      'Daily calorie and macro targets of your own, each optional, and a goal weight. They are targets you set, never advice.',
  },
  {
    icon: Scale,
    name: 'Body metrics',
    detail:
      'Log weight, height, body fat and bust, waist and hip girths, and watch your weight against your goal. A day without a weigh-in keeps the last one.',
  },
]

const plannedFeatures = [
  { name: 'Custom food catalog', detail: 'Foods of your own, saved for reuse.' },
  { name: 'AI meal parsing', detail: 'Describe a meal in words, then review the estimate.' },
  { name: 'Nutrition assistant', detail: 'Questions answered from your own logged data.' },
  { name: 'Workout plans', detail: 'Training plans that fit your goals.' },
  { name: 'Water and steps', detail: 'Daily hydration and step counts.' },
  { name: 'Weekly insights', detail: 'A weekly summary of nutrition and training trends.' },
]

function Home() {
  return (
    <Stack gap="lg">
      <PageHeader subtitle="Your personal guide to smarter nutrition and fitness." />
      {/* Two columns once the workspace is wide enough. */}
      <SimpleGrid type="container" cols={{ base: 1, '48rem': 2 }} spacing="lg" verticalSpacing="lg">
        <Stack gap="lg">
          <Card withBorder padding="lg">
            <Stack gap="lg">
              <Stack gap={4}>
                <Title order={2} size="h4">
                  What works today
                </Title>
                <Text size="sm" c="gray.7">
                  NouriPilot is early: these parts are real, and the roadmap lists the rest.
                </Text>
              </Stack>
              <Stack component="ul" gap="md" m={0} p={0}>
                {workingFeatures.map(({ icon: Icon, name, detail }) => (
                  <Group component="li" key={name} gap="sm" wrap="nowrap" align="flex-start">
                    <ThemeIcon variant="light" size={36} radius="md">
                      <Icon size={16} />
                    </ThemeIcon>
                    <div>
                      <Text fw={500}>{name}</Text>
                      <Text c="gray.7">{detail}</Text>
                    </div>
                  </Group>
                ))}
              </Stack>
              <Stack gap="xs">
                <Group gap="xs">
                  <ButtonLink
                    to="/overview"
                    search={{ demo: true }}
                    size="md"
                    rightSection={<ArrowRight size={18} />}
                  >
                    Explore the demo
                  </ButtonLink>
                  <ButtonLink to="/sign-in" variant="default" size="md">
                    Sign in
                  </ButtonLink>
                </Group>
                <Text size="xs" c="gray.7">
                  The demo needs no account: it uses sample data and saves nothing.
                </Text>
              </Stack>
            </Stack>
          </Card>
          <ApiStatus />
        </Stack>
        {/* Its own height, not the row's. */}
        <Box>
          <Card withBorder padding="lg">
            <Stack gap="md">
              <Stack gap={4}>
                <Title order={2} size="h4">
                  Roadmap
                </Title>
                <Text size="sm" c="gray.7">
                  Planned features. None of them is implemented yet.
                </Text>
              </Stack>
              <Stack component="ul" gap="sm" m={0} p={0}>
                {plannedFeatures.map((feature, index) => (
                  <Stack component="li" key={feature.name} gap="sm">
                    {index > 0 && <Divider />}
                    <Group justify="space-between" align="flex-start" wrap="nowrap">
                      <div>
                        <Text fw={500}>{feature.name}</Text>
                        <Text c="gray.7">{feature.detail}</Text>
                      </div>
                      {/* Its full width: a wrapping description beside it would otherwise squeeze
                          the badge's text to an ellipsis. */}
                      <Badge variant="outline" color="gray" flex="none">
                        Planned
                      </Badge>
                    </Group>
                  </Stack>
                ))}
              </Stack>
            </Stack>
          </Card>
        </Box>
      </SimpleGrid>
    </Stack>
  )
}
