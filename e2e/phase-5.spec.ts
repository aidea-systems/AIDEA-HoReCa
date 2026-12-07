import { expect, test, type Locator, type Page } from '@playwright/test'

import { noHorizontalOverflow, shellReady, startAs, switchPersona, watch } from './helpers'

/**
 * Phase 5: AIDEA Hotel. The demo clock is fixed to Saturday 5 December at
 * 10:30, when the front desk has arrivals to check in and departures to check
 * out. The demo data lives in memory: a test that changes it moves between
 * screens and personas with links and menus, never with a reload.
 */

const MORNING = 'now=2026-12-05T10:30'
const HOTEL = '/unit/hotel-navela'

const HOTEL_NAVIGATION = [
  'Today', 'Front desk', 'Reservations', 'Rooms', 'Housekeeping', 'Maintenance', 'Tasks', 'Guests', 'Feedback', 'Inventory',
  'Room standards', 'Linen', 'Procurement', 'Suppliers', 'Employees', 'Schedule', 'Revenue', 'Analytics', 'Finance', 'Reports',
]

/** The links of the hotel itself: the sidebar also lists the outlets, which are applications of their own. */
const hotelLinks = (page: Page) => page.locator(`[data-slot="sidebar"] nav[aria-label="Main"] a[href^="${HOTEL}"]`)
const outletLinks = (page: Page) => page.locator('[data-slot="sidebar"] [data-nav-section="outlets"] a')
const sidebarLink = (page: Page, name: string) => page.locator('[data-slot="sidebar"]').getByRole('link', { name, exact: true })
const drawer = (page: Page) => page.locator('[data-slot="record-drawer"]')
const kpi = (page: Page, label: string) => page.locator(`[data-slot="kpi-card"][aria-label="${label}"]`)
const kpiValue = (page: Page, label: string) => kpi(page, label).locator('[data-slot="kpi-value"]')
/** €1,234.50 as a number. */
const euros = (text: string) => Number(text.replace(/[^\d.-]/g, ''))
/** A name read off the screen, to match literally inside a pattern. */
const literal = (text: string) => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')

/** A screen is populated when it has finished loading without an error and shows figures, rows, entries or a chart. */
async function expectPopulated(page: Page, title: string) {
  const main = page.locator('main')
  await expect(page.getByRole('heading', { level: 1, name: title, exact: true })).toBeVisible()
  await expect(main.locator('[data-slot="not-built-yet"]')).toHaveCount(0)
  await expect(main.locator('[data-slot="loading"]')).toHaveCount(0)
  await expect(main.locator('[data-slot="error-state"]')).toHaveCount(0)
  await expect(main.locator('[data-slot="kpi-card"][data-status="error"]')).toHaveCount(0)
  const content = main.locator('[data-slot="kpi-card"][data-status="ready"], [data-slot="data-table"] tbody tr, [data-slot="exception-list"] li, [data-slot="scheduler-grid"] button[aria-label], section[aria-label$="reports"] li')
  await expect(content.first()).toBeVisible()
}

/** Ticks every box of a checklist that is still open. */
async function tickAll(run: Locator) {
  const open = run.getByRole('checkbox', { checked: false })
  await expect(open.first()).toBeVisible()
  for (let left = await open.count(); left > 0; left--) await open.first().click()
  await expect(open).toHaveCount(0)
}

test.describe('AIDEA Hotel for the General Manager', () => {
  test.beforeEach(async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 })
    await startAs(page, 'hotel-gm')
  })

  test('Hotel Navela is complete: every navigation item opens a populated screen, and the outlets are listed', async ({ page }) => {
    test.slow()
    const problems = watch(page)
    await page.goto(`${HOTEL}?${MORNING}`)
    await shellReady(page)
    await expect.poll(() => page.evaluate(() => document.documentElement.dataset.accent)).toBe('hotel')
    await expect(hotelLinks(page)).toHaveText(HOTEL_NAVIGATION)
    await expect(outletLinks(page)).toHaveText(['Navela Terrace', 'Lobby Bar'])
    for (const label of HOTEL_NAVIGATION) {
      await sidebarLink(page, label).click()
      await expectPopulated(page, label)
      await noHorizontalOverflow(page)
    }
    expect(problems).toEqual([])
  })

  test('Today: occupancy and the rates, arrivals and departures, housekeeping, what needs attention and the outlets', async ({ page }) => {
    const problems = watch(page)
    await page.goto(`${HOTEL}?${MORNING}`)
    const today = page.locator('[data-slot="hotel-today"]')
    await expect(today.locator('[data-slot="kpi-card"][data-status="ready"]')).toHaveCount(6)
    for (const label of ['Occupancy', 'ADR', 'RevPAR', 'Arrivals', 'Departures', 'In-house guests']) await expect(kpi(page, label)).toBeVisible()
    await expect(page.locator('[data-slot="page-header"] [data-slot="freshness-chip"]')).toContainText('PMS import')
    await kpi(page, 'RevPAR').getByRole('button', { name: 'About RevPAR' }).click()
    await expect(page.locator('[data-slot="definition-popover"]')).toContainText('room revenue divided by the rooms available')
    await page.keyboard.press('Escape')

    await expect(today.getByRole('region', { name: 'Rooms by status' })).toContainText('Out of order')
    await expect(today.getByRole('region', { name: 'Housekeeping progress' })).toContainText(/\d+ of \d+ rooms cleaned today/)
    // The two planted stories of the hotel.
    const attention = today.getByRole('region', { name: 'Needs attention' })
    await expect(attention.getByRole('link', { name: /Room 304 is out of order/ })).toBeVisible()
    await expect(attention.getByRole('link', { name: /Shampoo.* consumption on floor 3 is 18% above standard/ })).toBeVisible()

    // The hotel sells no food or drink itself: its outlets do, and Today shows what they sold.
    const outlets = today.getByRole('region', { name: 'Outlets' })
    await expect(outlets.locator('[data-slot="outlet-card"]')).toHaveCount(2)
    for (const name of ['Navela Terrace', 'Lobby Bar']) {
      const card = outlets.locator('[data-slot="outlet-card"]', { hasText: name })
      await expect(card.locator('[data-slot="outlet-sales"]')).toHaveText(/^€[\d,]+$/)
      await expect(card.locator('[data-slot="freshness-chip"]')).toBeVisible()
      await expect(card.getByRole('link', { name: `Open ${name}` })).toBeVisible()
    }

    // Room 304 opens in its drawer, with the fault that keeps it out of order.
    await attention.getByRole('link', { name: /Room 304 is out of order/ }).click()
    await expect(page).toHaveURL(/\/unit\/hotel-navela\/rooms\?record=/)
    await expect(drawer(page)).toContainText('Room 304')
    await expect(drawer(page)).toContainText('Air conditioning fault')
    await page.keyboard.press('Escape')
    // The shampoo story opens Room standards.
    await sidebarLink(page, 'Today').click()
    await attention.getByRole('link', { name: /Shampoo.* consumption on floor 3/ }).click()
    await expect(page).toHaveURL(/\/unit\/hotel-navela\/room-standards/)
    await expect(page.locator('[data-slot="variance-alerts"]')).toContainText(/on floor 3 is 18% above standard/)
    await noHorizontalOverflow(page)
    expect(problems).toEqual([])
  })

  test('the outlets switch into the Restaurant and Cafe applications', async ({ page }) => {
    const problems = watch(page)
    await page.goto(`${HOTEL}?${MORNING}`)
    await shellReady(page)
    await outletLinks(page).filter({ hasText: 'Navela Terrace' }).click()
    await expect(page).toHaveURL(/\/unit\/navela-terrace/)
    await expect.poll(() => page.evaluate(() => document.documentElement.dataset.accent)).toBe('restaurant')
    await expect(page.locator('[data-slot="restaurant-today"]')).toBeVisible()

    await page.goto(`${HOTEL}?${MORNING}`)
    await page.locator('[data-slot="outlet-card"]', { hasText: 'Lobby Bar' }).getByRole('link', { name: 'Open Lobby Bar' }).click()
    await expect(page).toHaveURL(/\/unit\/lobby-bar/)
    await expect.poll(() => page.evaluate(() => document.documentElement.dataset.accent)).toBe('cafe')
    await expect(page.locator('main [data-slot="loading"]')).toHaveCount(0)
    expect(problems).toEqual([])
  })

  test('Guest bill: a payment as a plain entry, the bill split in two, the invoice of each', async ({ page }) => {
    const problems = watch(page)
    await page.goto(`${HOTEL}/front-desk?tab=in-house&${MORNING}`)
    // A guest in the house with something still to pay.
    const owing = page.getByRole('table', { name: 'Guests in the house' }).locator('tbody tr').filter({ hasText: /€[\d,]+\.\d\d open/ }).first()
    const guest = (await owing.locator('td').nth(1).locator('.font-medium').innerText()).trim()
    await owing.getByRole('link', { name: 'Guest bill' }).click()
    await expect(page.getByRole('heading', { level: 1, name: `Guest bill: ${guest}` })).toBeVisible()
    // Room nights come from the PMS import, and the bill says how fresh it is.
    await expect(page.locator('[data-slot="page-header"] [data-slot="freshness-chip"]')).toContainText('PMS import')
    await expect(kpi(page, 'Balance')).toContainText('Open')
    const balance = euros(await kpiValue(page, 'Balance').innerText())

    // The payment is a plain entry: no card terminal, no fiscal receipt.
    await page.getByRole('region', { name: 'Payments' }).getByRole('button', { name: 'Record payment' }).click()
    const payment = page.getByRole('dialog', { name: 'Record payment' })
    await expect(payment).toContainText('No card is charged and no fiscal receipt is issued')
    await expect(payment.getByLabel('Amount, EUR')).toHaveValue(balance.toFixed(2))
    await payment.getByRole('combobox', { name: 'Paid by' }).click()
    await page.getByRole('option', { name: 'Cash', exact: true }).click()
    await payment.getByRole('button', { name: 'Record payment' }).click()
    await expect(page.getByText(/^Payment of €[\d,]+\.\d\d recorded on the bill$/)).toBeVisible()
    await expect(kpiValue(page, 'Balance')).toHaveText('€0.00')
    await expect(kpi(page, 'Balance')).toContainText('Settled')
    await expect(page.getByRole('region', { name: 'Payments' })).toContainText('Cash · payment')

    // Split: the first charge goes on Bill B, which then has a balance of its own.
    await page.getByRole('button', { name: 'More actions' }).click()
    await page.getByRole('menuitem', { name: 'Split bill' }).click()
    const split = page.getByRole('dialog', { name: 'Split bill' })
    await split.getByRole('checkbox').first().click()
    await expect(split.getByRole('checkbox').first()).toBeChecked()
    await split.getByRole('button', { name: 'Save split' }).click()
    await expect(page.getByText('1 charge moved')).toBeVisible()
    const bills = page.getByRole('region', { name: 'Split bill' })
    await expect(bills).toContainText('Bill A')
    await expect(bills).toContainText('Bill B')
    await expect(page.getByRole('table', { name: 'Charges on the bill' }).locator('thead')).toContainText('Bill')

    // Each bill has its own invoice preview, labelled as a demo.
    await page.getByRole('button', { name: 'More actions' }).click()
    await page.getByRole('menuitem', { name: 'Invoice preview' }).click()
    const invoice = page.getByRole('dialog', { name: 'Invoice preview' })
    await expect(invoice.locator('[data-slot="demo-label"]')).toHaveText('Demo — not a fiscal document')
    await invoice.getByRole('button', { name: 'Bill B' }).click()
    await expect(invoice.getByRole('button', { name: 'Bill B' })).toHaveAttribute('aria-pressed', 'true')
    await expect(invoice).toContainText(`${guest}`)
    await page.keyboard.press('Escape')
    await expect(invoice).toBeHidden()
    expect(problems).toEqual([])
  })

  test('Rooms: 304 is out of order; another room is taken out of service and returned to housekeeping', async ({ page }) => {
    const problems = watch(page)
    await page.goto(`${HOTEL}/rooms?${MORNING}`)
    const rooms = page.locator('[data-slot="rooms"]')
    const room304 = rooms.getByRole('button', { name: /^Room 304, / })
    await expect(room304).toHaveAttribute('data-status', 'out-of-order')
    await expect(room304).toContainText('Air conditioning fault')
    await expect(kpiValue(page, 'Out of order')).toHaveText('1')
    await room304.click()
    await expect(drawer(page)).toContainText('Out of order since')
    await expect(drawer(page).getByRole('button', { name: 'Return to service' })).toBeVisible()
    await page.keyboard.press('Escape')
    await expect(drawer(page)).toBeHidden()

    // A room that is ready and has nobody arriving today.
    const tile = rooms.locator('[data-slot="room-tile"][data-status="inspected"]').filter({ hasNotText: 'Next arrival today' }).first()
    const number = /^Room (\d+),/.exec((await tile.getAttribute('aria-label')) ?? '')?.[1] ?? ''
    expect(number).not.toBe('')
    await tile.click()
    await drawer(page).getByRole('button', { name: 'Set out of order' }).click()
    const dialog = page.getByRole('dialog', { name: `Set room ${number} out of order` })
    await dialog.getByLabel('Reason').fill('Water damage on the ceiling')
    await dialog.getByRole('button', { name: 'Set out of order' }).click()
    await expect(page.getByText(`Room ${number} is out of order`, { exact: true })).toBeVisible()
    await expect(dialog).toBeHidden()
    // The drawer is still open, and a modal hides the page behind it from role queries: the tile is found by its label.
    const room = rooms.locator(`[data-slot="room-tile"][aria-label^="Room ${number}, "]`)
    await expect(room).toHaveAttribute('data-status', 'out-of-order')
    await expect(room).toContainText('Water damage on the ceiling')
    await expect(kpiValue(page, 'Out of order')).toHaveText('2')

    // Back in service, the room needs cleaning before it is sold.
    await drawer(page).getByRole('button', { name: 'Return to service' }).click()
    await expect(page.getByText(`Room ${number} is back in service and on the housekeeping list`)).toBeVisible()
    await expect(room).toHaveAttribute('data-status', 'dirty')
    await expect(kpiValue(page, 'Out of order')).toHaveText('1')
    expect(problems).toEqual([])
  })

  test('Reservations: the booking chart on the shared scheduler, a new reservation and its status, the list', async ({ page }) => {
    const problems = watch(page)
    await page.goto(`${HOTEL}/reservations?${MORNING}`)
    const book = page.locator('[data-slot="hotel-reservations"]')
    const grid = book.locator('[data-slot="scheduler-grid"]')
    await expect(grid).toBeVisible()
    // Room 304 is blocked on the chart.
    await expect(grid.getByRole('button', { name: /^Out of order, 304, .*Air conditioning fault$/ })).toBeVisible()

    await page.getByRole('button', { name: 'New reservation' }).click()
    const dialog = page.getByRole('dialog', { name: 'New reservation' })
    await dialog.getByLabel('Guest name').fill('Petra Novak')
    await dialog.getByLabel('Email').fill('petra.novak@example.com')
    await dialog.getByRole('combobox', { name: 'Arrival' }).click()
    await page.getByRole('option', { name: /12 Dec 2026/ }).click()
    await dialog.getByRole('combobox', { name: 'Nights' }).click()
    await page.getByRole('option', { name: '3 nights', exact: true }).click()
    await dialog.getByLabel('Requests').fill('A quiet room, high floor')
    await dialog.getByRole('button', { name: 'Confirm reservation' }).click()
    await expect(page.getByText(/Reservation [A-Z]+-\d+ confirmed, room \d+ held/)).toBeVisible()
    await expect(dialog).toBeHidden()

    // The new reservation opens in its drawer: confirmed, on the shared status flow, on the chart.
    await expect(drawer(page)).toContainText('Petra Novak')
    await expect(drawer(page).locator('[data-slot="reservation-status-flow"]')).toHaveAttribute('data-current', 'confirmed')
    await expect(drawer(page)).toContainText('A quiet room, high floor')
    await expect(grid.locator('button[aria-label^="Petra Novak, "]')).toBeVisible()
    // Another room of the same type can be held instead.
    await drawer(page).getByRole('combobox', { name: 'Change room' }).click()
    const other = page.getByRole('option').first()
    const target = /^Room (\d+)/.exec(await other.innerText())?.[1] ?? ''
    await other.click()
    await drawer(page).getByRole('button', { name: 'Move' }).click()
    await expect(page.getByText(`Petra Novak moved to room ${target}`)).toBeVisible()
    await page.keyboard.press('Escape')

    await page.getByRole('tab', { name: /^List/ }).click()
    await page.getByLabel('Search Reservations').fill('Petra Novak')
    const row = page.getByRole('table', { name: 'Reservations' }).locator('tbody tr')
    await expect(row).toHaveCount(1)
    await expect(row).toContainText('Confirmed')
    await expect(row).toContainText(`Room ${target}`)
    await noHorizontalOverflow(page)
    expect(problems).toEqual([])
  })

  test('Room standards, Linen and Revenue', async ({ page }) => {
    const problems = watch(page)
    await page.goto(`${HOTEL}/room-standards?${MORNING}`)
    for (const label of ['Amenity cost per occupied room', 'Used against standard', 'Items above standard', 'Cleans recorded']) await expect(kpi(page, label)).toHaveAttribute('data-status', 'ready')
    await expect(kpi(page, 'Items above standard')).toContainText(/Shampoo.*floor 3/)
    await page.getByRole('combobox', { name: 'Result' }).click()
    await page.getByRole('option', { name: 'Above standard', exact: true }).click()
    const above = page.getByRole('table', { name: 'Expected against actual by floor and item' }).locator('tbody tr')
    await expect(above).toHaveCount(1)
    await expect(above).toContainText(/Floor 3.*Shampoo/)
    await page.getByRole('tab', { name: 'Standards by room type' }).click()
    await expect(page.getByRole('table', { name: 'Standard consumption by room type' }).locator('tbody tr').first()).toBeVisible()

    await sidebarLink(page, 'Linen').click()
    for (const label of ['Laundry cost per occupied room', 'Clean and ready', 'At the laundry', 'Damaged']) await expect(kpi(page, label)).toHaveAttribute('data-status', 'ready')
    await expect(page.getByRole('table', { name: 'Linen by kind' }).locator('tbody tr').first()).toBeVisible()
    await page.getByRole('tab', { name: /^By department/ }).click()
    await expect(page.getByRole('table', { name: 'Linen by department' }).locator('tbody tr')).toHaveCount(3)
    await page.getByRole('tab', { name: /^Laundry batches/ }).click()
    await expect(page.getByRole('table', { name: 'Laundry batches' }).locator('tbody tr').first()).toBeVisible()

    await sidebarLink(page, 'Revenue').click()
    for (const label of ['Occupancy', 'ADR', 'RevPAR', 'GOPPAR']) await expect(kpi(page, label)).toHaveAttribute('data-status', 'ready')
    await expect(page.locator('[data-slot="page-header"] [data-slot="freshness-chip"]')).toContainText('PMS import')
    await page.locator('#revenue-measure').click()
    await page.getByRole('option', { name: 'RevPAR', exact: true }).click()
    await expect(page.getByRole('region', { name: 'RevPAR by night' }).locator('[data-slot="column-chart"]')).toBeVisible()
    await page.getByRole('tab', { name: 'Pickup and pace' }).click()
    await expect(page.getByRole('table', { name: 'Pickup and booking pace by week' }).locator('tbody tr')).toHaveCount(8)
    await page.getByRole('tab', { name: /^Channels/ }).click()
    await expect(page.getByRole('table', { name: 'Channel performance' }).locator('tbody tr').first()).toBeVisible()
    await page.getByRole('tab', { name: /^Rate plans/ }).click()
    await expect(page.getByRole('table', { name: 'Rate plans' }).locator('tbody tr').first()).toBeVisible()
    await expect(page.locator('main')).toContainText('read-only here')
    await noHorizontalOverflow(page)
    expect(problems).toEqual([])
  })

  test('the shared modules are in hotel configuration: department stores, quotes and approval limits, the room link and the code label', async ({ page }) => {
    const problems = watch(page)
    await page.goto(`${HOTEL}/inventory?${MORNING}`)
    const stock = page.getByRole('table', { name: 'Stock on hand' })
    await expect(stock.locator('thead')).toContainText('In circulation')
    await page.getByRole('combobox', { name: 'Location' }).click()
    for (const store of ['Central warehouse', 'Housekeeping store']) await expect(page.getByRole('option', { name: new RegExp(store) })).toBeVisible()
    await page.keyboard.press('Escape')
    // From a count to one of its items: the count closes as the item opens, in one step.
    await page.getByRole('tab', { name: 'Stock counts' }).click()
    // A count that found something missing or a surplus.
    await page.getByRole('table', { name: 'Stock counts' }).locator('tbody tr').filter({ hasText: /€(?!0\.00)[\d,]+\.\d\d/ }).first().click()
    await expect(page).toHaveURL(/[?&]count=/)
    await drawer(page).locator('[data-slot="count-variances"] button').first().click()
    await expect(page).toHaveURL(/[?&]record=/)
    await expect(page).not.toHaveURL(/[?&]count=/)
    // The drawer that is open is the item's; once the count has slid out, it is the only one.
    await expect(page.locator('[data-slot="record-drawer"][data-state="open"] h2')).not.toHaveText(/^Count of/)
    await expect(drawer(page)).toHaveCount(1)
    await page.keyboard.press('Escape')
    await expect(drawer(page)).toBeHidden()

    // The largest order was compared on quotes, and its approval level is shown.
    await sidebarLink(page, 'Procurement').click()
    const orders = page.getByRole('table', { name: 'Purchase orders' })
    const totalHeader = orders.locator('thead th').filter({ hasText: 'Total' })
    await totalHeader.getByRole('button', { name: 'Total', exact: true }).click()
    if ((await totalHeader.getAttribute('aria-sort')) !== 'descending') await totalHeader.getByRole('button', { name: 'Total', exact: true }).click()
    await expect(totalHeader).toHaveAttribute('aria-sort', 'descending')
    const largest = orders.locator('tbody tr').first()
    expect(euros(await largest.locator('td').nth(5).innerText())).toBeGreaterThanOrEqual(1000)
    await largest.click()
    await expect(drawer(page)).toContainText('Approval level')
    await drawer(page).getByRole('tab', { name: 'Quotes' }).click()
    const quotes = drawer(page).locator('[data-slot="quote-comparison"]')
    await expect(quotes).toContainText('Orders of €1,000 or more are compared on at least two quotes.')
    await expect(quotes).toContainText('Chosen')
    await page.keyboard.press('Escape')

    // Equipment carries a code label that opens the fault report.
    await sidebarLink(page, 'Maintenance').click()
    await page.getByRole('tab', { name: 'Equipment' }).click()
    await page.getByRole('table', { name: 'Equipment register' }).locator('tbody tr').first().click()
    await drawer(page).getByRole('tab', { name: 'Code label' }).click()
    await expect(drawer(page).locator('[data-slot="code-label"] svg')).toBeVisible()
    await expect(drawer(page).getByRole('link', { name: 'Open what the label opens' })).toHaveAttribute('href', /\/unit\/hotel-navela\/maintenance\?report=/)
    await page.keyboard.press('Escape')

    // A fault reported from a room is tied to that room.
    await sidebarLink(page, 'Rooms').click()
    const tile = page.locator('[data-slot="room-tile"][data-status="occupied"]').first()
    const label = (await tile.getAttribute('aria-label')) ?? ''
    const number = /^Room (\d+),/.exec(label)?.[1] ?? ''
    await tile.click()
    await drawer(page).getByRole('link', { name: 'Report a fault' }).click()
    await expect(page).toHaveURL(/\/unit\/hotel-navela\/maintenance\?report=new&room=/)
    const report = page.getByRole('dialog', { name: 'Report a fault' })
    await expect(report.getByRole('combobox', { name: 'Room' })).toContainText(new RegExp(`Room ${number} · floor \\d`))
    await report.getByLabel('What is wrong?').fill('Bathroom tap drips')
    await report.getByRole('button', { name: 'Report fault' }).click()
    await expect(page.getByText(/ opened, due /)).toBeVisible()
    await expect(report).toBeHidden()
    await page.getByLabel('Search Work orders').fill('Bathroom tap drips')
    await expect(page.getByRole('table', { name: 'Work orders' }).locator('tbody tr')).toContainText(`Room ${number}`)
    expect(problems).toEqual([])
  })
})

/**
 * Steps 5 to 8 of the walkthrough (spec 10): check in an arriving guest and add
 * a minibar charge to the bill; check out a departing guest and record the
 * payment; the new task is on Housekeeping; the housekeeper completes the room
 * on a phone; Room standards shows actual against standard.
 */
test('the chain: check in, a charge, check out with the payment, the room cleaned on a phone, its consumption against the standard', async ({ page }) => {
  test.slow()
  const problems = watch(page)
  await page.setViewportSize({ width: 1440, height: 900 })
  await startAs(page, 'receptionist')
  await page.goto(`${HOTEL}/front-desk?${MORNING}`)

  // Check in: the first arrival of the day gets a room that is ready.
  await expect(kpi(page, 'Arrivals to check in')).toHaveAttribute('data-status', 'ready')
  const arrivalsBefore = Number(await kpiValue(page, 'Arrivals to check in').innerText())
  await page.getByRole('table', { name: 'Arrivals of today' }).locator('tbody tr').first().getByRole('button', { name: 'Check in' }).click()
  const checkIn = page.getByRole('dialog', { name: /^Check in / })
  const arriving = (await checkIn.locator('[data-slot="dialog-title"]').innerText()).replace(/^Check in /, '').trim()
  await expect(checkIn.getByRole('combobox', { name: 'Room' })).toContainText(/Room \d+ · floor \d · (inspected|clean)/)
  await checkIn.getByLabel('Notes').fill('Extra key for the second guest')
  await checkIn.getByRole('button', { name: 'Check in', exact: true }).click()
  await expect(page.getByText(new RegExp(`^${literal(arriving)} checked in to room \\d+$`))).toBeVisible()
  await expect(kpiValue(page, 'Arrivals to check in')).toHaveText(String(arrivalsBefore - 1))

  // The guest is in the house; a minibar charge goes on the bill.
  await page.getByRole('tab', { name: /^In house/ }).click()
  await page.getByLabel('Search Guests in the house').fill(arriving)
  await page.getByRole('table', { name: 'Guests in the house' }).locator('tbody tr').first().getByRole('link', { name: 'Guest bill' }).click()
  await expect(page.getByRole('heading', { level: 1, name: `Guest bill: ${arriving}` })).toBeVisible()
  await expect(kpi(page, 'Charges')).toHaveAttribute('data-status', 'ready')
  const charged = euros(await kpiValue(page, 'Charges').innerText())
  await page.getByRole('button', { name: 'Add charge' }).click()
  const charge = page.getByRole('dialog', { name: 'Add charge' })
  await expect(charge.getByRole('combobox', { name: 'Department' })).toContainText('Minibar')
  await charge.getByLabel('Description').fill('Minibar, two soft drinks')
  await charge.getByLabel('Amount, EUR').fill('9.50')
  await charge.getByRole('button', { name: 'Add charge' }).click()
  await expect(page.getByText(`€9.50 added to the bill of ${arriving}`)).toBeVisible()
  await expect.poll(async () => euros(await kpiValue(page, 'Charges').innerText())).toBeCloseTo(charged + 9.5, 2)
  await expect(page.getByRole('table', { name: 'Charges on the bill' })).toContainText('Minibar, two soft drinks')
  await expect(page.getByRole('region', { name: 'By department' })).toContainText('Minibar')

  // The invoice is a preview, and says it is not a fiscal document.
  await page.getByRole('button', { name: 'More actions' }).click()
  await page.getByRole('menuitem', { name: 'Invoice preview' }).click()
  const invoice = page.getByRole('dialog', { name: 'Invoice preview' })
  await expect(invoice.locator('[data-slot="demo-label"]')).toHaveText('Demo — not a fiscal document')
  await expect(invoice).toContainText('Minibar, two soft drinks')
  await expect(invoice).toContainText('Balance due')
  await page.keyboard.press('Escape')
  await expect(invoice).toBeHidden()

  // Check out a guest who leaves today: review the bill, record the payment as a plain entry, close the stay.
  await sidebarLink(page, 'Front desk').click()
  await page.getByRole('tab', { name: /^Departures/ }).click()
  const departuresBefore = Number(await kpiValue(page, 'Departures to check out').innerText())
  const leaving = page.getByRole('table', { name: 'Departures of today' }).locator('tbody tr').first()
  const room = /Room (\d+)/.exec(await leaving.locator('td').first().innerText())?.[1] ?? ''
  expect(room).not.toBe('')
  await leaving.getByRole('button', { name: 'Check out' }).click()
  const review = page.getByRole('dialog', { name: /^Check out / })
  const guest = (await review.locator('[data-slot="dialog-title"]').innerText()).replace(/^Check out /, '').trim()
  // At half past ten the nights slept are on the bill and not yet paid.
  const owed = euros(await review.locator('[data-slot="bill-balance"]').innerText())
  expect(owed).toBeGreaterThan(0)
  await expect(review).toContainText('No card is charged and no fiscal receipt is issued')
  await expect(review.getByRole('button', { name: 'Check out', exact: true })).toHaveCount(0)
  await expect(review.getByLabel('Amount, EUR')).toHaveValue(owed.toFixed(2))
  await review.getByRole('combobox', { name: 'Paid by' }).click()
  await page.getByRole('option', { name: 'Bank transfer', exact: true }).click()
  await review.getByRole('button', { name: 'Record payment' }).click()
  await expect(page.getByText(/^Payment of €[\d,]+\.\d\d recorded on the bill$/)).toBeVisible()
  await expect(review.locator('[data-slot="bill-balance"]')).toHaveText('€0.00')
  await review.getByRole('button', { name: 'Check out', exact: true }).click()
  await expect(page.getByText(`${guest} checked out. Room ${room} is dirty and on the housekeeping list.`)).toBeVisible()
  await expect(review).toBeHidden()
  await expect(kpiValue(page, 'Departures to check out')).toHaveText(String(departuresBefore - 1))

  // The supervisor sees the departure clean on the board, given to the attendant.
  await switchPersona(page, 'Hotel General Manager')
  await expect(page).toHaveURL(new RegExp(`${HOTEL}$`))
  await sidebarLink(page, 'Housekeeping').click()
  const pending = page.locator('[data-slot="board-column"][data-status="pending"]')
  await expect(pending.getByRole('button', { name: `Room ${room}, Departure clean, Marija Jurić` })).toBeVisible()

  // The housekeeper cleans it on a phone: start, the checklist, the consumables, done.
  await switchPersona(page, 'Housekeeper')
  await expect(page).toHaveURL(new RegExp(`${HOTEL}/housekeeping$`))
  await page.setViewportSize({ width: 390, height: 844 })
  await expect(page.getByRole('heading', { level: 1, name: 'My rooms' })).toBeVisible()
  await noHorizontalOverflow(page)
  await page.getByRole('button', { name: `Room ${room}, Departure clean, To clean` }).click()
  await expect(page.locator('[data-slot="room-task"]')).toHaveAttribute('data-step', 'start')
  await page.getByRole('button', { name: 'Start cleaning' }).click()
  await expect(page.locator('[data-slot="room-task"]')).toHaveAttribute('data-step', 'checklist')
  const checklist = page.locator('[data-slot="checklist-run"]')
  await tickAll(checklist)
  await noHorizontalOverflow(page)
  await checklist.getByRole('button', { name: 'Continue to consumables' }).click()
  await expect(page.locator('[data-slot="room-task"]')).toHaveAttribute('data-step', 'consumables')
  const consumables = page.locator('[data-slot="checklist-run"]')
  // The standard is filled in; one item more than it allows is flagged.
  const first = consumables.getByRole('spinbutton').first()
  const standard = Number(await first.inputValue())
  expect(standard).toBeGreaterThan(0)
  await first.fill(String(standard + 1))
  await expect(consumables.locator('li[data-flagged="true"]')).toHaveCount(1)
  await noHorizontalOverflow(page)
  await consumables.getByRole('button', { name: 'Complete room' }).click()
  await expect(page.getByText(`Room ${room} is clean and inspected`, { exact: true })).toBeVisible()
  const done = page.locator('[data-slot="room-done"]')
  await expect(done).toContainText(`Room ${room} is done`)
  await expect(done).toContainText('The room is clean and inspected: ready for a guest.')
  await noHorizontalOverflow(page)

  // The room is ready for a guest, and its consumption counts against the standard.
  await page.setViewportSize({ width: 1440, height: 900 })
  await switchPersona(page, 'Hotel General Manager')
  await sidebarLink(page, 'Rooms').click()
  await expect(page.getByRole('button', { name: new RegExp(`^Room ${room}, `) })).toHaveAttribute('data-status', 'inspected')
  await sidebarLink(page, 'Room standards').click()
  await page.getByRole('tab', { name: 'Latest cleans' }).click()
  await page.getByLabel('Search Latest cleans against the standard').fill(`room ${room}`)
  const clean = page.getByRole('table', { name: 'Latest cleans against the standard' }).locator('tbody tr').first()
  await expect(clean).toContainText(`Room ${room}`)
  await expect(clean).toContainText('Departure clean')
  await expect(clean).toContainText('Marija Jurić')
  await expect(clean).toContainText('Above:')
  expect(problems).toEqual([])
})

test.describe('who sees what at the hotel', () => {
  test.beforeEach(async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 })
  })

  test('the Receptionist has the front office: no housekeeping, stock, money or outlets', async ({ page }) => {
    await startAs(page, 'receptionist')
    const problems = watch(page)
    await page.goto(`${HOTEL}?${MORNING}`)
    await expect(page).toHaveURL(new RegExp(`${HOTEL}/front-desk`))
    await expect(hotelLinks(page)).toHaveText(['Front desk', 'Reservations', 'Rooms', 'Tasks', 'Guests'])
    await expect(outletLinks(page)).toHaveCount(0)
    for (const label of ['Front desk', 'Reservations', 'Rooms', 'Tasks', 'Guests']) {
      await sidebarLink(page, label).click()
      await expectPopulated(page, label)
    }
    // Rooms without maintenance: a fault is not theirs to report.
    await sidebarLink(page, 'Rooms').click()
    await page.getByRole('button', { name: /^Room 304, / }).click()
    await expect(drawer(page)).toContainText('Air conditioning fault')
    await expect(drawer(page).getByRole('link', { name: 'Report a fault' })).toHaveCount(0)
    expect(problems).toEqual([])

    for (const path of ['housekeeping', 'room-standards', 'linen', 'revenue', 'analytics', 'finance', 'inventory', 'procurement', 'maintenance']) {
      await page.goto(`${HOTEL}/${path}`)
      await expect(page.locator('[data-slot="no-access"]'), path).toBeVisible()
    }
  })

  test('the Housekeeper has "My rooms" and tasks, and nothing of the guests', async ({ page }) => {
    await startAs(page, 'housekeeper')
    const problems = watch(page)
    await page.goto(`${HOTEL}?${MORNING}`)
    await expect(page).toHaveURL(new RegExp(`${HOTEL}/housekeeping`))
    await expect(hotelLinks(page)).toHaveText(['Housekeeping', 'Tasks'])
    await expect(outletLinks(page)).toHaveCount(0)
    await expect(page.getByRole('heading', { level: 1, name: 'My rooms' })).toBeVisible()
    await expect(page.locator('[data-slot="my-room"]').first()).toBeVisible()
    // Not a supervisor: no board.
    await expect(page.locator('[data-slot="housekeeping-board"]')).toHaveCount(0)
    // Rooms by number and type; no guest names.
    await expect(page.locator('[data-slot="my-rooms"]')).not.toContainText(/@|\+385/)
    await sidebarLink(page, 'Tasks').click()
    await expect(page.getByRole('heading', { level: 1, name: 'Tasks', exact: true })).toBeVisible()
    await expect(page.locator('main [data-slot="loading"]')).toHaveCount(0)
    await expect(page.locator('main [data-slot="error-state"]')).toHaveCount(0)
    expect(problems).toEqual([])

    for (const path of ['front-desk', 'reservations', 'reservations/any/bill', 'rooms', 'room-standards', 'linen', 'revenue', 'guests', 'maintenance']) {
      await page.goto(`${HOTEL}/${path}`)
      await expect(page.locator('[data-slot="no-access"]'), path).toBeVisible()
    }
  })
})

test.describe('on a phone, 390 px', () => {
  test.beforeEach(async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 })
    await startAs(page, 'hotel-gm')
  })

  test('the hotel screens hold at 390 px', async ({ page }) => {
    test.slow()
    // A guest bill to open: the first reservation of the list.
    await page.goto(`${HOTEL}/reservations?tab=list&${MORNING}`)
    await page.getByRole('table', { name: 'Reservations' }).locator('tbody tr').first().click()
    await expect(page).toHaveURL(/record=/)
    const reservationId = new URL(page.url()).searchParams.get('record') ?? ''
    expect(reservationId).not.toBe('')

    for (const [path, slot] of [
      ['', 'hotel-today'],
      ['front-desk', 'front-desk'],
      ['front-desk?tab=in-house', 'front-desk'],
      ['front-desk?tab=departures', 'front-desk'],
      ['reservations', 'hotel-reservations'],
      ['reservations?tab=list', 'hotel-reservations'],
      [`reservations/${reservationId}/bill`, 'guest-bill'],
      ['rooms', 'rooms'],
      ['housekeeping', 'housekeeping-board'],
      ['housekeeping?tab=attendants', 'housekeeping-board'],
      ['housekeeping?tab=lost-found', 'housekeeping-board'],
      ['room-standards', 'room-standards'],
      ['room-standards?tab=standards', 'room-standards'],
      ['room-standards?tab=cleans', 'room-standards'],
      ['linen', 'linen'],
      ['linen?tab=departments', 'linen'],
      ['linen?tab=laundry', 'linen'],
      ['revenue', 'hotel-revenue'],
      ['revenue?tab=pace', 'hotel-revenue'],
      ['revenue?tab=channels', 'hotel-revenue'],
      ['revenue?tab=rate-plans', 'hotel-revenue'],
      ['analytics', 'analytics'],
      ['maintenance', 'maintenance'],
      ['inventory', 'inventory'],
      ['procurement', 'procurement'],
      ['guests', 'guests'],
      ['reports', 'reports'],
    ]) {
      await page.goto(`${HOTEL}/${path}${path.includes('?') ? '&' : '?'}${MORNING}`)
      await expect(page.locator(`[data-slot="${slot}"]`).first(), path).toBeVisible()
      await expect(page.locator('main [data-slot="loading"]'), path).toHaveCount(0)
      await expect(page.locator('[data-slot="not-built-yet"]'), path).toHaveCount(0)
      await expect(page.locator('main [data-slot="error-state"]'), path).toHaveCount(0)
      await noHorizontalOverflow(page)
    }
  })
})
