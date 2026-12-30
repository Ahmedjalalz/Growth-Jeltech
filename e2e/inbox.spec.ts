import { expect, test } from '@playwright/test'

test('unified inbox supports search, filters, assignment, status, tags, and 24h template fallback', async ({
  page,
}) => {
  await page.goto('/')

  // Navigate to Unified Leads Inbox tab
  await page.locator('aside').getByRole('button', { name: /Leads Inbox|Unified Inbox|Inbox/i }).click()
  await expect(page.getByRole('heading', { name: 'Customer Conversations' })).toBeVisible()
  await expect(page.getByText('Demo / Mock Mode')).toBeVisible()

  // Search narrows conversation list
  const search = page.getByLabel('Search conversations')
  await search.fill('Marcus')
  await expect(page.getByRole('button', { name: /Marcus Sterling/i })).toBeVisible()
  await search.fill('')

  // Update status, assignee, and lead tags
  await page.getByLabel('Conversation status').selectOption('resolved')
  await expect(page.getByLabel('Conversation status')).toHaveValue('resolved')

  await page.getByLabel('Assign conversation').selectOption('demo-user-me')
  await expect(page.getByLabel('Assign conversation')).toHaveValue('demo-user-me')

  await page.getByLabel('Add lead tag').fill('vip-client')
  await page.getByLabel('Save lead tag').click()
  await expect(page.getByLabel('Remove tag vip-client')).toBeVisible()

  await page.getByLabel('Remove tag vip-client').click()
  await expect(page.getByLabel('Remove tag vip-client')).toHaveCount(0)

  // Suggest-only AI draft & estimated lead score (does not auto-send)
  await page.getByRole('button', { name: /AI Draft & Score/i }).click()
  await expect(page.getByText(/\(est\.\)/i).first()).toBeVisible()
  await page.getByRole('button', { name: /^Use Draft$/i }).click()
  const replyInput = page.getByPlaceholder(/Reply to/i)
  await expect(replyInput).not.toHaveValue('')

  // Send a free-form reply on open thread (human explicitly clicks Send)
  await replyInput.fill('Yes, we have availability this weekend!')
  await page.getByRole('button', { name: /^Send$/i }).click()
  await expect(
    page.getByRole('region', { name: 'Conversation thread' }).getByText('Yes, we have availability this weekend!')
  ).toBeVisible()

  // Switch to unified Contact Timeline and link a form submission by email
  await page.getByRole('button', { name: /^Timeline$/i }).click()
  await expect(page.getByText('Link Contact Across Modules')).toBeVisible()
  await page.getByLabel('Contact email for linking').fill('cameron.bell@gmail.com')
  await page.getByRole('button', { name: /Save & Match/i }).click()
  await expect(page.getByText(/Form Submission · Instant Move & Relocation Estimator/i)).toBeVisible()
  await expect(page.getByText(/Matched by email/i)).toBeVisible()

  // Switch back to Chat and test >24h expired WhatsApp template fallback
  await page.getByRole('button', { name: /^Chat$/i }).click()
  await page.getByRole('group', { name: 'Filter by channel' }).getByRole('button', { name: 'WhatsApp' }).click()
  await page.getByRole('button', { name: /Bilal Ahmed \(Mock\)/i }).click()
  await expect(page.getByText('Template Required (>24h)')).toBeVisible()
  await expect(page.getByText(/24-hour WhatsApp reply window is closed/i)).toBeVisible()

  await page.getByLabel('Template variable 1').fill('Bilal')
  await page.getByLabel('Template variable 2').fill('Q-1052')
  await page.getByRole('button', { name: /Send Template/i }).click()
  await expect(page.getByText('Template message sent.').or(page.getByText('Template reply sent (demo mode).'))).toBeVisible()
})
