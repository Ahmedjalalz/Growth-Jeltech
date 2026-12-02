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
})
