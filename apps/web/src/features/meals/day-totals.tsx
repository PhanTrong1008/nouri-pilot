import {
  Box,
  Card,
  ColorSwatch,
  Group,
  Progress,
  SimpleGrid,
  Stack,
  Text,
  Title,
  VisuallyHidden,
} from '@mantine/core'
import type { Goals, NutrientTotal, NutritionTotals } from '@nouri-pilot/contracts'
import { foodCount, formatAmount, isUnknownTotal } from '@/features/meals/meal-values'
import { goalProgress } from '@/features/overview/nutrition-math'

/** The colors match the overview's ring and macro indicators. */
const tiles = [
  { key: 'energyKcal', label: 'Energy', unit: 'kcal', color: 'teal' },
  { key: 'proteinG', label: 'Protein', unit: 'g', color: 'teal' },
  { key: 'carbohydrateG', label: 'Carbs', unit: 'g', color: 'orange' },
  { key: 'fatG', label: 'Fat', unit: 'g', color: 'grape' },
] as const

/**
 * The day's totals in four compact tiles. A sum with unknown foods reads "at least"; a goal that is
 * set adds the daily target and a bar.
 */
export function DayTotals({ totals, goals }: { totals: NutritionTotals; goals: Goals }) {
  return (
    <Card withBorder padding="lg">
      <Stack gap="md">
        <Title order={2} size="h4">
          Day totals
        </Title>
        <SimpleGrid
          component="dl"
          type="container"
          cols={{ base: 2, '40rem': 4 }}
          spacing="lg"
          verticalSpacing="lg"
          m={0}
        >
          {tiles.map(({ key, label, unit, color }) => (
            <Tile
              key={key}
              label={label}
              unit={unit}
              color={color}
              total={totals[key]}
              goal={goals[key] ?? undefined}
            />
          ))}
        </SimpleGrid>
      </Stack>
    </Card>
  )
}

type TileProps = {
  label: string
  unit: string
  /** The bar's theme color; the dot beside the label repeats it. */
  color: string
  total: NutrientTotal
  goal: number | undefined
}

function Tile({ label, unit, color, total, goal }: TileProps) {
  const notes = [
    goal !== undefined && `of ${formatAmount(goal, unit)} daily goal`,
    total.unknownItems > 0 && `${foodCount(total.unknownItems)} unknown`,
  ].filter(Boolean)

  return (
    <Stack gap={4}>
      <Group component="dt" gap="xs" c="gray.7">
        <ColorSwatch
          color={`var(--mantine-color-${color}-filled)`}
          size={10}
          withShadow={false}
          aria-hidden
        />
        {label}
      </Group>
      <Text component="dd" size="xl" fw={600} m={0}>
        {isUnknownTotal(total, unit) ? (
          // 'at least 0' would say nothing: the diary's mark for an unknown value, then the note.
          <>
            <span aria-hidden="true">—</span>
            <VisuallyHidden>Unknown</VisuallyHidden>
          </>
        ) : (
          <>
            {total.unknownItems > 0 && (
              <Text span size="sm" fw={400} c="gray.7">
                at least{' '}
              </Text>
            )}
            {formatAmount(total.sum, unit)}
          </>
        )}
      </Text>
      {notes.length > 0 && (
        <Text component="dd" size="xs" c="gray.7" m={0}>
          {notes.join(' · ')}
        </Text>
      )}
      {goal !== undefined && (
        // The values above carry the meaning; the bar only shows it, clamped at the goal like the
        // overview's.
        <Box component="dd" m={0} mt={4} aria-hidden>
          <Progress
            value={goalProgress(total, goal, unit).fraction * 100}
            color={color}
            size="sm"
          />
        </Box>
      )}
    </Stack>
  )
}
