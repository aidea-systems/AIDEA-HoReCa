import { expect, test, type Page } from '@playwright/test'

import { noHorizontalOverflow, shellReady, startAs, switchPersona, watch } from './helpers'

/**
 * Phase 6: AIDEA Nightclub. The demo clock is fixed to Friday 4 December at
 * 23:30: the night is on, the door is busy, last Saturday's stock was never
 * counted back and the vodka will not last the weekend. The demo data lives in
 * memory: a test that changes it moves between screens and personas with links
 * and menus, never with a reload.
 */

const NIGHT = 'now=2026-12-04T23:30'
const CLUB = '/unit/klub-orbita'
const NOT_PROOF = 'A guest-list entry is not proof of identity or admission. Door policy, age checks and capacity decide who comes in.'

const CLUB_NAVIGATION = [
  'Tonight', 'Events', 'Guest lists', 'VIP tables', 'Security and incidents', 'Maintenance', 'Tasks', 'Guests', 'Promoters', 'Marketing', 'Feedback',
  'Bar menu', 'Recipes and costing', 'Inventory', 'Procurement', 'Suppliers', 'Employees', 'Schedule', 'Analytics', 'Ticketing', 'Finance', 'Reports',
]

const clubLinks = (page: Page) => page.locator(`[data-slot="sidebar"] nav[aria-label="Main"] a[href^="${CLUB}"]`)
const sidebarLink = (page: Page, name: string) => page.locator('[data-slot="sidebar"]').getByRole('link', { name, exact: true })
const drawer = (page: Page) => page.locator('[data-slot="record-drawer"]')
const kpi = (page: Page, label: string) => page.locator(`[data-slot="kpi-card"][aria-label="${label}"]`)
const kpiValue = (page: Page, label: string) => kpi(page, label).locator('[data-slot="kpi-value"]')
/** "1,234" as a number. */
const count = (text: string) => Number(text.replace(/[^\d]/g, ''))
/** "45 of 120" as [45, 120]. */
const pair = (text: string) => (/^([\d,]+) of ([\d,]+)$/.exec(text.trim()) ?? []).slice(1).map(count)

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

/** Checks in the first name still expected at the door, and says who it was. */
async function checkInFirstExpected(page: Page) {
  const row = page.locator('[data-slot="door-entry"][data-status="registered"]').first()
  const id = (await row.getAttribute('data-entry-id')) ?? ''
  const plusOnes = Number((await row.getAttribute('data-plus-ones')) ?? '0')
  const name = ((await row.getByRole('button').getAttribute('aria-label')) ?? '').replace(/^Check in /, '')
  expect(name).not.toBe('')
  const entry = page.locator(`[data-slot="door-entry"][data-entry-id="${id}"]`)
  await entry.getByRole('button', { name: `Check in ${name}` }).click()
  await expect(entry).toHaveAttribute('data-status', 'checked-in')
  return { id, name, plusOnes, entry }
}

test.describe('AIDEA Nightclub for the Venue Manager', () => {
  test.beforeEach(async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 })
    await startAs(page, 'venue-manager')
  })

  test('Klub Orbita is complete: every navigation item opens a populated screen', async ({ page }) => {
    test.slow()
    const problems = watch(page)
    await page.goto(`${CLUB}?${NIGHT}`)
    await shellReady(page)
    await expect.poll(() => page.evaluate(() => document.documentElement.dataset.accent)).toBe('nightclub')
    await expect(clubLinks(page)).toHaveText(CLUB_NAVIGATION)
    for (const label of CLUB_NAVIGATION) {
      await sidebarLink(page, label).click()
      await expectPopulated(page, label)
      await noHorizontalOverflow(page)
    }
    expect(problems).toEqual([])
  })

  test('Tonight: attendance against capacity, ticket sales and entry scans apart, the three stories and where they lead', async ({ page }) => {
    const problems = watch(page)
    await page.goto(`${CLUB}?${NIGHT}`)
    const tonight = page.locator('[data-slot="nightclub-tonight"]')
    for (const label of ['Attendance', 'Guest-list arrivals', 'Tickets sold', 'Entry scans', 'VIP arrivals', 'Bar sales']) await expect(kpi(page, label), label).toHaveAttribute('data-status', 'ready')
    // Sales and scans are two figures, and both carry the freshness of the ticketing import.
    expect(count(await kpiValue(page, 'Entry scans').innerText())).toBeLessThan(count(await kpiValue(page, 'Tickets sold').innerText()))
    await expect(kpi(page, 'Entry scans').locator('[data-slot="freshness-chip"]')).toContainText('Ticketing import')
    await kpi(page, 'Attendance').getByRole('button', { name: 'About Attendance' }).click()
    await expect(page.locator('[data-slot="definition-popover"]')).toContainText('18:00 to 06:00')
    await page.keyboard.press('Escape')
    await expect(tonight.getByRole('region', { name: 'Arrivals by hour' }).locator('[data-slot="column-chart"]')).toBeVisible()
    await expect(tonight.getByRole('region', { name: 'Incidents tonight' })).toBeVisible()

    // The three planted stories, in what needs attention and in the notifications.
    const attention = tonight.getByRole('region', { name: 'Needs attention' })
    const stories = [/Last Saturday's event stock is not reconciled/, /Guest-list no-show rate of promoter Bruno Jelić is 41%/, /Vodka predicted to run out (tonight|before Saturday)/]
    for (const story of stories) await expect(attention.getByRole('link', { name: story }), String(story)).toBeVisible()
    await page.locator('[data-slot="notifications-trigger"]').click()
    for (const story of stories) await expect(page.getByRole('dialog').getByRole('link', { name: story }), String(story)).toBeVisible()
    await page.keyboard.press('Escape')

    // Each opens its record.
    await attention.getByRole('link', { name: stories[0] }).click()
    await expect(page).toHaveURL(/\/unit\/klub-orbita\/inventory\?allocation=/)
    await expect(drawer(page)).toContainText(/not reconciled/i)
    await expect(drawer(page).getByRole('tab')).not.toHaveCount(0)
    await page.keyboard.press('Escape')

    await sidebarLink(page, 'Tonight').click()
    await attention.getByRole('link', { name: stories[1] }).click()
    await expect(page).toHaveURL(/\/unit\/klub-orbita\/promoters\?record=/)
    await expect(drawer(page)).toContainText('Bruno Jelić')
    await expect(drawer(page)).toContainText('High no-show rate')
    await page.keyboard.press('Escape')

    await sidebarLink(page, 'Tonight').click()
    await attention.getByRole('link', { name: stories[2] }).click()
    await expect(page).toHaveURL(/\/unit\/klub-orbita\/inventory\?record=/)
    await expect(drawer(page)).toContainText(/Vodka/)
    expect(problems).toEqual([])
  })

  test('Tonight updates when the Host checks a guest in at the door', async ({ page }) => {
    const problems = watch(page)
    await page.goto(`${CLUB}?${NIGHT}`)
    await expect(kpi(page, 'Guest-list arrivals')).toHaveAttribute('data-status', 'ready')
    const [arrived, registered] = pair(await kpiValue(page, 'Guest-list arrivals').innerText())
    const attendance = count(await kpiValue(page, 'Attendance').innerText())

    await switchPersona(page, 'Host')
    await expect(page).toHaveURL(new RegExp(`${CLUB}/guest-lists`))
    const { plusOnes } = await checkInFirstExpected(page)

    await switchPersona(page, 'Venue Manager')
    await expect(page).toHaveURL(new RegExp(`${CLUB}$`))
    await expect(kpiValue(page, 'Guest-list arrivals')).toHaveText(`${arrived + 1} of ${registered}`)
    await expect.poll(async () => count(await kpiValue(page, 'Attendance').innerText())).toBe(attendance + 1 + plusOnes)
    expect(problems).toEqual([])
  })

  test('Events: the calendar on the shared scheduler, the list, and the event page with its tabs and review', async ({ page }) => {
    const problems = watch(page)
    await page.goto(`${CLUB}/events?${NIGHT}`)
    const grid = page.locator('[data-slot="scheduler-grid"]')
    await expect(grid.locator('button[aria-label]').first()).toBeVisible()
    await page.getByRole('tab', { name: /^List/ }).click()
    const list = page.getByRole('table', { name: 'Events' })
    await expect(list.locator('thead')).toContainText('Tickets sold')
    await expect(list.locator('thead')).toContainText('Entry scans')
    await page.getByRole('combobox', { name: 'Status' }).click()
    await page.getByRole('option', { name: 'Live', exact: true }).click()
    await expect(list.locator('tbody tr')).toHaveCount(1)
    await list.locator('tbody tr').first().click()
    await expect(page).toHaveURL(/\/unit\/klub-orbita\/events\/[^/?]+/)
    const event = page.locator('[data-slot="nightclub-event"]')
    for (const tab of ['Overview', 'Guest lists', 'VIP', 'Promoters', 'Budget', 'Review']) await expect(event.getByRole('tab', { name: new RegExp(`^${tab}`) }), tab).toBeVisible()
    await event.getByRole('tab', { name: 'Review' }).click()
    await expect(event).toContainText('The review opens once the night is over')

    // Last Saturday's review: the stock that was never counted back, and the way to it.
    await page.getByRole('link', { name: 'All events' }).click()
    await page.getByRole('tab', { name: /^List/ }).click()
    await page.getByLabel('Search Events').fill('Sat 28 Nov 2026')
    await page.getByRole('table', { name: 'Events' }).locator('tbody tr').first().click()
    await event.getByRole('tab', { name: 'Review' }).click()
    await expect(event.locator('[data-slot="event-stock"]')).toContainText('Event stock is not reconciled')
    for (const label of ['Contribution', 'Revenue per guest', 'Cost per guest', 'Break-even guests']) await expect(kpi(page, label), label).toHaveAttribute('data-status', 'ready')
    await event.getByRole('link', { name: 'Open the allocation' }).click()
    await expect(page).toHaveURL(/\/unit\/klub-orbita\/inventory\?tab=allocation&allocation=/)
    await expect(drawer(page)).toContainText(/not reconciled/i)
    expect(problems).toEqual([])
  })

  test('Guest lists: the lists of the night, a list with its names and the fixed note, a guest added to the next night', async ({ page }) => {
    const problems = watch(page)
    await page.goto(`${CLUB}/guest-lists?${NIGHT}`)
    const screen = page.locator('[data-slot="nightclub-guest-lists"]')
    await expect(screen.locator('[data-slot="not-proof"]')).toHaveText(NOT_PROOF)
    for (const label of ['Names on the lists', 'Guest-list arrivals', 'No-show rate']) await expect(kpi(page, label), label).toHaveAttribute('data-status', 'ready')
    const lists = page.getByRole('table', { name: 'Guest lists of the event' })
    await lists.locator('tbody tr').filter({ hasText: 'General list' }).click()
    await expect(page).toHaveURL(/[?&]list=/)
    await expect(drawer(page).locator('[data-slot="not-proof"]')).toHaveText(NOT_PROOF)
    await expect(drawer(page).locator('[data-slot="list-names"] li').first()).toBeVisible()
    // Tonight's lists closed at 22:00: no name is added to them any more.
    await expect(drawer(page).getByRole('button', { name: 'Add guest to this list' })).toHaveCount(0)
    await page.keyboard.press('Escape')

    // The check-in tab is the door's view of tonight.
    await page.getByRole('tab', { name: 'Check-in' }).click()
    await expect(page.locator('[data-slot="door-check-in"] [data-slot="not-proof"]')).toHaveText(NOT_PROOF)

    // Tomorrow's lists are open.
    await page.getByRole('combobox', { name: 'Event' }).click()
    await page.getByRole('option', { name: /^Sat 5 Dec 2026 · / }).click()
    await expect(page.getByRole('tab', { name: 'Check-in' })).toHaveCount(0)
    await lists.locator('tbody tr').filter({ hasText: 'General list' }).click()
    await drawer(page).getByRole('button', { name: 'Add guest to this list' }).click()
    const dialog = page.getByRole('dialog', { name: 'Add a guest' })
    await dialog.getByLabel('Name').fill('Iva Novak')
    await dialog.getByLabel('Plus-ones').fill('2')
    await dialog.getByRole('button', { name: 'Add guest' }).click()
    await expect(page.getByText('Iva Novak is on General list')).toBeVisible()
    await expect(drawer(page).locator('[data-slot="list-names"]')).toContainText('Iva Novak +2')

    // The same name twice is refused, with the reason.
    await drawer(page).getByRole('button', { name: 'Add guest to this list' }).click()
    await dialog.getByLabel('Name').fill('Iva Novak')
    await dialog.getByRole('button', { name: 'Add guest' }).click()
    await expect(dialog.getByRole('alert')).toContainText('Iva Novak is already on General list')
    await dialog.getByRole('button', { name: 'Cancel' }).click()
    await expect(dialog).toBeHidden()
    expect(problems).toEqual([])
  })

  test('VIP tables: the floor on the shared plan, a party marked as arrived; minimum spend is information only', async ({ page }) => {
    const problems = watch(page)
    await page.goto(`${CLUB}/vip?${NIGHT}`)
    await expect(page.locator('[data-slot="floor-plan"]')).toBeVisible()
    await expect(page.getByRole('region', { name: 'Packages' })).toContainText('Minimum spend and deposits are information only')
    const arrivals = pair(await kpiValue(page, 'VIP arrivals').innerText())
    const confirmed = page.getByRole('table', { name: 'VIP reservations' }).locator('tbody tr').filter({ hasText: 'Confirmed' }).first()
    await confirmed.click()
    await expect(page).toHaveURL(/[?&]record=/)
    const flow = drawer(page).locator('[data-slot="reservation-status-flow"]')
    await expect(flow).toHaveAttribute('data-current', 'confirmed')
    await drawer(page).getByRole('tab', { name: 'Package' }).click()
    await expect(drawer(page)).toContainText('is a reference figure only: nothing is charged here')
    await expect(drawer(page)).toContainText('Deposits are information only')
    await drawer(page).getByRole('tab', { name: 'Status' }).click()
    await flow.getByRole('button', { name: 'Mark as arrived' }).click()
    await expect(flow).toHaveAttribute('data-current', 'arrived')
    await expect(kpiValue(page, 'VIP arrivals')).toHaveText(`${arrivals[0] + 1} of ${arrivals[1]}`)
    // No payment step anywhere in the flow.
    await expect(flow.getByRole('button', { name: /pay|charge|deposit/i })).toHaveCount(0)
    expect(problems).toEqual([])
  })

  test('Ticketing, Promoters and Security: sales apart from scans, the flagged promoter, an incident with its zone', async ({ page }) => {
    const problems = watch(page)
    await page.goto(`${CLUB}/ticketing?${NIGHT}`)
    for (const label of ['Tickets sold', 'Entry scans', 'Scan-through', 'Ticket no-shows', 'Ticket revenue']) await expect(kpi(page, label), label).toHaveAttribute('data-status', 'ready')
    await expect(page.locator('[data-slot="page-header"] [data-slot="freshness-chip"]')).toContainText('Ticketing import')
    await expect(page.getByRole('table', { name: 'Ticket tiers' }).locator('tbody tr').first()).toBeVisible()

    await sidebarLink(page, 'Promoters').click()
    const flagged = page.getByRole('table', { name: 'Promoters' }).locator('tbody tr').filter({ hasText: 'Flagged' })
    await expect(flagged).toHaveCount(1)
    await expect(flagged).toContainText('Bruno Jelić')
    await expect(flagged).toContainText('41%')
    await expect(kpi(page, 'Estimated commission').locator('[data-slot="status-chip"]')).toHaveText('Estimate')

    await sidebarLink(page, 'Security and incidents').click()
    await expect(page.getByRole('table', { name: 'Incidents' }).locator('tbody tr').first()).toBeVisible()
    await page.getByRole('button', { name: 'Report incident' }).click()
    const report = page.getByRole('dialog', { name: 'Report an incident' })
    await report.getByLabel('What happened?').fill('Glass broken at the terrace bar')
    await report.getByRole('combobox', { name: 'Category' }).click()
    await page.getByRole('option', { name: 'Property damage', exact: true }).click()
    await report.getByRole('combobox', { name: 'Zone (optional)' }).click()
    await page.getByRole('option', { name: 'Terrace Bar', exact: true }).click()
    await report.getByRole('button', { name: 'Report incident' }).click()
    await expect(page.getByText('Incident reported: Glass broken at the terrace bar')).toBeVisible()
    await page.getByLabel('Search Incidents').fill('Glass broken')
    await expect(page.getByRole('table', { name: 'Incidents' }).locator('tbody tr')).toContainText('Terrace Bar')

    await page.getByRole('tab', { name: 'Analysis' }).click()
    for (const region of ['By hour of the night', 'By category', 'By zone', 'By severity']) await expect(page.getByRole('region', { name: region }), region).toBeVisible()
    await expect(page.getByRole('region', { name: 'By zone' })).toContainText('Terrace Bar')
    await expect(page.getByRole('table', { name: 'Incidents by night' }).locator('tbody tr').first()).toBeVisible()
    expect(problems).toEqual([])
  })

  test('the shared modules in nightclub configuration: event allocation, sales by event, event profitability, event shifts', async ({ page }) => {
    const problems = watch(page)
    await page.goto(`${CLUB}/inventory?tab=allocation&${NIGHT}`)
    const allocations = page.getByRole('table', { name: 'Event allocation' })
    await expect(allocations.locator('tbody tr').filter({ hasText: /not reconciled/i })).toHaveCount(1)

    await sidebarLink(page, 'Analytics').click()
    await expect(page.getByRole('heading', { level: 1, name: 'Analytics' })).toBeVisible()
    await page.getByRole('combobox', { name: 'Break down by' }).click()
    await page.getByRole('option', { name: 'By event', exact: true }).click()
    await expect(page.getByRole('list', { name: 'Sales by event' }).locator('li').first()).toBeVisible()

    // Every shift of the week is worked for a night: tonight's event is on the schedule.
    await sidebarLink(page, 'Tonight').click()
    await page.getByRole('link', { name: 'Open the event' }).click()
    await expect(page.locator('[data-slot="nightclub-event"]')).toBeVisible()
    await expect(page.getByRole('heading', { level: 1 })).not.toHaveText('Event')
    const tonight = (await page.getByRole('heading', { level: 1 }).innerText()).trim()
    expect(tonight).not.toBe('')
    await sidebarLink(page, 'Schedule').click()
    await expect(page.locator(`[data-slot="scheduler-grid"] [aria-label*=" · ${tonight}, "]`).first()).toBeVisible()

    await sidebarLink(page, 'Finance').click()
    const profitability = page.locator('[data-slot="event-profitability"]')
    await expect(profitability.getByRole('table', { name: 'Event profitability' }).locator('tbody tr').first()).toBeVisible()
    await profitability.getByRole('table', { name: 'Event profitability' }).locator('tbody tr a').first().click()
    await expect(page).toHaveURL(/\/unit\/klub-orbita\/events\/[^/?]+/)
    await expect(page.locator('[data-slot="nightclub-event"]')).toBeVisible()
    expect(problems).toEqual([])
  })
})

test.describe('the door on a phone, 390 px', () => {
  test.beforeEach(async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 })
    await startAs(page, 'host')
  })

  test('the Host checks a guest in; the tally goes up; checking the same name again warns', async ({ page }) => {
    const problems = watch(page)
    await page.goto(`${CLUB}?${NIGHT}`)
    await expect(page).toHaveURL(new RegExp(`${CLUB}/guest-lists`))
    await expect(page.getByRole('heading', { level: 1, name: 'Guest lists' })).toBeVisible()
    const door = page.locator('[data-slot="door-check-in"]')
    await expect(door.locator('[data-slot="not-proof"]')).toHaveText(NOT_PROOF)
    await expect(kpi(page, 'Guest-list arrivals')).toHaveAttribute('data-status', 'ready')
    const [arrived, registered] = pair(await kpiValue(page, 'Guest-list arrivals').innerText())
    await noHorizontalOverflow(page)

    // Search the name, as the door does.
    const first = door.locator('[data-slot="door-entry"][data-status="registered"]').first()
    const name = ((await first.getByRole('button').getAttribute('aria-label')) ?? '').replace(/^Check in /, '')
    const id = (await first.getAttribute('data-entry-id')) ?? ''
    await page.getByLabel('Search tonight’s guest lists by name').fill(name)
    const entry = door.locator(`[data-slot="door-entry"][data-entry-id="${id}"]`)
    await expect(entry).toBeVisible()
    const button = entry.getByRole('button', { name: `Check in ${name}` })
    expect((await button.boundingBox())?.height ?? 0).toBeGreaterThanOrEqual(44)
    await button.click()
    await expect(entry).toHaveAttribute('data-status', 'checked-in')
    await expect(entry.getByRole('status')).toContainText(`${name} checked in`)
    await expect(entry.getByRole('status')).toContainText('23:30')
    await expect(kpiValue(page, 'Guest-list arrivals')).toHaveText(`${arrived + 1} of ${registered}`)

    // The same name again: nothing changes, and the door is warned on the row.
    await button.click()
    await expect(entry.getByRole('alert')).toContainText(`Already checked in. ${name} was already checked in at 23:30 by Nika Šimić.`)
    await expect(kpiValue(page, 'Guest-list arrivals')).toHaveText(`${arrived + 1} of ${registered}`)
    await noHorizontalOverflow(page)

    // A name that is on no list.
    await page.getByLabel('Search tonight’s guest lists by name').fill('Nobody Atall')
    await expect(door).toContainText('No name matches “Nobody Atall”')
    expect(problems).toEqual([])
  })

  test('the Host has the door and nothing else: no other night, no incidents, no stock, nothing waiting', async ({ page }) => {
    const problems = watch(page)
    await page.goto(`${CLUB}?${NIGHT}`)
    await expect(page).toHaveURL(new RegExp(`${CLUB}/guest-lists`))
    // The lists of tonight only: no event picker and no list management.
    await expect(page.getByRole('combobox', { name: 'Event' })).toHaveCount(0)
    await expect(page.getByRole('button', { name: 'Add guest' })).toHaveCount(0)
    await page.locator('[data-slot="notifications-trigger"]').click()
    await expect(page.getByText('You are all caught up')).toBeVisible()
    await page.keyboard.press('Escape')
    expect(problems).toEqual([])
    for (const path of ['events', 'vip', 'security', 'promoters', 'ticketing', 'inventory', 'guests', 'finance']) {
      await page.goto(`${CLUB}/${path}`)
      await expect(page.locator('[data-slot="no-access"]'), path).toBeVisible()
    }
  })
})

test.describe('the Promoter', () => {
  test.beforeEach(async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 })
  })

  test('sees assigned events and their own lists, registers a guest, and cannot reach another list by its address', async ({ page }) => {
    // Another promoter's list of tonight, as the Venue Manager sees it.
    await startAs(page, 'venue-manager')
    await page.goto(`${CLUB}/guest-lists?${NIGHT}`)
    await page.getByRole('table', { name: 'Guest lists of the event' }).locator('tbody tr').filter({ hasText: "'s list" }).filter({ hasNotText: 'Ante Matić' }).first().click()
    await expect(page).toHaveURL(/[?&]list=/)
    const other = new URL(page.url()).searchParams.get('list') ?? ''
    expect(other).not.toBe('')
    await expect(drawer(page).locator('[data-slot="list-names"]')).toBeVisible()
    await page.keyboard.press('Escape')

    const problems = watch(page)
    await switchPersona(page, 'Promoter')
    await expect(page).toHaveURL(new RegExp(`${CLUB}/promoters`))
    await expect(clubLinks(page)).toHaveText(['Promoters'])
    const portal = page.locator('[data-slot="promoter-portal"]')
    await expect(portal).toContainText('Ante Matić')
    await expect(portal.getByRole('region', { name: 'My events' }).locator('li').first()).toBeVisible()
    // Figures about every promoter are not theirs.
    await expect(page.getByRole('table', { name: 'Promoters' })).toHaveCount(0)
    await expect(portal).not.toContainText('Bruno Jelić')

    // A guest is registered on their next open list, which then opens with the name and the fixed note.
    const next = portal.getByRole('region', { name: 'My events' }).locator('li').filter({ has: page.getByRole('button', { name: 'Register guest' }) }).first()
    await next.getByRole('button', { name: 'Register guest' }).click()
    const dialog = page.getByRole('dialog', { name: 'Register a guest' })
    await dialog.getByLabel('Name').fill('Marta Babić')
    await dialog.getByRole('button', { name: 'Register guest' }).click()
    await expect(page.getByText(/^Marta Babić is on Ante Matić's list$/)).toBeVisible()
    await expect(dialog).toBeHidden()
    await next.getByRole('button', { name: /^Open your list for / }).click()
    await expect(drawer(page).locator('[data-slot="not-proof"]')).toHaveText(NOT_PROOF)
    await expect(drawer(page).locator('[data-slot="list-names"]')).toContainText('Marta Babić')
    await page.keyboard.press('Escape')

    // My lists: their own lists and no other, each opening the same way.
    await portal.getByRole('tab', { name: /^My lists/ }).click()
    const mine = page.getByRole('table', { name: 'My lists' }).locator('tbody tr')
    await expect(mine.first()).toBeVisible()
    await expect(mine.filter({ hasNotText: "Ante Matić's list" })).toHaveCount(0)
    await mine.first().click()
    await expect(drawer(page)).toContainText("Ante Matić's list")
    await expect(drawer(page).locator('[data-slot="not-proof"]')).toHaveText(NOT_PROOF)
    await page.keyboard.press('Escape')
    expect(problems).toEqual([])

    // Another promoter's list by its address: not found, and nothing of it is shown.
    await page.goto(`${CLUB}/promoters?list=${encodeURIComponent(other)}&${NIGHT}`)
    await expect(drawer(page)).toContainText('This list is not in the sample data')
    await expect(drawer(page).locator('[data-slot="list-names"]')).toHaveCount(0)
    await page.keyboard.press('Escape')
    for (const path of ['guest-lists', `guest-lists?list=${encodeURIComponent(other)}`, 'events', 'vip', 'security', 'ticketing']) {
      await page.goto(`${CLUB}/${path}`)
      await expect(page.locator('[data-slot="no-access"]'), path).toBeVisible()
    }
  })
})

test.describe('on a phone, 390 px', () => {
  test.beforeEach(async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 })
    await startAs(page, 'venue-manager')
  })

  test('the nightclub screens hold at 390 px', async ({ page }) => {
    test.slow()
    await page.goto(`${CLUB}?${NIGHT}`)
    const open = page.getByRole('link', { name: 'Open the event' })
    await expect(open).toBeVisible()
    const eventPath = ((await open.getAttribute('href')) ?? '').replace(`${CLUB}/`, '')
    expect(eventPath).toMatch(/^events\//)

    for (const [path, slot] of [
      ['', 'nightclub-tonight'],
      ['events', 'nightclub-events'],
      ['events?tab=list', 'nightclub-events'],
      [eventPath, 'nightclub-event'],
      [`${eventPath}?tab=lists`, 'nightclub-event'],
      [`${eventPath}?tab=budget`, 'nightclub-event'],
      ['guest-lists', 'nightclub-guest-lists'],
      ['guest-lists?tab=check-in', 'door-check-in'],
      ['vip', 'nightclub-vip'],
      ['promoters', 'nightclub-promoters'],
      ['ticketing', 'nightclub-ticketing'],
      ['security', 'nightclub-security'],
      ['security?tab=analysis', 'nightclub-security'],
      ['menu', 'nightclub-bar-menu'],
      ['menu?tab=portfolio', 'nightclub-bar-menu'],
      ['inventory?tab=allocation', 'inventory'],
      ['finance', 'event-profitability'],
      ['team/schedule', 'schedule'],
    ]) {
      await page.goto(`${CLUB}/${path}${path.includes('?') ? '&' : '?'}${NIGHT}`)
      await expect(page.locator(`[data-slot="${slot}"]`).first(), path).toBeVisible()
      await expect(page.locator('main [data-slot="loading"]'), path).toHaveCount(0)
      await expect(page.locator('[data-slot="not-built-yet"]'), path).toHaveCount(0)
      await expect(page.locator('main [data-slot="error-state"]'), path).toHaveCount(0)
      await noHorizontalOverflow(page)
    }
  })
})
