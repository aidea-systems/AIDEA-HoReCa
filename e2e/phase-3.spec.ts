import { expect, test, type Page } from '@playwright/test'

import { noHorizontalOverflow, shellReady, startAs, watch } from './helpers'

/**
 * Phase 3: the shared modules in cafe configuration, and the two screens only
 * AIDEA Cafe has. The demo data lives in memory, so a test that changes it
 * moves between screens with links, never with a reload.
 */

const CAFE_NAVIGATION = [
  'Today', 'Tasks and checklists', 'Maintenance', 'Customers', 'Marketing', 'Feedback', 'Menu', 'Recipes and costs',
  'Inventory', 'Procurement', 'Suppliers', 'Employees', 'Schedule', 'Analytics', 'Finance', 'Reports',
]

const mainLinks = (page: Page) => page.locator('[data-slot="sidebar"] nav[aria-label="Main"] a')
const sidebarLink = (page: Page, name: string) => page.locator('[data-slot="sidebar"]').getByRole('link', { name, exact: true })
const drawer = (page: Page) => page.locator('[data-slot="record-drawer"]')

/** A screen is populated when it has finished loading without an error and shows figures, rows or entries. */
async function expectPopulated(page: Page, title: string) {
  const main = page.locator('main')
  await expect(page.getByRole('heading', { level: 1, name: title, exact: true })).toBeVisible()
  await expect(main.locator('[data-slot="not-built-yet"]')).toHaveCount(0)
  await expect(main.locator('[data-slot="loading"]')).toHaveCount(0)
  await expect(main.locator('[data-slot="error-state"]')).toHaveCount(0)
  await expect(main.locator('[data-slot="kpi-card"][data-status="error"]')).toHaveCount(0)
  const content = main.locator('[data-slot="kpi-card"][data-status="ready"], [data-slot="data-table"] tbody tr, [data-slot="exception-list"] li, section[aria-label$="reports"] li')
  await expect(content.first()).toBeVisible()
}

test.describe('AIDEA Cafe for the Cafe Manager', () => {
  test.beforeEach(async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 })
    await startAs(page, 'cafe-manager')
  })

  test('every navigation item opens a populated screen', async ({ page }) => {
    test.slow()
    const problems = watch(page)
    await page.goto('/unit/mlin-centar')
    await shellReady(page)
    await expect(mainLinks(page)).toHaveText(CAFE_NAVIGATION)
    for (const label of CAFE_NAVIGATION) {
      await sidebarLink(page, label).click()
      await expectPopulated(page, label)
      await noHorizontalOverflow(page)
    }
    expect(problems).toEqual([])
  })

  test('Today: the trading day against the comparable day, with low stock and open tasks', async ({ page }) => {
    const problems = watch(page)
    // The demo clock is fixed to a Friday afternoon, so the cafe is trading whenever the test runs.
    await page.goto('/unit/mlin-centar?now=2026-12-04T15:30')
    const today = page.locator('[data-slot="cafe-today"]')
    await expect(today.locator('[data-slot="kpi-card"][data-status="ready"]')).toHaveCount(4)
    for (const label of ['Sales so far', 'Transactions', 'Average transaction value', 'Items sold']) await expect(today.getByRole('region', { name: label, exact: true })).toBeVisible()
    await expect(today.getByRole('region', { name: 'Sales so far', exact: true })).toContainText(/vs \w+day \d+ \w+, same hours/)
    // POS import freshness, and a definition behind every figure.
    await expect(page.locator('[data-slot="page-header"] [data-slot="freshness-chip"]')).toContainText('POS import')
    await today.getByRole('button', { name: 'About Average transaction value' }).click()
    await expect(page.locator('[data-slot="definition-popover"]')).toContainText('divided by the number of transactions')
    await page.keyboard.press('Escape')

    await expect(today.getByRole('region', { name: 'Sales by hour' }).locator('[data-slot="column-chart"]')).toBeVisible()
    await expect(today.getByRole('region', { name: 'Low stock' }).locator('li').first()).toBeVisible()
    await expect(today.getByRole('region', { name: 'Open tasks' }).locator('li').first()).toBeVisible()

    // A low-stock line opens the item in Inventory.
    await today.getByRole('region', { name: 'Low stock' }).getByRole('link').first().click()
    await expect(page).toHaveURL(/\/unit\/mlin-centar\/inventory\?record=/)
    await expect(drawer(page)).toContainText('On hand')
    expect(problems).toEqual([])
  })

  test('Menu: the catalogue with imported price, allergens and recipe link, and the product portfolio', async ({ page }) => {
    const problems = watch(page)
    await page.goto('/unit/mlin-centar/menu')
    const table = page.getByRole('table', { name: 'Product catalogue' })
    await expect(table.locator('tbody tr').first()).toBeVisible()
    for (const header of ['Product', 'Category', 'Price', 'Allergens', 'Recipe']) await expect(table.locator('thead')).toContainText(header)
    await expect(page.locator('[data-slot="page-header"] [data-slot="freshness-chip"]')).toContainText('POS import')

    // The recipe link of a product opens the recipe.
    await page.getByLabel('Search Product catalogue').fill('Cappuccino')
    const row = table.locator('tbody tr').first()
    await expect(row).toContainText('Cappuccino')
    await expect(row).toContainText('Milk')
    await row.getByRole('link').click()
    await expect(page).toHaveURL(/\/unit\/mlin-centar\/recipes\?record=/)
    await expect(drawer(page)).toContainText('Cappuccino')
    await page.keyboard.press('Escape')

    // The portfolio: the four corners of Cafe PRD 5.3, and the assumptions behind the placement.
    await sidebarLink(page, 'Menu').click()
    await page.getByRole('tab', { name: 'Product portfolio' }).click()
    await expect(page).toHaveURL('/unit/mlin-centar/menu?tab=portfolio')
    const portfolio = page.locator('[data-slot="portfolio"]')
    await expect(portfolio.locator('[data-slot="quadrant-chart"] svg circle').first()).toBeVisible()
    for (const corner of ['High volume / high margin', 'High volume / low margin', 'Low volume / high margin', 'Low volume / low margin']) await expect(portfolio).toContainText(corner)
    await expect(portfolio.locator('[data-slot="portfolio-assumptions"]')).toContainText('Margins are estimates')
    await noHorizontalOverflow(page)
    expect(problems).toEqual([])
  })

  test('approving a purchase order works end to end, up to the goods receipt', async ({ page }) => {
    const problems = watch(page)
    await page.goto('/unit/mlin-centar')
    await shellReady(page)
    await page.locator('[data-slot="notifications-trigger"]').click()
    await expect(page.getByRole('link', { name: /awaits approval/ })).toHaveCount(1)
    await page.getByRole('link', { name: /awaits approval/ }).click()
    await expect(page).toHaveURL(/\/unit\/mlin-centar\/procurement/)

    // Found by attribute: an open drawer hides the page behind it from the accessibility tree.
    const waiting = page.locator('[data-slot="kpi-card"][aria-label="Awaiting approval"]')
    await expect(waiting).toContainText('1 order')
    const orders = page.getByRole('table', { name: 'Purchase orders' })
    const row = orders.locator('tbody tr', { hasText: 'Kava Uvoz Adria' }).filter({ hasText: 'Awaiting approval' })
    await expect(row).toHaveCount(1)
    await row.click()

    const bar = drawer(page).locator('[data-slot="approval-bar"]')
    await expect(bar).toHaveAttribute('data-state', 'open')
    await bar.getByLabel('Comment').fill('Agreed with the supplier by phone.')
    await bar.getByRole('button', { name: 'Approve' }).click()
    await expect(bar).toHaveAttribute('data-state', 'decided')
    await expect(bar).toContainText('Approved')
    await expect(bar).toContainText('Filip Novak')
    await expect(bar).toContainText('Agreed with the supplier by phone.')
    await expect(waiting).toContainText('0 orders')

    // Approved goods can be received: the order closes and the stock is booked.
    await drawer(page).getByRole('tab', { name: 'Goods receipt' }).click()
    await drawer(page).getByRole('button', { name: 'Record goods receipt' }).click()
    await expect(page.getByText(/received and booked into stock/)).toBeVisible()
    await expect(drawer(page)).toContainText('Received by')
    await page.keyboard.press('Escape')
    await expect(orders.locator('tbody tr', { hasText: 'Awaiting approval' })).toHaveCount(0)

    // Nothing waits for this persona any more.
    await page.locator('[data-slot="notifications-trigger"]').click()
    await expect(page.getByRole('link', { name: /awaits approval/ })).toHaveCount(0)
    expect(problems).toEqual([])
  })

  test('the assistant offers the questions of the Cafe PRD and answers from the data of the cafe', async ({ page }) => {
    await page.goto('/unit/mlin-centar')
    await shellReady(page)
    await page.locator('[data-slot="assistant-trigger"]').click()
    const panel = page.locator('[data-slot="assistant-panel"]')
    await expect(panel.getByRole('button', { name: /\?$/ })).toHaveText([
      'Which location performed best last month?',
      'What were our top-selling products this week?',
      'Which products have declining sales?',
      'Which ingredients have the highest stock variance?',
    ])
    await panel.getByRole('button', { name: 'Which ingredients have the highest stock variance?' }).click()
    const answer = panel.locator('article')
    for (const part of ['Reporting period', 'Source figures', 'Completeness']) await expect(answer).toContainText(part)
    // An answered question makes room for the next one of the nine.
    await expect(panel.getByRole('button', { name: 'Which products have the lowest estimated margin?' })).toBeVisible()
    await answer.getByRole('link', { name: 'Open report' }).click()
    await expect(page).toHaveURL('/unit/mlin-centar/recipes?tab=consumption')
    await expect(page.getByRole('table', { name: 'Expected against actual consumption' })).toBeVisible()
  })
})

test('the Mlin Jarun milk variance is visible on Today, in Inventory and in Recipes', async ({ page }) => {
  const problems = watch(page)
  await page.setViewportSize({ width: 1440, height: 900 })
  await startAs(page, 'group-owner')
  await page.goto('/unit/mlin-jarun')

  // Today: among what needs attention, and it opens the stock item.
  const attention = page.getByRole('region', { name: 'Needs attention' })
  const finding = attention.getByRole('link', { name: /Unexplained whole milk variance of 7%/ })
  await expect(finding).toBeVisible()
  await finding.click()
  await expect(page).toHaveURL(/\/unit\/mlin-jarun\/inventory\?record=/)
  await expect(drawer(page)).toContainText(/Whole milk/)
  await page.keyboard.press('Escape')

  // Inventory: the figure, the stock list and the alerts.
  await expect(page.getByRole('region', { name: 'Unexplained variance', exact: true })).toContainText(/Largest: Whole milk/)
  await page.getByRole('combobox', { name: 'Status' }).click()
  await page.getByRole('option', { name: 'Variance at last count' }).click()
  const stock = page.getByRole('table', { name: 'Stock on hand' })
  await expect(stock.locator('tbody tr', { hasText: /Whole milk/ })).toContainText('7% of use missing')
  await page.getByRole('tab', { name: /Alerts/ }).click()
  await expect(page.getByRole('list', { name: 'Stock alerts' })).toContainText(/whole milk/i)

  // Recipes: used beyond what the recipes and the sales explain.
  await sidebarLink(page, 'Recipes and costs').click()
  await expect(page.getByRole('region', { name: 'Used beyond what was sold', exact: true })).toContainText(/Whole milk.*\+7\.\d%/)
  await page.getByRole('tab', { name: /Expected against actual/ }).click()
  const consumption = page.getByRole('table', { name: 'Expected against actual consumption' })
  await expect(consumption.locator('tbody tr').first()).toContainText(/Whole milk/)
  await expect(consumption.locator('tbody tr').first()).toContainText(/\+7\.\d%/)
  expect(problems).toEqual([])
})

test('the Lobby Bar of the hotel opens the same application, fully navigable', async ({ page }) => {
  test.slow()
  const problems = watch(page)
  await page.setViewportSize({ width: 1440, height: 900 })
  await startAs(page, 'hotel-gm')
  await page.goto('/unit/lobby-bar')
  await shellReady(page)
  await expect.poll(() => page.evaluate(() => document.documentElement.dataset.accent)).toBe('cafe')
  // The links of the bar itself: the sidebar also leads back to the hotel it belongs to.
  const labels = await page.locator('[data-slot="sidebar"] nav[aria-label="Main"] a[href^="/unit/lobby-bar"]').allTextContents()
  expect(labels).toEqual(expect.arrayContaining(['Today', 'Menu', 'Recipes and costs', 'Inventory', 'Procurement', 'Schedule', 'Analytics', 'Reports']))
  for (const label of labels) {
    await sidebarLink(page, label).click()
    await expectPopulated(page, label)
  }
  // It pours a short bar list besides the cafe menu.
  await sidebarLink(page, 'Menu').click()
  await page.getByRole('combobox', { name: 'Category' }).click()
  await expect(page.getByRole('option', { name: 'Bar', exact: true })).toBeVisible()
  expect(problems).toEqual([])
})

test.describe('on a phone, 390 px', () => {
  test.beforeEach(async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 })
    await startAs(page, 'cafe-manager')
  })

  test('recording a stock count works end to end: location, count, submit, variance', async ({ page }) => {
    const problems = watch(page)
    await page.goto('/unit/mlin-centar/inventory')
    await page.getByRole('link', { name: 'Count stock' }).click()
    await expect(page).toHaveURL('/unit/mlin-centar/inventory/count')
    const flow = page.locator('[data-slot="stock-count"]')
    await expect(flow).toHaveAttribute('data-step', '1')
    await expect(flow.getByRole('button', { name: /Stockroom.*Count everything/ })).toBeVisible()
    await noHorizontalOverflow(page)

    // One part of the stockroom, as a count is done on foot.
    await flow.getByText('Or count one part of it').locator('..').getByRole('button').first().click()
    await expect(flow).toHaveAttribute('data-step', '2')
    const sheet = flow.locator('[data-slot="checklist-run"]')
    const submit = sheet.getByRole('button', { name: 'Record count' })
    await expect(submit).toBeDisabled()
    const inputs = sheet.locator('input[type="number"]')
    await expect(inputs.first()).toBeVisible()
    expect((await inputs.first().boundingBox())?.height ?? 0).toBeGreaterThanOrEqual(44)
    await inputs.nth(0).fill('0')
    await inputs.nth(1).fill('3')
    await expect(sheet).toContainText('2 of')
    expect((await submit.boundingBox())?.height ?? 0).toBeGreaterThanOrEqual(44)
    await noHorizontalOverflow(page)
    await submit.click()

    await expect(flow).toHaveAttribute('data-step', '3')
    const result = flow.locator('[data-slot="count-result"]')
    await expect(result).toContainText('2 items counted by Filip Novak')
    await expect(result).toContainText('Missing at cost')
    await expect(result).toContainText('Variance')
    await expect(page.getByText('Count of 2 items recorded')).toBeVisible()
    await noHorizontalOverflow(page)

    // Back in Inventory the count is the latest one, and the books hold what was counted.
    await result.getByRole('link', { name: 'Back to inventory' }).click()
    await expect(page).toHaveURL('/unit/mlin-centar/inventory?tab=counts')
    await expect(page.getByRole('region', { name: 'Last count', exact: true })).toContainText('Filip Novak')
    const counts = page.getByRole('table', { name: 'Stock counts' })
    await counts.locator('tbody tr').first().click()
    await expect(drawer(page)).toContainText('Filip Novak')
    expect(problems).toEqual([])
  })

  test('the cafe screens hold at 390 px', async ({ page }) => {
    test.slow()
    for (const [path, slot] of [
      ['', 'cafe-today'],
      ['menu', 'cafe-menu'],
      ['menu?tab=portfolio', 'portfolio'],
      ['inventory', 'inventory'],
      ['recipes', 'recipes'],
      ['procurement', 'procurement'],
      ['procurement/suppliers', 'suppliers'],
      ['team', 'employees'],
      ['team/schedule', 'schedule'],
      ['tasks', 'tasks'],
      ['maintenance', 'maintenance'],
      ['guests', 'guests'],
      ['marketing', 'marketing'],
      ['feedback', 'feedback'],
      ['analytics', 'analytics'],
      ['finance', 'finance'],
      ['reports', 'reports'],
      ['reports/daily-sales', 'report'],
    ]) {
      await page.goto(`/unit/mlin-centar/${path}`)
      await expect(page.locator(`[data-slot="${slot}"]`).first()).toBeVisible()
      await expect(page.locator('main [data-slot="loading"]')).toHaveCount(0)
      await expect(page.locator('[data-slot="not-built-yet"]')).toHaveCount(0)
      await noHorizontalOverflow(page)
    }
  })
})

test('a role sees only its part of the cafe: the Financial Controller', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 })
  await startAs(page, 'financial-controller')
  await page.goto('/unit/mlin-centar')
  await expect(page).toHaveURL('/unit/mlin-centar/finance')
  await expectPopulated(page, 'Finance')
  await expect(mainLinks(page)).toHaveText(['Procurement', 'Suppliers', 'Analytics', 'Finance', 'Reports'])
  // Reports of operational and customer data are absent, not greyed.
  await sidebarLink(page, 'Reports').click()
  const catalogue = page.locator('[data-slot="reports"]')
  await expect(catalogue).toContainText('Daily sales')
  await expect(catalogue).toContainText('Supplier performance')
  await expect(catalogue).not.toContainText('Stock variance')
  await expect(catalogue).not.toContainText('Customer retention')
  // May approve, may not receive goods.
  await sidebarLink(page, 'Procurement').click()
  await page.getByRole('table', { name: 'Purchase orders' }).locator('tbody tr', { hasText: 'Awaiting approval' }).first().click()
  await expect(drawer(page).locator('[data-slot="approval-bar"]')).toHaveAttribute('data-state', 'open')
  await page.goto('/unit/mlin-centar/inventory')
  await expect(page.locator('[data-slot="no-access"]')).toBeVisible()
})
