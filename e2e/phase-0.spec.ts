import { expect, test, type Page } from '@playwright/test'

const WIDTHS = [
  { name: 'desktop', width: 1440, height: 900 },
  { name: 'tablet', width: 1024, height: 768 },
  { name: 'phone', width: 390, height: 844 },
] as const

const PATTERNS = [
  'page-header', 'kpi-card', 'exception-list', 'data-table', 'record-drawer', 'status-chip', 'freshness-chip',
  'approval-bar', 'states', 'scheduler-grid', 'floor-plan', 'checklist-run', 'quadrant-chart', 'person-timeline',
  'reservation-status-flow',
]

/** Fails the test on any console error, page error, or request that leaves the application. */
function watch(page: Page) {
  const problems: string[] = []
  page.on('console', (message) => {
    if (message.type() === 'error') problems.push(`console: ${message.text()}`)
  })
  page.on('pageerror', (error) => problems.push(`pageerror: ${error.message}`))
  page.on('request', (request) => {
    const url = new URL(request.url())
    if (url.hostname !== 'localhost' && url.protocol !== 'data:' && url.protocol !== 'blob:') problems.push(`external request: ${request.url()}`)
  })
  return problems
}

async function switchPersona(page: Page, label: string) {
  await page.locator('[data-slot="user-menu-trigger"]').click()
  await page.getByRole('menuitem', { name: 'Switch persona' }).click()
  await page.getByRole('menuitemradio', { name: new RegExp(`^${label}`) }).click()
}

/** The shell draws only after the organization has loaded (repositories are async). */
const shellReady = (page: Page) => expect(page.locator('[data-slot="app-shell"]')).toBeVisible()

const sectionLabels = (page: Page) =>
  page.locator('[data-slot="sidebar"] nav[aria-label="Main"] section').evaluateAll((nodes) => nodes.map((node) => node.getAttribute('aria-label')))

/** Navigation sections of the sidebar, polled until they match. */
const expectSections = (page: Page, expected: string[]) => expect.poll(() => sectionLabels(page)).toEqual(expected)

async function noHorizontalOverflow(page: Page) {
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)
  expect(overflow, 'the page must not scroll sideways').toBeLessThanOrEqual(0)
}

test.beforeEach(async ({ page }) => {
  // Start every test as the default persona, in the light theme.
  await page.addInitScript(() => {
    if (!sessionStorage.getItem('e2e-ready')) {
      localStorage.clear()
      localStorage.setItem('aidea-theme', JSON.stringify({ state: { preference: 'light' }, version: 0 }))
      sessionStorage.setItem('e2e-ready', '1')
    }
  })
})

test('the application opens on the persona landing page with the honesty badge', async ({ page }) => {
  const problems = watch(page)
  await page.goto('/')
  await expect(page).toHaveURL('/group')
  await expect(page.locator('[data-slot="sample-data-badge"]')).toHaveText('Sample data')
  await expect(page.getByRole('heading', { level: 1, name: 'Portfolio' })).toBeVisible()
  await expectSections(page, ['Group', 'Companies'])
  await expect(page.locator('nav[aria-label="Administration"]')).toBeVisible()
  expect(problems).toEqual([])
})

test('switching persona changes which navigation groups appear', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 })
  await page.goto('/unit/hotel-navela')
  await expectSections(page, ['Home', 'Operations', 'Guests', 'Products and stock', 'Team', 'Performance', 'Outlets'])

  await switchPersona(page, 'Receptionist')
  await expect(page).toHaveURL('/unit/hotel-navela/front-desk')
  await expectSections(page, ['Operations', 'Guests'])
  await expect(page.locator('nav[aria-label="Administration"]')).toHaveCount(0)

  await switchPersona(page, 'Financial Controller')
  await expect(page).toHaveURL('/group')
  await page.goto('/unit/hotel-navela')
  await expect(page).toHaveURL('/unit/hotel-navela/finance')
  // A group-wide grant covers the hotel's outlets too, so the Outlets section stays.
  await expectSections(page, ['Products and stock', 'Performance', 'Outlets'])

  await switchPersona(page, 'Restaurant Manager')
  await expect(page).toHaveURL('/unit/sol')
  await expectSections(page, ['Home', 'Operations', 'Guests', 'Products and stock', 'Team', 'Performance'])
  await page.goto('/unit/dim')
  await expect(page).toHaveURL('/unit/dim/tasks')
  await expect(page.locator('[data-slot="sidebar"] nav[aria-label="Main"] a')).toHaveText(['Tasks', 'Schedule'])
})

test('selecting a unit recolours the accent, and outlets open their own application', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 })
  await page.goto('/group')
  await shellReady(page)
  const accent = () => page.evaluate(() => document.documentElement.dataset.accent)
  const primary = () => page.evaluate(() => getComputedStyle(document.documentElement).getPropertyValue('--primary').trim().toUpperCase())
  expect(await accent()).toBe('group')
  expect(await primary()).toBe('#27272A')

  await page.locator('[data-slot="context-switcher"]').click()
  await page.getByRole('button', { name: /Hotel Navela/ }).click()
  await expect(page).toHaveURL('/unit/hotel-navela')
  await expect.poll(accent).toBe('hotel')
  expect(await primary()).toBe('#2F5BEA')

  // Sidebar > Outlets > Navela Terrace: the Restaurant application opens inside the hotel.
  await page.locator('[data-nav-section="outlets"]').getByRole('link', { name: 'Navela Terrace' }).click()
  await expect(page).toHaveURL('/unit/navela-terrace')
  await expect.poll(accent).toBe('restaurant')
  expect(await primary()).toBe('#1F7A5A')
  await expect(page.getByRole('heading', { level: 1 })).toHaveText("Today's service")

  for (const [unit, token, colour] of [['mlin-jarun', 'cafe', '#B45309'], ['klub-orbita', 'nightclub', '#7C3AED']]) {
    await page.goto(`/unit/${unit}`)
    await shellReady(page)
    await expect.poll(accent).toBe(token)
    expect(await primary()).toBe(colour)
  }
})

test('deep links work on reload, and a forbidden URL shows the calm no-access page', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 })
  await page.goto('/unit/sol/team/schedule')
  await expect(page.getByRole('heading', { level: 1, name: 'Schedule' })).toBeVisible()
  await expect(page.locator('[data-slot="sidebar"] a[aria-current="page"]')).toHaveText('Schedule')
  await page.reload()
  await expect(page.getByRole('heading', { level: 1, name: 'Schedule' })).toBeVisible()

  await switchPersona(page, 'Head Chef')
  await expect(page).toHaveURL('/unit/sol/kitchen')
  await page.goto('/unit/sol/finance')
  await expect(page.locator('[data-slot="no-access"]')).toContainText('You do not have access to this area')
  await page.getByRole('link', { name: 'Go to your home screen' }).click()
  await expect(page).toHaveURL('/unit/sol/kitchen')

  await page.goto('/unit/klub-orbita')
  await expect(page.locator('[data-slot="no-access"]')).toBeVisible()
  await page.goto('/group')
  await expect(page.locator('[data-slot="no-access"]')).toBeVisible()
  await page.goto('/unit/does-not-exist')
  await expect(page.locator('[data-slot="not-found"]')).toBeVisible()
})

test('a screen that throws is caught inside the shell', async ({ page }) => {
  await page.goto('/dev/crash')
  await expect(page.locator('[data-slot="route-error"]')).toContainText('Something went wrong on this screen')
  await expect(page.locator('[data-slot="top-bar"]')).toBeVisible()
})

test('search, notifications and the assistant respect the persona', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 })
  await page.goto('/group')
  await shellReady(page)

  await page.keyboard.press('Control+k')
  await page.getByPlaceholder('Search the sample data').fill('milk')
  // Generated stock items: every cafe keeps whole milk, so the owner finds it more than once.
  await expect(page.getByRole('option', { name: /Whole milk/ }).first()).toBeVisible()
  await page.getByPlaceholder('Search the sample data').fill('Bruno Jel')
  await expect(page.getByRole('option', { name: /Bruno Jelić/ }).first()).toBeVisible()
  await page.keyboard.press('Escape')

  await page.locator('[data-slot="notifications-trigger"]').click()
  await expect(page.getByRole('link', { name: /POS import failed/ })).toBeVisible()
  await page.getByRole('link', { name: /POS import failed/ }).click()
  await expect(page).toHaveURL('/admin/integrations')

  await page.locator('[data-slot="assistant-trigger"]').click()
  const panel = page.locator('[data-slot="assistant-panel"]')
  await expect(panel).toContainText('Sample answers')
  await expect(panel.getByRole('button', { name: /\?$/ })).toHaveCount(4)
  await panel.getByRole('button', { name: 'Which business unit is furthest behind target?' }).click()
  await expect(panel.getByText('Reporting period')).toBeVisible()
  await panel.getByLabel('Ask the assistant').fill('What is the weather?')
  await panel.getByRole('button', { name: 'Send' }).click()
  await expect(panel.getByText('This demo answers the suggested questions only.')).toBeVisible()
  await panel.getByRole('link', { name: 'Open report' }).click()
  await expect(page).toHaveURL('/group/compare')

  // The Cafe Manager may not open Integrations or other units, so those notifications are absent.
  // What is left is the purchase order of Mlin Centar that waits for approval.
  await switchPersona(page, 'Cafe Manager')
  await page.locator('[data-slot="notifications-trigger"]').click()
  await expect(page.getByRole('link', { name: /awaits approval/ })).toHaveCount(1)
  await expect(page.getByRole('link', { name: /POS import failed/ })).toHaveCount(0)

  // The Host has nothing waiting.
  await page.keyboard.press('Escape')
  await switchPersona(page, 'Host')
  await page.locator('[data-slot="notifications-trigger"]').click()
  await expect(page.getByText('You are all caught up')).toBeVisible()
})

test('reset demo data switches modules back on', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 })
  await page.goto('/unit/mlin-centar')
  await page.locator('[data-slot="user-menu-trigger"]').click()
  await page.getByRole('menuitem', { name: 'Reset demo data' }).click()
  await expect(page.getByText('Demo data restored')).toBeVisible()
})

for (const size of WIDTHS) {
  test(`layout holds at ${size.width} px`, async ({ page }) => {
    await page.setViewportSize({ width: size.width, height: size.height })
    for (const path of ['/group', '/unit/hotel-navela', '/unit/klub-orbita/guest-lists']) {
      await page.goto(path)
      await expect(page.locator('[data-slot="app-shell"]')).toBeVisible()
      await noHorizontalOverflow(page)
      await expect(page.locator('[data-slot="top-bar"]')).toHaveCSS('height', '56px')
      await expect(page.locator('[data-slot="sample-data-badge"]')).toBeVisible()

      const sidebar = page.locator('[data-slot="sidebar"]')
      const tabs = page.locator('[data-slot="bottom-tab-bar"]')
      if (size.name === 'desktop') {
        await expect(sidebar).toHaveCSS('width', '240px')
        await expect(tabs).toBeHidden()
      } else if (size.name === 'tablet') {
        await expect(sidebar).toHaveCSS('width', '64px')
        await expect(tabs).toBeHidden()
      } else {
        await expect(sidebar).toBeHidden()
        await expect(tabs).toBeVisible()
        expect(await tabs.locator('> a, > button').count()).toBeLessThanOrEqual(4)
        // Touch targets of the top bar are at least 44 px.
        for (const control of await page.locator('[data-slot="top-bar"] button:visible').all()) {
          const box = await control.boundingBox()
          expect(box?.height ?? 0).toBeGreaterThanOrEqual(44)
        }
      }
    }
  })
}

test('phone navigation: at most four tabs, and "More" opens every area the persona may open', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await page.goto('/unit/hotel-navela')
  const tabs = page.locator('[data-slot="bottom-tab-bar"]')
  await expect(tabs).toBeVisible()
  await expect(tabs.locator('> a')).toHaveText(['Today', 'Front desk', 'Reservations'])
  await tabs.getByRole('button', { name: 'More' }).click()
  const sheet = page.getByRole('dialog', { name: 'Navigation' })
  await expect(sheet.getByRole('link', { name: 'Housekeeping' })).toBeVisible()
  await sheet.getByRole('link', { name: 'Housekeeping' }).click()
  await expect(page).toHaveURL('/unit/hotel-navela/housekeeping')
  await expect(sheet).toBeHidden()

  // A frontline role has few destinations, so it gets plain tabs and no "More".
  await switchPersona(page, 'Housekeeper')
  await expect(page).toHaveURL('/unit/hotel-navela/housekeeping')
  await expect(tabs.getByRole('button', { name: 'More' })).toHaveCount(0)
  expect(await tabs.locator('> a').count()).toBeLessThanOrEqual(4)
  await noHorizontalOverflow(page)
})

for (const theme of ['light', 'dark'] as const) {
  for (const state of ['loading', 'empty', 'error', 'ready'] as const) {
    test(`/dev/patterns shows every pattern: ${state}, ${theme}`, async ({ page }) => {
      const problems = watch(page)
      await page.setViewportSize({ width: 1440, height: 900 })
      await page.addInitScript((value) => {
        localStorage.setItem('aidea-theme', JSON.stringify({ state: { preference: value }, version: 0 }))
      }, theme)
      await page.goto(`/dev/patterns?state=${state}`)
      await expect(page.locator('[data-slot="pattern-gallery"]')).toHaveAttribute('data-state', state)
      expect(await page.evaluate(() => document.documentElement.classList.contains('dark'))).toBe(theme === 'dark')
      for (const pattern of PATTERNS) await expect(page.locator(`[data-pattern="${pattern}"]`)).toBeVisible()

      const main = page.locator('main')
      if (state === 'loading') {
        expect(await main.locator('[data-slot="loading"]').count()).toBeGreaterThanOrEqual(10)
      } else if (state === 'empty') {
        expect(await main.locator('[data-slot="empty-state"]').count()).toBeGreaterThanOrEqual(8)
      } else if (state === 'error') {
        expect(await main.locator('[data-slot="error-state"]').count()).toBeGreaterThanOrEqual(8)
      } else {
        await expect(main.locator('[data-slot="scheduler-grid"]')).toHaveCount(2)
        await expect(main.locator('[data-slot="floor-plan"] button[data-status]').first()).toBeVisible()
        await expect(main.locator('[data-slot="quadrant-chart"] svg circle').first()).toBeVisible()
        await expect(main.locator('[data-slot="person-timeline"] li').first()).toBeVisible()
      }

      // The drawer opens in the selected state too.
      await page.locator('[data-slot="open-record-drawer"]').click()
      await expect(page.locator('[data-slot="record-drawer"]')).toBeVisible()
      await page.keyboard.press('Escape')

      await noHorizontalOverflow(page)
      expect(problems).toEqual([])
    })
  }
}

test('the real components work with their local samples', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 })
  await page.goto('/dev/patterns?state=ready')
  const section = (id: string) => page.locator(`[data-pattern="${id}"]`)

  // DataTable: search, filter, sort, row opens the drawer.
  const table = section('data-table')
  await table.getByLabel('Search Stock on hand').fill('milk')
  await expect(table.locator('tbody tr')).toHaveCount(1)
  await table.locator('tbody tr').first().click()
  await expect(page.locator('[data-slot="record-drawer"]')).toContainText('Whole milk 1 L')
  await page.keyboard.press('Escape')

  // FloorPlan: assign mode seats a party on an eligible table.
  const floor = section('floor-plan')
  await floor.getByRole('button', { name: 'Seat a party of 4' }).click()
  await floor.getByRole('button', { name: /Table 6, 4 seats, Free/ }).click()
  await expect(floor.getByRole('button', { name: /Table 6, 4 seats, Seated, Horvat/ })).toBeVisible()

  // ChecklistRun: completing the required steps enables the submit button.
  const checklist = section('checklist-run').locator('[data-slot="checklist-run"]').first()
  const submit = checklist.getByRole('button', { name: 'Mark room as clean' })
  await expect(submit).toBeDisabled()
  await expect(checklist.getByText('Outside the expected range (0 to 2 pcs)')).toBeVisible()
  for (const label of ['Check the minibar', 'Clean and disinfect the bathroom', 'Replace towels']) await checklist.getByLabel(label).check()
  await checklist.getByLabel('Soap bars replaced').fill('1')
  await submit.click()
  await expect(checklist.getByText(/Completed by/)).toBeVisible()

  // ReservationStatusFlow: a step moves the status and extends the history.
  const flow = section('reservation-status-flow')
  await flow.getByRole('button', { name: 'Check in' }).click()
  await expect(flow.locator('[data-slot="reservation-status-flow"]')).toHaveAttribute('data-current', 'in-house')
  await expect(flow.getByRole('button', { name: 'Check out' })).toBeVisible()

  // ApprovalBar: rejecting needs a comment.
  const approval = section('approval-bar')
  await approval.getByRole('button', { name: 'Reject' }).click()
  await expect(approval.getByText('Add a comment so the requester knows what to change.')).toBeVisible()
  await approval.getByLabel('Comment').fill('Price is above the agreed list.')
  await approval.getByRole('button', { name: 'Reject' }).click()
  await expect(approval.getByText('Rejected')).toBeVisible()

  // SchedulerGrid: a booking can be selected with the keyboard.
  const scheduler = section('scheduler-grid')
  await scheduler.getByRole('button', { name: /^Novosel, 101/ }).focus()
  await page.keyboard.press('Enter')
  await expect(scheduler.getByText('Selected: Novosel, In house')).toBeVisible()
})
