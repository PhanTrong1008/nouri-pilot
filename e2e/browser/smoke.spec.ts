import { expect, test } from '@playwright/test'

const healthUrl = '**/api/v1/health'

test('renders the shell and connects to the API', async ({ page }) => {
  await page.goto('/')

  // The brand is a home link; the route's title is the page's single h1.
  await expect(page.getByRole('link', { name: 'NouriPilot', exact: true })).toHaveAttribute(
    'href',
    '/',
  )
  await expect(
    page.getByRole('navigation', { name: 'Main' }).getByRole('link', { name: 'Food diary' }),
  ).toHaveAttribute('href', '/meals')
  await expect(
    page.getByText('Your personal guide to smarter nutrition and fitness.'),
  ).toBeVisible()
  const heading = page.getByRole('heading', { level: 1 })
  await expect(heading).toHaveCount(1)
  await expect(heading).toHaveText('Meals, macros and training in one place')

  const status = page.getByTestId('api-status')
  await expect(status).toHaveAttribute('data-state', 'connected')
  await expect(status).toContainText('nouri-pilot-api')
})

test('shows the failure and recovers through Retry', async ({ page }) => {
  // Simulated outage: the browser aborts the health request before it reaches the API.
  await page.route(healthUrl, (route) => route.abort())
  await page.goto('/')

  const status = page.getByTestId('api-status')
  const retry = status.getByRole('button', { name: 'Retry' })
  await expect(status).toHaveAttribute('data-state', 'error')
  await expect(status).toContainText('network_error')
  await expect(retry).toBeVisible()

  await page.unroute(healthUrl)
  await retry.click()
  await expect(status).toHaveAttribute('data-state', 'connected')
})

for (const path of ['/account', '/body', '/meals', '/overview']) {
  test(`sends a signed-out visitor from ${path} to sign-in`, async ({ page }) => {
    await page.goto(path)

    await expect(page).toHaveURL(/\/sign-in$/)
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Sign in')
  })
}

test('gives an unknown address a single not-found h1', async ({ page }) => {
  await page.goto('/no-such-page')

  const heading = page.getByRole('heading', { level: 1 })
  await expect(heading).toHaveCount(1)
  await expect(heading).toHaveText('Page not found')
  await expect(page).toHaveTitle('Page not found · NouriPilot')
})
