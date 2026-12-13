import { Badge, Card, Group, Stack, Text, ThemeIcon, Title } from '@mantine/core'
import { Sparkles } from 'lucide-react'
import { useId } from 'react'

const PROMPTS = ["Review today's nutrition", 'Help me log a meal', 'Suggest a workout']

/**
 * Where the AI assistant will start. It is not connected yet, so the card only says what it will do:
 * no send box that does nothing and no sample answers that could pass for real advice. The same in
 * the demo and in an account.
 */
export function AssistantCard() {
  const promptsId = useId()

  return (
    <Card withBorder padding="lg">
      <Stack gap="md">
        <Group gap="sm" wrap="nowrap">
          <ThemeIcon variant="light" color="orange" size={36} radius="md">
            <Sparkles size={20} />
          </ThemeIcon>
          <Group gap="xs">
            <Title order={2} size="h4">
              NouriPilot Assistant
            </Title>
            <Badge variant="light" color="gray">
              Not available yet
            </Badge>
          </Group>
        </Group>
        <Text size="sm">Ask about your meals, log food in plain words, or plan a workout.</Text>
        <Stack gap="xs">
          <Text id={promptsId} size="xs" fw={500} c="gray.7">
            Things you'll be able to ask
          </Text>
          {/* Plain list items, not buttons: there is nothing to send them to yet. Sentences, so
              not in the badge's capitals. */}
          <Group component="ul" aria-labelledby={promptsId} gap="xs" m={0} p={0}>
            {PROMPTS.map((prompt) => (
              <Badge
                component="li"
                key={prompt}
                variant="light"
                color="gray"
                size="lg"
                tt="none"
                fw={500}
              >
                {prompt}
              </Badge>
            ))}
          </Group>
        </Stack>
        <Text size="xs" c="gray.7">
          The assistant isn't connected in this preview.
        </Text>
      </Stack>
    </Card>
  )
}
