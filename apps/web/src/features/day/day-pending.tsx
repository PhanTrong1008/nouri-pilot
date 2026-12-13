import { Card, Grid, Group, SimpleGrid, Skeleton, Stack, VisuallyHidden } from '@mantine/core'
import { useSearch } from '@tanstack/react-router'
import { DayHeader } from '@/features/day/day-header'
import { localDateOf } from '@/features/meals/meal-values'

// Stable keys for the placeholder lists, which never reorder.
const figures = ['goal', 'remaining', 'activity']
const macros = ['protein', 'carbohydrate', 'fat']
const tiles = ['energy', 'protein', 'carbohydrate', 'fat']
const categories = ['breakfast', 'lunch', 'dinner', 'snack']
// The support column's cards, each body about as tall as an account's (the demo never waits).
const supportCards = [
  { card: 'assistant', body: 192 },
  { card: 'metrics', body: 20 },
  { card: 'activity', body: 20 },
]

/**
 * A day page while its meals load. The header and week strip are the real ones, so the day can still
 * be changed; only the body is a skeleton, in the shape of that page's own cards.
 */
export function DayPending({ page }: { page: 'overview' | 'meals' }) {
  // Today on this device, as in the routes' loaderDeps.
  const today = localDateOf(new Date())
  const { date = today } = useSearch({ strict: false })

  return (
    <Stack gap="lg">
      <DayHeader date={date} today={today} />
      <Stack role="status" gap="lg">
        <VisuallyHidden>Loading this day…</VisuallyHidden>
        {page === 'overview' ? (
          <>
            <NutritionSkeleton />
            {/* The overview's lower grid (routes/overview.tsx). */}
            <Grid gap="lg" align="flex-start">
              <Grid.Col span={{ base: 12, lg: 8 }}>
                <DiarySkeleton />
              </Grid.Col>
              <Grid.Col span={{ base: 12, lg: 4 }}>
                <Stack gap="lg">
                  {supportCards.map(({ card, body }) => (
                    <Card key={card} withBorder padding="lg">
                      <Stack gap="md">
                        <Skeleton height={24} width={144} />
                        <Skeleton height={body} />
                      </Stack>
                    </Card>
                  ))}
                </Stack>
              </Grid.Col>
            </Grid>
          </>
        ) : (
          <>
            <TotalsSkeleton />
            <DiarySkeleton />
          </>
        )}
      </Stack>
    </Stack>
  )
}

/** The Calories & nutrition card: heading, Day/Week control, then the ring, its figures and macros. */
function NutritionSkeleton() {
  return (
    <Card withBorder padding="lg">
      <Stack gap="lg">
        <Group justify="space-between" align="flex-start">
          <Stack gap="xs">
            <Skeleton height={24} width={176} />
            <Skeleton height={20} width={288} maw="100%" />
          </Stack>
          <Skeleton height={36} width={112} />
        </Group>
        <Group gap="xl" align="center">
          <Skeleton circle height={152} />
          <Stack gap="sm">
            {figures.map((figure) => (
              <Skeleton key={figure} height={36} width={160} />
            ))}
          </Stack>
          <Stack gap="md" miw={256} flex={1}>
            {macros.map((macro) => (
              <Skeleton key={macro} height={20} />
            ))}
          </Stack>
        </Group>
      </Stack>
    </Card>
  )
}

/** The Day totals card's four tiles. */
function TotalsSkeleton() {
  return (
    <Card withBorder padding="lg">
      <Stack gap="md">
        <Skeleton height={24} width={112} />
        <SimpleGrid cols={{ base: 2, md: 4 }} spacing="lg">
          {tiles.map((tile) => (
            <Stack key={tile} gap={4}>
              <Skeleton height={20} width={80} />
              <Skeleton height={32} width={112} />
            </Stack>
          ))}
        </SimpleGrid>
      </Stack>
    </Card>
  )
}

/** The food diary: each meal category's heading row and one line. */
function DiarySkeleton() {
  return (
    <Card withBorder padding="lg">
      <Stack gap="lg">
        <Skeleton height={24} width={112} />
        {categories.map((category) => (
          <Stack key={category} gap="sm">
            <Group gap="sm">
              <Skeleton height={32} width={32} />
              <Skeleton height={20} width={96} />
              <Skeleton height={28} width={96} ml="auto" />
            </Group>
            <Skeleton height={20} width={192} maw="100%" />
          </Stack>
        ))}
      </Stack>
    </Card>
  )
}
