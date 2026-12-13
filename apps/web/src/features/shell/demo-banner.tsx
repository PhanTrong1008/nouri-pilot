import { Anchor, Badge, Group, Paper, Text } from '@mantine/core'
import { Link } from '@tanstack/react-router'

/** Says, on every demo page, that the data is sample data and nothing reaches an account. */
export function DemoBanner() {
  return (
    <Paper withBorder px="md" py="xs">
      <Group gap="sm">
        <Badge color="orange" variant="light">
          Demo
        </Badge>
        <Text size="sm" flex={1} miw={0}>
          Sample data. Changes stay in this browser tab and are never saved to an account.
        </Text>
        <Anchor component={Link} to="/" size="sm" fw={500} underline="always">
          Exit demo
        </Anchor>
      </Group>
    </Paper>
  )
}
