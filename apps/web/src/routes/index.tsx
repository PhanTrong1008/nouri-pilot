import { createFileRoute } from '@tanstack/react-router'
import { Badge } from '@/components/ui/badge'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { ApiStatus } from '@/features/status/api-status'

export const Route = createFileRoute('/')({
  staticData: { title: 'Meals, macros and training in one place' },
  component: Home,
})

const plannedFeatures = [
  {
    name: 'Meal & macro tracking',
    detail: 'Log meals and see daily calories, protein, carbs and fat.',
  },
  { name: 'Goals', detail: 'Daily calorie and macro targets.' },
  { name: 'Food search', detail: 'USDA, Open Food Facts and a custom food catalog.' },
  { name: 'AI meal parsing', detail: 'Describe a meal in words, then review the estimate.' },
  { name: 'Nutrition assistant', detail: 'Questions answered from your own logged data.' },
  { name: 'Workout plans', detail: 'Training plans that fit your goals.' },
  { name: 'Weekly insights', detail: 'A weekly summary of nutrition and training trends.' },
]

function Home() {
  return (
    <div className="grid gap-6">
      <p className="text-pretty">
        This is the foundation build: a React shell that reaches the NouriPilot API through one
        typed client. The status check below is live. Everything on the roadmap is still to come.
      </p>
      <ApiStatus />
      <Card>
        <CardHeader>
          <CardTitle>
            <h2>Roadmap</h2>
          </CardTitle>
          <CardDescription>Planned features. None of them is implemented yet.</CardDescription>
        </CardHeader>
        <CardContent>
          <ul className="divide-y">
            {plannedFeatures.map((feature) => (
              <li key={feature.name} className="flex items-start justify-between gap-4 py-3">
                <div>
                  <p className="font-medium">{feature.name}</p>
                  <p className="text-muted-foreground">{feature.detail}</p>
                </div>
                <Badge variant="outline">Planned</Badge>
              </li>
            ))}
          </ul>
        </CardContent>
      </Card>
    </div>
  )
}
