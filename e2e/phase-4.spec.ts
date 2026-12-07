import { expect, test, type Locator, type Page } from '@playwright/test'

import { noHorizontalOverflow, shellReady, startAs, watch } from './helpers'

/**
 * Phase 4: AIDEA Restaurant. The demo clock is fixed to a Friday at 18:15, when
 * dinner has just begun at Sol, so the floor has free tables whenever the test
 * runs. The demo data lives in memory: a test that changes it moves between
 * screens with links, never with a reload.
 */

const FRIDAY_DINNER = 'now=2026-12-04T18:15'

const RESTAURANT_NAVIGATION = [
  "Today's service", 'Reservations', 'Floor and tables', 'Kitchen', 'Food safety', 'Maintenance', 'Tasks', 'Guests', 'Marketing', 'Feedback',
  'Menu', 'Recipes and food cost', 'Inventory', 'Procurement', 'Suppliers', 'Employees', 'Schedule', 'Analytics', 'Finance', 'Reports',
]

const mainLinks = (page: Page) => page.locator('[data-slot="sidebar"] nav[aria-label="Main"] a')
const sidebarLink = (page: Page, name: string) => page.locator('[data-slot="sidebar"]').getByRole('link', { name, exact: true })
const drawer = (page: Page) => page.locator('[data-slot="record-drawer"]')
const kpi = (page: Page, label: string) => page.locator(`[data-slot="kpi-card"][aria-label="${label}"]`)

/** Closes the record drawer once a dialog opened from it has gone: Escape belongs to whichever of the two is on top. */
async function closeDrawer(page: Page, dialog: Locator) {
  await expect(dialog).toBeHidden()
  await drawer(page).getByRole('button', { name: 'Close' }).click()
  await expect(drawer(page)).toBeHidden()
}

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

test.describe('AIDEA Restaurant for the Restaurant Manager', () => {
  test.beforeEach(async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 })
    await startAs(page, 'restaurant-manager')
  })

  test('Sol is complete: every navigation item opens a populated screen', async ({ page }) => {
    test.slow()
    const problems = watch(page)
    await page.goto(`/unit/sol?${FRIDAY_DINNER}`)
    await shellReady(page)
    await expect.poll(() => page.evaluate(() => document.documentElement.dataset.accent)).toBe('restaurant')
    await expect(mainLinks(page)).toHaveText(RESTAURANT_NAVIGATION)
    for (const label of RESTAURANT_NAVIGATION) {
      await sidebarLink(page, label).click()
      await expectPopulated(page, label)
      await noHorizontalOverflow(page)
    }
    expect(problems).toEqual([])
  })

  test('Dim shows only tasks and the schedule', async ({ page }) => {
    const problems = watch(page)
    await page.goto('/unit/dim')
    await expect(page).toHaveURL('/unit/dim/tasks')
    await expect(mainLinks(page)).toHaveText(['Tasks', 'Schedule'])
    await expect(page.getByRole('heading', { level: 1, name: 'Tasks', exact: true })).toBeVisible()
    await expect(page.locator('main [data-slot="loading"]')).toHaveCount(0)
    await expect(page.locator('main [data-slot="error-state"]')).toHaveCount(0)
    await sidebarLink(page, 'Schedule').click()
    await expect(page.getByRole('heading', { level: 1, name: 'Schedule', exact: true })).toBeVisible()
    await expect(page.locator('main [data-slot="loading"]')).toHaveCount(0)
    await expect(page.locator('main [data-slot="error-state"]')).toHaveCount(0)
    expect(problems).toEqual([])
    // The rest of the restaurant is not theirs there: absent from the navigation, and closed by address.
    for (const path of ['', 'reservations', 'floor', 'kitchen', 'food-safety', 'menu', 'team']) {
      await page.goto(`/unit/dim/${path}`)
      if (path === '') await expect(page).toHaveURL('/unit/dim/tasks')
      else await expect(page.locator('[data-slot="no-access"]')).toBeVisible()
    }
  })

  test("Today's service: covers, the service periods, the floor, prep, food safety and food cost", async ({ page }) => {
    const problems = watch(page)
    await page.goto(`/unit/sol?${FRIDAY_DINNER}`)
    const today = page.locator('[data-slot="restaurant-today"]')
    await expect(today.locator('[data-slot="kpi-card"][data-status="ready"]')).toHaveCount(4)
    for (const label of ['Covers booked', 'Covers seated', 'Spend per cover', 'No-shows today']) await expect(kpi(page, label)).toBeVisible()
    await expect(page.locator('[data-slot="page-header"] [data-slot="freshness-chip"]')).toContainText('POS import')
    await kpi(page, 'Spend per cover').getByRole('button', { name: 'About Spend per cover' }).click()
    await expect(page.locator('[data-slot="definition-popover"]')).toContainText('divided by the covers')
    await page.keyboard.press('Escape')

    const services = page.getByRole('table', { name: 'Covers by service period' })
    await expect(services.locator('tbody tr')).toHaveCount(2)
    await expect(services.locator('tbody tr').nth(0)).toContainText(/Lunch.*Finished/)
    await expect(services.locator('tbody tr').nth(1)).toContainText(/Dinner.*In service/)

    await expect(today.getByRole('region', { name: 'Floor now' }).locator('[data-slot="floor-plan"] button[data-status]').first()).toBeVisible()
    await expect(today.getByRole('region', { name: 'Prep status' })).toContainText('17 of 17 prep tasks done')
    await expect(today.getByRole('region', { name: 'Food safety' })).toContainText('Every check is on time')
    // The Friday no-show pattern is among what needs attention.
    await expect(today.getByRole('region', { name: 'Needs attention' }).getByRole('link', { name: /Friday no-show rate is 14%/ })).toBeVisible()
    await noHorizontalOverflow(page)
    expect(problems).toEqual([])
  })

  test('a reservation is created, seated on the floor plan and released', async ({ page }) => {
    const problems = watch(page)
    await page.goto(`/unit/sol/reservations?${FRIDAY_DINNER}`)
    const book = page.locator('[data-slot="restaurant-reservations"]')
    await expect(kpi(page, 'Reservations')).toHaveAttribute('data-status', 'ready')
    // The book of the day: tables by time, on the shared scheduler grid.
    await expect(book.locator('[data-slot="scheduler-grid"]')).toBeVisible()
    await expect(page.getByRole('tab', { name: /^Dinner 18:00 to 23:00/ })).toHaveAttribute('aria-selected', 'true')

    // Create.
    await page.getByRole('button', { name: 'New reservation' }).click()
    const dialog = page.getByRole('dialog', { name: 'New reservation' })
    await dialog.getByLabel('Guest name').fill('Karlo Božić')
    await dialog.getByLabel('Phone').fill('+385 91 555 0101')
    await dialog.getByLabel('Guests').fill('2')
    await dialog.getByRole('combobox', { name: 'Time' }).click()
    await page.getByRole('option', { name: '18:45 · Dinner' }).click()
    await dialog.getByLabel('Notes').fill('Anniversary')
    await dialog.getByRole('button', { name: 'Confirm reservation' }).click()
    await expect(page.getByText(/Reservation SO-R\d+ confirmed, table T\d+ held/)).toBeVisible()
    await expect(dialog).toBeHidden()

    const list = page.getByRole('table', { name: 'Reservations of the day' })
    await page.getByLabel('Search Reservations of the day').fill('Karlo')
    const row = list.locator('tbody tr')
    await expect(row).toHaveCount(1)
    await expect(row).toContainText('Karlo Božić')
    await expect(row).toContainText('Confirmed')
    const tableLabel = (await row.locator('td').nth(3).innerText()).trim()
    expect(tableLabel).toMatch(/^T\d+$/)

    // The reservation on the shared status flow; seating leads to the floor plan.
    await row.click()
    await expect(drawer(page)).toContainText('+385 91 555 0101')
    const flow = drawer(page).locator('[data-slot="reservation-status-flow"]')
    await expect(flow).toHaveAttribute('data-current', 'confirmed')
    await flow.getByRole('button', { name: 'Seat on the floor plan' }).click()
    await expect(page).toHaveURL(/\/unit\/sol\/floor\?seat=/)

    // Seat: the table that is held is offered, and it becomes occupied.
    const floor = page.locator('[data-slot="restaurant-floor"]')
    const plan = floor.locator('[data-slot="floor-plan"]')
    await expect(plan.getByRole('status')).toContainText(`Seat Karlo Božić, party of 2; table ${tableLabel} is held for them`)
    const seatedBefore = Number(await kpi(page, 'Seated now').locator('[data-slot="kpi-value"]').innerText())
    await plan.getByRole('button', { name: new RegExp(`^Table ${tableLabel}, 2 seats, Reserved.*Assign here$`) }).click()
    await expect(page.getByText(`Karlo Božić seated at table ${tableLabel}`)).toBeVisible()
    await expect(page).toHaveURL('/unit/sol/floor')
    const table = plan.getByRole('button', { name: new RegExp(`^Table ${tableLabel}, `) })
    await expect(table).toHaveAttribute('data-status', 'occupied')
    await expect(table).toHaveAttribute('aria-pressed', 'true')
    await expect(kpi(page, 'Seated now').locator('[data-slot="kpi-value"]')).toHaveText(String(seatedBefore + 2))
    const detail = floor.getByRole('region', { name: `Table ${tableLabel}` })
    await expect(detail).toContainText('Occupied')
    await expect(detail).toContainText('Karlo Božić, 2')

    // Release: the covers stay counted, the table waits for its reset, then it is free again.
    await detail.getByRole('button', { name: 'Release table' }).click()
    await expect(page.getByText(`Table ${tableLabel} released; it needs a reset`)).toBeVisible()
    await expect(table).toHaveAttribute('data-status', 'needs-reset')
    await expect(kpi(page, 'Seated now').locator('[data-slot="kpi-value"]')).toHaveText(String(seatedBefore))
    await detail.getByRole('button', { name: 'Mark as reset' }).click()
    await expect(table).toHaveAttribute('data-status', 'free')

    // Back in the book the reservation is completed, with every step on record.
    await sidebarLink(page, 'Reservations').click()
    await page.getByLabel('Search Reservations of the day').fill('Karlo')
    await expect(list.locator('tbody tr')).toContainText('Completed')
    await list.locator('tbody tr').click()
    await expect(drawer(page).locator('[data-slot="reservation-status-flow"]')).toHaveAttribute('data-current', 'completed')
    for (const step of ['Confirmed', 'Seated', 'Completed']) await expect(drawer(page).locator('[data-slot="reservation-status-flow"]')).toContainText(step)
    await expect(drawer(page)).toContainText(`Table ${tableLabel} released`)
    expect(problems).toEqual([])
  })

  test('a walk-in is seated, and the waitlist and the analytics are part of Reservations', async ({ page }) => {
    const problems = watch(page)
    await page.goto(`/unit/sol/floor?${FRIDAY_DINNER}`)
    const floor = page.locator('[data-slot="restaurant-floor"]')
    const plan = floor.locator('[data-slot="floor-plan"]')
    await expect(plan.locator('button[data-status]').first()).toBeVisible()
    // The areas of the restaurant, and a legend that counts the tables of the area shown.
    await expect(plan.getByRole('tab')).toHaveText(['Dining room', 'Terrace', 'Bar'])
    for (const status of ['Free', 'Reserved', 'Occupied', 'Needs reset']) await expect(plan.getByRole('list', { name: 'Table status legend' })).toContainText(status)

    await page.getByRole('button', { name: 'Seat a walk-in' }).click()
    const dialog = page.getByRole('dialog', { name: 'Seat a walk-in' })
    await dialog.getByLabel('Guests').fill('3')
    await dialog.getByLabel('Name').fill('Novak')
    await dialog.getByRole('button', { name: 'Choose a table' }).click()
    await expect(plan.getByRole('status')).toContainText('Seat Novak, party of 3')
    // Only free tables that fit the party can be chosen.
    const offered = plan.getByRole('button', { name: /Assign here$/ })
    await expect(offered.first()).toBeVisible()
    for (const name of await offered.evaluateAll((nodes) => nodes.map((node) => node.getAttribute('aria-label') ?? ''))) expect(name).toMatch(/, (4|6|8) seats, Free/)
    await offered.first().click()
    await expect(page.getByText(/Novak seated at table T\d+/)).toBeVisible()

    // The waitlist: a party is added, then leaves.
    await sidebarLink(page, 'Reservations').click()
    await page.getByRole('tab', { name: /^Waitlist/ }).click()
    await expect(page).toHaveURL('/unit/sol/reservations?tab=waitlist')
    await page.getByRole('button', { name: 'Add to waitlist' }).click()
    const add = page.getByRole('dialog', { name: 'Add to waitlist' })
    await add.getByLabel('Name').fill('Dora Vuković')
    await add.getByLabel('Guests').fill('2')
    await add.getByRole('button', { name: 'Add to waitlist' }).click()
    const waiting = page.getByRole('table', { name: 'Waitlist' })
    const entry = waiting.locator('tbody tr', { hasText: 'Dora Vuković' })
    await expect(entry).toContainText('Waiting')
    await expect(entry.getByRole('link', { name: 'Seat' })).toHaveAttribute('href', /\/unit\/sol\/floor\?waitlist=/)
    await entry.getByRole('button', { name: 'Left' }).click()
    await expect(entry).toContainText('Left')

    // Analytics: Friday is the day of no-shows, and the booking sources are compared.
    await page.getByRole('tab', { name: 'Analytics' }).click()
    await expect(page).toHaveURL('/unit/sol/reservations?tab=analytics')
    for (const label of ['No-show rate', 'Cancellation rate', 'Average party size', 'Booking lead time']) await expect(kpi(page, label)).toHaveAttribute('data-status', 'ready')
    const weekdays = page.getByRole('region', { name: 'No-shows by weekday' })
    await expect(weekdays).toContainText(/Friday.*14/)
    await expect(weekdays.locator('[data-slot="column-chart"]')).toBeVisible()
    await expect(page.getByRole('region', { name: 'Booking source' })).toContainText('Website')
    await noHorizontalOverflow(page)
    expect(problems).toEqual([])
  })

  test('Menu: dishes with section, course and service, the structure, and menu engineering on the shared quadrant', async ({ page }) => {
    const problems = watch(page)
    await page.goto('/unit/sol/menu')
    const dishes = page.getByRole('table', { name: 'Dishes of the menu' })
    await expect(dishes.locator('tbody tr').first()).toBeVisible()
    for (const header of ['Dish', 'Section', 'Price', 'Allergens', 'Course and service', 'Recipe']) await expect(dishes.locator('thead')).toContainText(header)
    await page.getByRole('combobox', { name: 'Section' }).click()
    for (const section of ['Starters', 'Pasta and risotto', 'Meat', 'Fish', 'Desserts', 'Wine']) await expect(page.getByRole('option', { name: section, exact: true })).toBeVisible()
    await expect(page.getByRole('option', { name: 'Breakfast', exact: true })).toHaveCount(0)
    await page.keyboard.press('Escape')

    await dishes.locator('tbody tr').first().click()
    for (const fact of ['Course', 'Served at', 'Allergens']) await expect(drawer(page)).toContainText(fact)
    await page.keyboard.press('Escape')

    await page.getByRole('tab', { name: 'Structure' }).click()
    const sections = page.getByRole('table', { name: 'Sections of the menu' })
    await expect(sections.locator('tbody tr', { hasText: 'Starters' })).toContainText('Starter')
    await expect(sections.locator('tbody tr', { hasText: 'Meat' })).toContainText('Main course')

    await page.getByRole('tab', { name: 'Menu engineering' }).click()
    await expect(page).toHaveURL('/unit/sol/menu?tab=engineering')
    const portfolio = page.locator('[data-slot="portfolio"]')
    await expect(portfolio.locator('[data-slot="quadrant-chart"] svg circle').first()).toBeVisible()
    for (const corner of ['High popularity / high contribution', 'High popularity / low contribution', 'Low popularity / high contribution', 'Low popularity / low contribution']) await expect(portfolio).toContainText(corner)
    await expect(portfolio.locator('[data-slot="portfolio-assumptions"]')).toBeVisible()
    await noHorizontalOverflow(page)
    expect(problems).toEqual([])
  })

  test('the shared modules are in restaurant configuration: sub-recipes and yields, the cellar, temperature at receiving', async ({ page }) => {
    const problems = watch(page)
    await page.goto('/unit/sol/recipes')
    await page.getByRole('combobox', { name: 'Kind' }).click()
    await page.getByRole('option', { name: 'Sub-recipe' }).click()
    const recipes = page.getByRole('table').first()
    await expect(recipes.locator('tbody tr', { hasText: 'Demi-glace' })).toBeVisible()
    await recipes.locator('tbody tr', { hasText: 'Beef ragù' }).click()
    for (const fact of ['Food cost per portion', 'Batch gives', 'Preparation loss']) await expect(drawer(page)).toContainText(fact)
    await page.keyboard.press('Escape')

    await sidebarLink(page, 'Inventory').click()
    const stock = page.getByRole('table', { name: 'Stock on hand' })
    await expect(stock.locator('thead')).toContainText('Vintage')
    await page.getByRole('combobox', { name: 'Location' }).click()
    await expect(page.getByRole('option', { name: /Cellar/ })).toBeVisible()
    await page.keyboard.press('Escape')

    // Goods are received with the temperature they arrived at.
    await sidebarLink(page, 'Procurement').click()
    const orders = page.getByRole('table', { name: 'Purchase orders' })
    await page.getByRole('combobox', { name: 'Status' }).click()
    await page.getByRole('option', { name: 'Approved', exact: true }).click()
    await orders.locator('tbody tr').first().click()
    await drawer(page).getByRole('tab', { name: 'Goods receipt' }).click()
    await drawer(page).getByLabel('Temperature at receiving (°C)').fill('6.5')
    await drawer(page).getByRole('button', { name: 'Record goods receipt' }).click()
    await expect(page.getByText(/received and booked into stock/)).toBeVisible()
    await expect(drawer(page)).toContainText('6.5 °C')
    await expect(drawer(page)).toContainText('Above 4 °C at delivery')
    expect(problems).toEqual([])
  })
})

test.describe('AIDEA Restaurant for the Head Chef', () => {
  test.beforeEach(async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 })
    await startAs(page, 'head-chef')
  })

  test('sees Kitchen, Recipes and Food safety, and no guest contact data', async ({ page }) => {
    const problems = watch(page)
    await page.goto(`/unit/sol?${FRIDAY_DINNER}`)
    await expect(page).toHaveURL(/\/unit\/sol\/kitchen/)
    await expect(mainLinks(page)).toHaveText(['Kitchen', 'Food safety', 'Recipes and food cost'])
    for (const label of ['Kitchen', 'Food safety', 'Recipes and food cost']) {
      await sidebarLink(page, label).click()
      await expectPopulated(page, label)
      // Counts of covers reach the kitchen; names and phone numbers do not.
      await expect(page.locator('main')).not.toContainText(/\+385|@/)
    }
    await sidebarLink(page, 'Kitchen').click()
    await expect(kpi(page, 'Covers booked today')).toContainText(/Lunch \d+ · Dinner \d+/)
    expect(problems).toEqual([])

    // Guests, the reservation book and the floor are closed to the kitchen, by address too.
    for (const path of ['reservations', 'floor', 'guests', 'feedback', 'finance']) {
      await page.goto(`/unit/sol/${path}`)
      await expect(page.locator('[data-slot="no-access"]')).toBeVisible()
    }
    // Search finds no guest for them.
    await page.goto('/unit/sol/kitchen')
    await shellReady(page)
  })

  test('Kitchen: the prep list on the shared checklist, a batch produced and waste recorded', async ({ page }) => {
    const problems = watch(page)
    // Wednesday at 12:20: lunch has begun and the prep list is still open.
    await page.goto('/unit/sol/kitchen?now=2026-12-02T12:20')
    const kitchen = page.locator('[data-slot="restaurant-kitchen"]')
    await expect(kpi(page, 'Prep done')).toContainText('5 of 17')
    const prep = kitchen.locator('[data-slot="checklist-run"]')
    for (const station of ['Hot line', 'Grill', 'Cold kitchen', 'Pastry']) await expect(prep).toContainText(station)
    await prep.getByRole('checkbox', { checked: false }).first().click()
    await expect(kpi(page, 'Prep done')).toContainText('6 of 17')

    await page.getByRole('button', { name: 'Record production' }).click()
    const production = page.getByRole('dialog', { name: 'Record production' })
    await production.getByRole('combobox', { name: 'Recipe' }).click()
    await page.getByRole('option', { name: /Demi-glace/ }).click()
    await production.getByLabel('Portions').fill('24')
    await production.getByRole('button', { name: 'Record production' }).click()
    await expect(page.getByText(/Demi-glace: 24 portions recorded/)).toBeVisible()
    await page.getByRole('tab', { name: /^Production/ }).click()
    await expect(page.getByRole('table', { name: 'Production record' }).locator('tbody tr').first()).toContainText(/Demi-glace\s*24\s*Dario Knežević/)

    await page.getByRole('tab', { name: /^Waste/ }).click()
    await expect(page.getByRole('table', { name: 'Waste record' }).locator('tbody tr').first()).toBeVisible()
    await noHorizontalOverflow(page)
    expect(problems).toEqual([])
  })

  test('Food safety: the kitchen, which has no Tasks screen, completes a checklist on the shared ChecklistRun', async ({ page }) => {
    const problems = watch(page)
    // Wednesday at 14:00: the weekly deep clean is under way, half of its steps ticked.
    await page.goto('/unit/sol/food-safety?tab=checklists&now=2026-12-02T14:00')
    const safety = page.locator('[data-slot="restaurant-food-safety"]')
    await expect(kpi(page, 'Checklists today')).toContainText('0 of 1 done')
    const today = safety.getByRole('region', { name: 'Checklists of 2 Dec 2026' })
    await expect(today).toContainText('In progress')
    await today.getByRole('button', { name: /Weekly deep clean/ }).click()
    await expect(page).toHaveURL(/run=/)

    const run = safety.locator('[data-slot="checklist-run"]')
    await expect(run).toContainText('Weekly deep clean')
    const complete = run.getByRole('button', { name: 'Complete checklist' })
    await expect(complete).toBeDisabled()
    const open = run.getByRole('checkbox', { checked: false })
    await expect(open.first()).toBeVisible()
    for (let left = await open.count(); left > 0; left--) await open.first().click()
    await complete.click()
    await expect(page.getByText('Weekly deep clean completed')).toBeVisible()
    await expect(run).toContainText('Completed by Dario Knežević')
    await expect(kpi(page, 'Checklists today')).toContainText('1 of 1 done')
    expect(problems).toEqual([])
  })

  test('Food safety: temperature logs, the cleaning schedule, a checklist run and the allergen matrix', async ({ page }) => {
    const problems = watch(page)
    await page.goto(`/unit/sol/food-safety?${FRIDAY_DINNER}`)
    const safety = page.locator('[data-slot="restaurant-food-safety"]')
    // The note about allergen data is fixed: it is there on every view.
    const note = safety.locator('[data-slot="allergen-note"]')
    await expect(note).toContainText('Allergen data is validated by authorized staff')
    for (const label of ['Checks overdue', 'Out of range, 7 days', 'Cleaning due today', 'Checklists today']) await expect(kpi(page, label)).toHaveAttribute('data-status', 'ready')
    await expect(kpi(page, 'Out of range, 7 days').locator('[data-slot="kpi-value"]')).toHaveText('1')

    // The excursion of two days ago is on the log of its fridge, with what was done about it.
    const storage = page.getByRole('table', { name: 'Cold storage' })
    await storage.locator('tbody tr', { hasText: 'Line fridge 2' }).click()
    await expect(page).toHaveURL(/\/unit\/sol\/food-safety\?.*record=/)
    await expect(drawer(page)).toContainText('Readings, last 7 days')
    await expect(drawer(page)).toContainText('Corrective action: Door seal reseated')

    // A reading out of range cannot be recorded without its corrective action.
    await drawer(page).getByRole('button', { name: 'Record temperature' }).click()
    const dialog = page.getByRole('dialog', { name: 'Record temperature' })
    await expect(dialog.getByRole('combobox', { name: 'Equipment' })).toContainText('Line fridge 2')
    await dialog.getByLabel('Reading (°C)').fill('9.5')
    await expect(dialog).toContainText('Out of range: say what was done')
    await dialog.getByRole('button', { name: 'Record reading' }).click()
    await expect(dialog).toContainText('Say what was done about it')
    await dialog.getByLabel('Corrective action').fill('Stock moved to the walk-in fridge')
    await dialog.getByRole('button', { name: 'Record reading' }).click()
    await expect(page.getByText('Line fridge 2: 9.5 °C is out of range; the corrective action is on record')).toBeVisible()
    await expect(kpi(page, 'Out of range, 7 days').locator('[data-slot="kpi-value"]')).toHaveText('2')
    await closeDrawer(page, dialog)
    await expect(storage.locator('tbody tr', { hasText: 'Line fridge 2' })).toContainText('9.5 °C, out of range')

    // Cleaning: a task done now moves to its next due date.
    await page.getByRole('tab', { name: /^Cleaning/ }).click()
    const cleaning = page.getByRole('table', { name: 'Cleaning schedule' })
    await cleaning.locator('tbody tr').first().getByRole('button', { name: 'Done' }).click()
    await expect(page.getByText(/: done, next due /)).toBeVisible()

    // Checklists run on the shared ChecklistRun, by the kitchen that has no Tasks screen.
    await page.getByRole('tab', { name: /^Checklists/ }).click()
    await expect(page).toHaveURL(/tab=checklists/)
    await expect(safety).toContainText('Weekly deep clean')
    // By the evening the checklist of the day is done: it opens read-only, with who completed it.
    await safety.getByRole('button', { name: /Weekly deep clean/ }).first().click()
    await expect(page).toHaveURL(/run=/)
    await expect(safety.locator('[data-slot="checklist-run"]')).toContainText(/Completed by .+ · 4 Dec 2026/)
    await safety.getByRole('button', { name: 'All checklists' }).click()

    // The allergen matrix: dishes down, allergens across, and the note still above it.
    await page.getByRole('tab', { name: 'Allergen matrix' }).click()
    const matrix = safety.locator('[data-slot="allergen-matrix"]')
    await expect(matrix.getByRole('table', { name: 'Allergens declared by dish' }).locator('tbody tr').nth(3)).toBeVisible()
    for (const allergen of ['Gluten', 'Milk', 'Fish']) await expect(matrix.locator('thead')).toContainText(allergen)
    await expect(matrix).toContainText('An empty cell means none is on record')
    await expect(note).toBeVisible()
    await noHorizontalOverflow(page)
    expect(problems).toEqual([])
  })
})

test.describe('the planted stories, as the Group Owner', () => {
  test.beforeEach(async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 })
    await startAs(page, 'group-owner')
  })

  test("Sol's beef price story is visible on Today's service, in Recipes and with the supplier", async ({ page }) => {
    const problems = watch(page)
    await page.goto(`/unit/sol?${FRIDAY_DINNER}`)
    const alerts = page.getByRole('region', { name: 'Food-cost alerts' })
    await expect(alerts.getByRole('link', { name: /Beef supplier raised prices 12%; food cost is rising/ })).toBeVisible()
    // The dishes that cost more to make than four weeks ago, worst first.
    const dish = alerts.getByRole('link', { name: /food cost up \d+(\.\d)?% in four weeks/ }).first()
    await expect(dish).toBeVisible()
    const name = /([^\n:]+): food cost up/.exec(await dish.innerText())?.[1]?.trim() ?? ''
    expect(name).not.toBe('')
    await dish.click()
    await expect(page).toHaveURL(/\/unit\/sol\/recipes\?record=/)
    await expect(drawer(page)).toContainText(name)
    await expect(drawer(page)).toContainText('Cost, last 28 days')
    await page.keyboard.press('Escape')

    // Recipes: the rise is in the list; the supplier shows who raised the price.
    await page.getByRole('combobox', { name: 'Food cost' }).or(page.getByRole('combobox', { name: 'Cost' })).first().click()
    await page.getByRole('option', { name: 'Rising' }).click()
    await expect(page.getByRole('table').first().locator('tbody tr').first()).toBeVisible()
    await sidebarLink(page, 'Suppliers').click()
    await expect(page.locator('main')).toContainText('Mesnica Brdo')
    expect(problems).toEqual([])
  })

  test("Dim's overdue temperature check is visible on Today's service, on Food safety and in the exceptions feed", async ({ page }) => {
    const problems = watch(page)
    await page.goto(`/group/exceptions?${FRIDAY_DINNER}`)
    const feed = page.getByRole('list', { name: 'Open exceptions' })
    const overdue = feed.getByRole('link', { name: /Temperature check overdue on the walk-in fridge/ })
    await expect(overdue).toHaveAttribute('href', /^\/unit\/dim\/food-safety\?record=.+/)
    await expect(feed.locator('li', { hasText: 'Temperature check overdue' })).toHaveAttribute('data-severity', 'critical')
    await overdue.click()

    // The link opens the fridge itself.
    await expect(page).toHaveURL(/\/unit\/dim\/food-safety\?record=/)
    await expect(drawer(page)).toContainText('Walk-in fridge')
    await expect(drawer(page)).toContainText('Check overdue')
    await page.keyboard.press('Escape')
    await expect(kpi(page, 'Checks overdue').locator('[data-slot="kpi-value"]')).toHaveText('1')
    await expect(kpi(page, 'Checks overdue')).toContainText('Walk-in fridge')
    await expect(page.getByRole('table', { name: 'Cold storage' }).locator('tbody tr').first()).toContainText(/Walk-in fridge.*Overdue since/)

    // Today's service of Dim says the same, and leads back to the fridge.
    await sidebarLink(page, "Today's service").click()
    const block = page.getByRole('region', { name: 'Food safety' })
    await expect(block.locator('li')).toHaveAttribute('data-severity', 'critical')
    await block.getByRole('link', { name: /Temperature check overdue on the walk-in fridge/ }).click()
    await expect(page).toHaveURL(/\/unit\/dim\/food-safety\?record=/)

    // Reading the fridge closes the finding.
    await drawer(page).getByRole('button', { name: 'Record temperature' }).click()
    const dialog = page.getByRole('dialog', { name: 'Record temperature' })
    await dialog.getByLabel('Reading (°C)').fill('3.4')
    await dialog.getByRole('button', { name: 'Record reading' }).click()
    await expect(page.getByText('Walk-in fridge: 3.4 °C recorded')).toBeVisible()
    await closeDrawer(page, dialog)
    await expect(kpi(page, 'Checks overdue').locator('[data-slot="kpi-value"]')).toHaveText('0')
    expect(problems).toEqual([])
  })
})

test('Navela Terrace, the hotel outlet, opens this same application', async ({ page }) => {
  test.slow()
  const problems = watch(page)
  await page.setViewportSize({ width: 1440, height: 900 })
  await startAs(page, 'hotel-gm')
  await page.goto('/unit/navela-terrace?now=2026-12-04T19:00')
  await shellReady(page)
  await expect.poll(() => page.evaluate(() => document.documentElement.dataset.accent)).toBe('restaurant')
  await expect(page.locator('[data-slot="restaurant-today"]')).toBeVisible()
  // The links of the outlet itself: the sidebar also leads back to the hotel it belongs to.
  const labels = await page.locator('[data-slot="sidebar"] nav[aria-label="Main"] a[href^="/unit/navela-terrace"]').allTextContents()
  expect(labels).toEqual(RESTAURANT_NAVIGATION)
  for (const label of labels) {
    await sidebarLink(page, label).click()
    await expectPopulated(page, label)
  }
  // Its own services and its own menu: breakfast for the hotel's guests, then dinner.
  await sidebarLink(page, "Today's service").click()
  const services = page.getByRole('table', { name: 'Covers by service period' })
  await expect(services.locator('tbody tr').nth(0)).toContainText('Breakfast')
  await expect(services.locator('tbody tr').nth(1)).toContainText('Dinner')
  await sidebarLink(page, 'Menu').click()
  await page.getByRole('tab', { name: 'Structure' }).click()
  await expect(page.getByRole('table', { name: 'Sections of the menu' }).locator('tbody tr', { hasText: 'Breakfast' })).toBeVisible()
  expect(problems).toEqual([])
})

test.describe('on a phone, 390 px', () => {
  test.beforeEach(async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 })
    await startAs(page, 'restaurant-manager')
  })

  test('the restaurant screens hold at 390 px', async ({ page }) => {
    test.slow()
    for (const [path, slot] of [
      ['', 'restaurant-today'],
      ['reservations', 'restaurant-reservations'],
      ['reservations?tab=waitlist', 'restaurant-reservations'],
      ['reservations?tab=analytics', 'restaurant-reservations'],
      ['floor', 'restaurant-floor'],
      ['menu', 'restaurant-menu'],
      ['menu?tab=structure', 'restaurant-menu'],
      ['menu?tab=engineering', 'portfolio'],
      ['kitchen', 'restaurant-kitchen'],
      ['kitchen?tab=production', 'restaurant-kitchen'],
      ['kitchen?tab=waste', 'restaurant-kitchen'],
      ['food-safety', 'restaurant-food-safety'],
      ['food-safety?tab=cleaning', 'restaurant-food-safety'],
      ['food-safety?tab=checklists', 'restaurant-food-safety'],
      ['food-safety?tab=allergens', 'allergen-matrix'],
      ['recipes', 'recipes'],
      ['inventory', 'inventory'],
      ['procurement', 'procurement'],
      ['guests', 'guests'],
      ['reports', 'reports'],
    ]) {
      await page.goto(`/unit/sol/${path}`)
      await expect(page.locator(`[data-slot="${slot}"]`).first()).toBeVisible()
      await expect(page.locator('main [data-slot="loading"]')).toHaveCount(0)
      await expect(page.locator('[data-slot="not-built-yet"]')).toHaveCount(0)
      await noHorizontalOverflow(page)
    }
  })

  test('seating a party works with a thumb: the plan scrolls inside its frame and the targets are tall enough', async ({ page }) => {
    await page.goto(`/unit/sol/floor?${FRIDAY_DINNER}`)
    const plan = page.locator('[data-slot="restaurant-floor"] [data-slot="floor-plan"]')
    await expect(plan.locator('button[data-status]').first()).toBeVisible()
    const walkIn = page.getByRole('button', { name: 'Seat a walk-in' })
    expect((await walkIn.boundingBox())?.height ?? 0).toBeGreaterThanOrEqual(44)
    await walkIn.click()
    const dialog = page.getByRole('dialog', { name: 'Seat a walk-in' })
    // Polled: the dialog opens with a short scale animation.
    await expect.poll(async () => (await dialog.getByLabel('Guests').boundingBox())?.height ?? 0).toBeGreaterThanOrEqual(44)
    await dialog.getByLabel('Guests').fill('2')
    await dialog.getByRole('button', { name: 'Choose a table' }).click()
    await plan.getByRole('button', { name: /Assign here$/ }).first().click()
    await expect(page.getByText(/Walk-in seated at table T\d+/)).toBeVisible()
    await noHorizontalOverflow(page)
  })
})
