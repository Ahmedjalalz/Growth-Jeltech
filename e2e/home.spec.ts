import { expect, test } from '@playwright/test'

test('dashboard loads with Amphibya branding and switches tabs', async ({ page }) => {
  await page.goto('/')

  await expect(page).toHaveTitle(/Amphibya/)
  await expect(page.getByText('Amphibya').first()).toBeVisible()
  await expect(page.getByRole('heading', { name: 'Paul Movers Auckland' })).toBeVisible()

  await page.getByRole('button', { name: /SEO Intelligence/i }).first().click()
  await expect(page.getByText('Search Visibility & Technical Health')).toBeVisible()

  // Settings page toggles sidebar modules dynamically
  await page.getByRole('button', { name: /Settings & Modules/i }).click()
  await expect(page.getByText('Modules & Organization Preferences')).toBeVisible()

  await page.getByRole('switch', { name: 'Toggle Bookings & Appointments' }).click()
  await expect(page.locator('aside').getByText('Bookings')).toBeVisible()

  // Forms Builder UI: add a date field and verify it appears in Live Preview
  await page.locator('aside').getByRole('button', { name: /Forms & Quotes/i }).click()
  await page.getByRole('button', { name: /Form Builder/i }).click()
  await page.getByPlaceholder('e.g. Pickup Date').fill('Inspection Date')
  await page.locator('form select').first().selectOption('date')
  await page.getByRole('button', { name: 'Add Field' }).click()
  await expect(page.getByText('Inspection Date')).toBeVisible()

  await page.getByRole('button', { name: /Live Preview/i }).click()
  await expect(page.getByText('Inspection Date')).toBeVisible()
})

test('public hosted form /f/demo and embed script render cleanly', async ({ page, request }) => {
  const embedRes = await request.get('/api/embed/forms.js')
  expect(embedRes.status()).toBe(200)
  expect(await embedRes.text()).toContain('amphibya-quote-widget')

  await page.goto('/f/demo')
  await expect(page.getByRole('heading', { name: 'Instant Move & Relocation Estimator' })).toBeVisible()
  await page.getByLabel(/Full Name/i).fill('Playwright User')
  await page.getByLabel(/Email Address/i).fill('pw@example.com')
  await page.getByLabel(/Property Size/i).selectOption('2-Bed Home')
  await page.getByRole('button', { name: /Submit Inquiry/i }).click()
  await expect(page.getByText('Submission Received')).toBeVisible()
})
