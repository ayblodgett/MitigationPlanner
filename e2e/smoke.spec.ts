import { expect, test } from '@playwright/test'

test('app loads under the GitHub Pages base path', async ({ page }) => {
  await page.goto('./')
  await expect(page).toHaveTitle('FFXIV Mitigation Planner')
  await expect(page.getByRole('heading', { name: 'FFXIV Mitigation Planner' })).toBeVisible()
})
