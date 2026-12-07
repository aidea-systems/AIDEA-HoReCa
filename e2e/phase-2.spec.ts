import { expect, test, type Page } from '@playwright/test'

import { noHorizontalOverflow, shellReady, startAs, switchPersona, watch } from './helpers'

/**
 * Phase 2: sign-in, the group layer, Administration and the group answers of
 * the assistant. The demo data lives in memory, so a test that changes it moves
 * between screens with links, never with a reload.
 */

const groupLinks = (page: Page) => page.locator('[data-nav-section="group"] a')
const unitCard = (page: Page, unitId: string) => page.locator(`[data-slot="unit-card"][data-unit="${unitId}"]`)
const sidebarLink = (page: Page, name: string) => page.locator('[data-slot="sidebar"]').getByRole('link', { name, exact: true })

test.describe('sign-in', () => {
  test('nobody is signed in at first: the application opens on the sign-in screen', async ({ page }) => {
    const problems = watch(page)
    await startAs(page, null)
    await page.goto('/group/compare')
    await expect(page).toHaveURL('/login')
    await expect(page.getByRole('heading', { level: 1, name: 'Sign in' })).toBeVisible()
    await expect(page.getByText('AIDEA HoReCa', { exact: true })).toBeVisible()
    await expect(page.locator('[data-slot="sample-data-badge"]')).toHaveText('Sample data')
    await expect(page.getByRole('list', { name: 'Personas' }).getByRole('button')).toHaveCount(11)

    // Any input is accepted, and opens the first persona.
    await page.getByLabel('Email').fill('anything at all')
    await page.getByLabel('Password').fill('x')
    await page.getByRole('button', { name: 'Sign in' }).click()
    await expect(page).toHaveURL('/group')
    await expect(page.getByRole('heading', { level: 1, name: 'Portfolio' })).toBeVisible()
    await noHorizontalOverflow(page)
    expect(problems).toEqual([])
  })

  test('"Continue as" opens each persona where they land, and "Sign out" comes back', async ({ page }) => {
    await startAs(page, null)
    await page.goto('/')
    await expect(page).toHaveURL('/login')
    await page.getByRole('button', { name: /^Hotel General Manager/ }).click()
    await expect(page).toHaveURL('/unit/hotel-navela')
    await expect(page.locator('[data-slot="persona-label"]')).toHaveCount(0)

    await page.locator('[data-slot="user-menu-trigger"]').click()
    await expect(page.locator('[data-slot="persona-label"]')).toHaveText('Hotel General Manager')
    await page.getByRole('menuitem', { name: 'Sign out' }).click()
    await expect(page).toHaveURL('/login')

    // Signed out means signed out: a deep link leads back to the sign-in screen.
    await page.goto('/unit/hotel-navela')
    await expect(page).toHaveURL('/login')
    await page.getByRole('button', { name: /^Host/ }).click()
    await expect(page).toHaveURL('/unit/klub-orbita/guest-lists')
  })

  test('the sign-in screen holds on a phone', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 })
    await startAs(page, null)
    await page.goto('/login')
    await expect(page.getByRole('list', { name: 'Personas' })).toBeVisible()
    await noHorizontalOverflow(page)
    for (const control of await page.getByRole('list', { name: 'Personas' }).getByRole('button').all()) {
      expect((await control.boundingBox())?.height ?? 0).toBeGreaterThanOrEqual(44)
    }
  })
})

test.describe('group layer', () => {
  test.beforeEach(async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 })
    await startAs(page, 'group-owner')
  })

  test('Portfolio: four headline figures, and a card per business unit grouped by company', async ({ page }) => {
    const problems = watch(page)
    await page.goto('/group')
    const headline = page.locator('[data-slot="headline-kpis"]')
    await expect(headline.locator('[data-slot="kpi-card"][data-status="ready"]')).toHaveCount(4)
    for (const label of ['Revenue against target', 'Contribution', 'Labour cost share', 'Open exceptions']) {
      await expect(headline.getByRole('region', { name: label, exact: true })).toBeVisible()
    }
    // Contribution is an estimate, and says so.
    await expect(headline.getByRole('region', { name: 'Contribution', exact: true }).locator('[data-slot="status-chip"]')).toHaveText('Estimate')
    // No label is cut short at this width.
    for (const heading of await headline.getByRole('heading', { level: 3 }).all()) {
      expect(await heading.evaluate((node) => node.scrollWidth <= node.clientWidth), 'a headline label is cut short').toBe(true)
    }

    await expect(page.locator('[data-slot="unit-card"]')).toHaveCount(9)
    await expect(page.locator('[data-company]')).toHaveCount(4)
    await expect(page.locator('[data-company="mlin-coffee"] [data-slot="unit-card"]')).toHaveCount(3)

    // Utilization is named in the words of each industry.
    await expect(unitCard(page, 'hotel-navela')).toContainText('Occupancy')
    await expect(unitCard(page, 'sol')).toContainText('Seat utilization')
    await expect(unitCard(page, 'klub-orbita')).toContainText('Capacity utilization')
    await expect(unitCard(page, 'mlin-centar')).toContainText('Estimate')
    for (const fact of ['Margin signal', 'Guest rating', 'Exceptions', 'of target']) await expect(unitCard(page, 'sol')).toContainText(fact)
    // Sol's food cost is rising (the beef story): its margin sits under plan.
    await expect(unitCard(page, 'sol')).toContainText(/below plan/i)

    // Every figure explains itself.
    await headline.getByRole('button', { name: 'About Labour cost share' }).click()
    const popover = page.locator('[data-slot="definition-popover"]')
    for (const term of ['Definition', 'Source', 'Calculated', 'Completeness']) await expect(popover).toContainText(term)
    await page.keyboard.press('Escape')
    await page.locator('[data-slot="measure-legend"]').getByRole('button', { name: 'About Margin signal' }).click()
    await expect(page.locator('[data-slot="definition-popover"]')).toContainText('On plan')
    await page.keyboard.press('Escape')

    // A card opens its unit; a company name opens the company.
    await unitCard(page, 'sol').getByRole('link', { name: 'Sol' }).click()
    await expect(page).toHaveURL('/unit/sol')
    await page.goBack()
    await page.locator('[data-company="sol-i-dim"]').getByRole('link', { name: 'Sol i Dim d.o.o.' }).click()
    await expect(page).toHaveURL('/group/companies/sol-i-dim')
    expect(problems).toEqual([])
  })

  test('Group Owner and Financial Controller see different things on the same routes', async ({ page }) => {
    await page.goto('/group')
    await expect(groupLinks(page)).toHaveText(['Portfolio', 'Compare', 'Exceptions'])
    await expect(page.getByRole('region', { name: 'Open exceptions' })).toBeVisible()
    await expect(unitCard(page, 'hotel-navela')).toContainText('Occupancy')
    await expect(page.locator('nav[aria-label="Administration"]')).toBeVisible()

    await switchPersona(page, 'Financial Controller')
    await expect(page).toHaveURL('/group')
    // The same route, the financial half: no exceptions, no utilization, no guest ratings.
    await expect(groupLinks(page)).toHaveText(['Portfolio', 'Compare'])
    await expect(page.locator('[data-slot="headline-kpis"] [data-slot="kpi-card"][data-status="ready"]')).toHaveCount(3)
    await expect(page.getByRole('region', { name: 'Open exceptions' })).toHaveCount(0)
    await expect(page.locator('[data-slot="unit-card"]')).toHaveCount(9)
    const hotel = unitCard(page, 'hotel-navela')
    await expect(hotel).toContainText('Margin signal')
    for (const hidden of ['Occupancy', 'Guest rating', 'Exceptions']) await expect(hotel).not.toContainText(hidden)
    await expect(page.locator('nav[aria-label="Administration"]')).toHaveCount(0)
    // What the controller does see keeps its freshness, the failed import included.
    await expect(unitCard(page, 'mlin-maksimir').locator('[data-slot="freshness-chip"]')).toHaveAttribute('data-state', 'failed')

    // Compare: the money is the same, the operational columns are absent.
    await sidebarLink(page, 'Compare').click()
    await expect(page.getByRole('table', { name: 'Financial measures by unit' }).locator('tbody tr')).toHaveCount(9)
    await expect(page.getByRole('tab')).toHaveText(['Financial', 'Data quality'])
    await page.getByRole('tab', { name: 'Data quality' }).click()
    const quality = page.getByRole('table', { name: 'Data quality by unit' })
    await expect(quality.locator('thead th')).toHaveText([/^Unit/, /^Data completeness/, /^Last import/])

    // The exceptions feed is operational: not in the navigation, and not behind its address.
    await page.goto('/group/exceptions')
    await expect(page.locator('[data-slot="no-access"]')).toBeVisible()
    await page.goto('/group/companies/mlin-coffee')
    await expect(page.getByRole('heading', { level: 1, name: 'Mlin Coffee d.o.o.' })).toBeVisible()
    await expect(page.locator('[data-slot="unit-card"]')).toHaveCount(3)
    await expect(page.getByRole('heading', { name: 'People with access' })).toHaveCount(0)
    await page.goto('/admin/integrations')
    await expect(page.locator('[data-slot="no-access"]')).toBeVisible()

    // The owner, on the same addresses.
    await switchPersona(page, 'Group Owner')
    await page.goto('/group/compare')
    await expect(page.getByRole('tab')).toHaveText(['Financial', 'Operations and data quality'])
    await page.getByRole('tab', { name: 'Operations and data quality' }).click()
    await expect(page.getByRole('table', { name: 'Operations and data quality by unit' }).locator('thead th')).toHaveText([/^Unit/, /^Utilization/, /^Guest rating/, /^Data completeness/, /^Last import/])
    await page.goto('/group/companies/mlin-coffee')
    await expect(page.getByRole('heading', { name: 'People with access' })).toBeVisible()
    const people = page.getByRole('table', { name: 'People with access' })
    await expect(people).toContainText('Filip Novak')
    await expect(people).toContainText('Mlin Centar')
    await expect(people).toContainText('Ivan Radić')
    await expect(people).not.toContainText('Maja Horvat')
  })

  test('Compare: common measures only, a note about industry measures, and a drawer per unit', async ({ page }) => {
    const problems = watch(page)
    await page.goto('/group/compare')
    const table = page.getByRole('table', { name: 'Financial measures by unit' })
    await expect(table.locator('thead th')).toHaveText([/^Unit/, /^Revenue/, /^Change/, /^Against target/, /^Cost of goods/, /^Labour/, /^Est. contribution/])
    await expect(table.locator('tbody tr')).toHaveCount(9)
    await expect(page.locator('[data-slot="compare-note"]')).toContainText('live inside each application')

    // A column header explains its measure.
    await table.getByRole('button', { name: 'About Cost of goods' }).click()
    await expect(page.locator('[data-slot="definition-popover"]')).toContainText('share of revenue')
    await page.keyboard.press('Escape')

    // Sorting and filtering.
    await table.getByRole('button', { name: 'Revenue', exact: true }).click()
    await table.getByRole('button', { name: 'Revenue', exact: true }).click()
    await expect(table.locator('tbody tr').first()).toContainText('Hotel Navela')
    await page.getByRole('combobox', { name: 'Company' }).click()
    await page.getByRole('option', { name: 'Mlin Coffee d.o.o.' }).click()
    await expect(table.locator('tbody tr')).toHaveCount(3)

    await table.locator('tbody tr', { hasText: 'Mlin Maksimir' }).click()
    const drawer = page.locator('[data-slot="record-drawer"]')
    await expect(drawer).toContainText('Mlin Maksimir')
    for (const fact of ['Revenue', 'Against target', 'Seat utilization', 'Guest rating', 'Data completeness', 'Planned contribution']) await expect(drawer).toContainText(fact)
    await expect(drawer.locator('[data-slot="freshness-chip"]')).toHaveAttribute('data-state', 'failed')
    await drawer.getByRole('link', { name: 'Open full page' }).click()
    await expect(page).toHaveURL('/unit/mlin-maksimir')
    expect(problems).toEqual([])
  })

  test('the Mlin Maksimir failed import is visible on Portfolio, Exceptions and Integrations', async ({ page }) => {
    const problems = watch(page)
    await page.goto('/group')
    // Portfolio: on the unit's card and on the group's revenue figure.
    const chip = unitCard(page, 'mlin-maksimir').locator('[data-slot="freshness-chip"]')
    await expect(chip).toHaveAttribute('data-state', 'failed')
    await expect(chip).toContainText(/POS import · failed \d+ h ago/)
    await expect(page.getByRole('region', { name: 'Revenue against target' }).locator('[data-slot="freshness-chip"]')).toHaveText(/^Mlin Maksimir · failed \d+ h ago$/)
    await expect(unitCard(page, 'mlin-centar').locator('[data-slot="freshness-chip"]')).toHaveAttribute('data-state', 'fresh')

    // Exceptions: in the feed, and it opens the record, the connector itself.
    await sidebarLink(page, 'Exceptions').click()
    const feed = page.getByRole('list', { name: 'Open exceptions' })
    const failed = feed.getByRole('link', { name: /POS import failed/ })
    await expect(failed).toContainText('Mlin Maksimir · Integrations')
    await expect(feed.locator('li').first()).toHaveAttribute('data-severity', 'critical')
    await failed.click()
    await expect(page).toHaveURL('/admin/integrations?connector=int-pos-mlin-maksimir')
    const drawer = page.locator('[data-slot="record-drawer"]')
    await expect(drawer).toContainText('Mlin Maksimir · POS')
    await expect(drawer).toContainText('Failed')
    await expect(drawer).toContainText('connection refused')
    await page.keyboard.press('Escape')
    await expect(page).toHaveURL('/admin/integrations')

    // Integrations: the failed connector comes first.
    const first = page.locator('[data-slot="connector-card"]').first()
    await expect(first).toHaveAttribute('data-connector', 'int-pos-mlin-maksimir')
    await expect(first).toHaveAttribute('data-status', 'failed')
    await expect(first).toContainText('Mlin Maksimir')
    await expect(first.locator('[data-slot="freshness-chip"]')).toHaveAttribute('data-state', 'failed')
    expect(problems).toEqual([])
  })

  test('Exceptions: one feed across the group, filtered by company, unit and severity', async ({ page }) => {
    await page.goto('/group/exceptions')
    const feed = page.getByRole('list', { name: 'Open exceptions' })
    await expect(feed).toBeVisible()
    const total = await feed.locator('li').count()
    expect(total).toBeGreaterThanOrEqual(8)

    await page.getByRole('combobox', { name: 'Company' }).click()
    await page.getByRole('option', { name: 'Sol i Dim d.o.o.' }).click()
    const inCompany = await feed.locator('li').count()
    expect(inCompany).toBeLessThan(total)
    for (const row of await feed.locator('li').all()) await expect(row).toContainText(/(Sol|Dim) · /)

    // The unit filter offers the units of that company only.
    await page.getByRole('combobox', { name: 'Unit' }).click()
    await expect(page.getByRole('option', { name: 'Mlin Maksimir' })).toHaveCount(0)
    await page.getByRole('option', { name: 'Sol', exact: true }).click()
    await expect(feed.getByRole('link', { name: /Beef supplier raised prices/ })).toBeVisible()
    // Restaurant is built (Phase 4): the exception opens the screen that holds the record.
    await expect(feed.getByRole('link', { name: /Beef supplier raised prices/ })).toHaveAttribute('href', '/unit/sol/recipes')

    // Severity: the failed import is critical, so Mlin Maksimir has no notes.
    await page.getByRole('combobox', { name: 'Company' }).click()
    await page.getByRole('option', { name: 'Mlin Coffee d.o.o.' }).click()
    await page.getByRole('combobox', { name: 'Unit' }).click()
    await page.getByRole('option', { name: 'Mlin Maksimir' }).click()
    await page.getByRole('combobox', { name: 'Severity' }).click()
    await page.getByRole('option', { name: 'Critical' }).click()
    await expect(feed.locator('li')).toHaveCount(1)
    await expect(feed.locator('li')).toHaveAttribute('data-severity', 'critical')
    await page.getByRole('combobox', { name: 'Severity' }).click()
    await page.getByRole('option', { name: 'Note' }).click()
    await expect(page.getByText('No exceptions match these filters')).toBeVisible()
    await page.getByRole('button', { name: 'Clear filters' }).click()
    await expect(feed.locator('li')).toHaveCount(total)
  })

  test('Company: consolidated figures, its units and the people with access', async ({ page }) => {
    const problems = watch(page)
    await page.goto('/group/companies/navela-hotels')
    await expect(page.getByRole('heading', { level: 1, name: 'Navela Hotels d.o.o.' })).toBeVisible()
    await expect(page.locator('[data-slot="headline-kpis"] [data-slot="kpi-card"][data-status="ready"]')).toHaveCount(4)
    await expect(page.locator('[data-slot="unit-card"]')).toHaveCount(3)
    await expect(unitCard(page, 'navela-terrace')).toContainText('Outlet of Hotel Navela')
    const people = page.getByRole('table', { name: 'People with access' })
    await expect(people.locator('tbody tr', { hasText: 'Tomislav Babić' })).toContainText('The unit and its outlets')
    await expect(people.locator('tbody tr', { hasText: 'Petra Vuković' })).toContainText('Every unit of the company')
    await page.goto('/group/companies/does-not-exist')
    await expect(page.locator('[data-slot="not-found"]')).toBeVisible()
    expect(problems).toEqual([])
  })
})

test.describe('administration', () => {
  test.beforeEach(async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 })
    await startAs(page, 'group-owner')
  })

  test('switching a module off removes its navigation item, for that unit only', async ({ page }) => {
    const problems = watch(page)
    await page.goto('/admin/modules?unit=mlin-centar')
    const row = page.locator('[data-module="inventory"]')
    const preview = page.locator('[data-slot="navigation-preview"]')
    await expect(row).toHaveAttribute('data-state', 'enabled')
    await expect(preview.getByText('Inventory', { exact: true })).toBeVisible()

    await page.getByRole('switch', { name: 'Inventory for Mlin Centar' }).click()
    await expect(row).toHaveAttribute('data-state', 'available')
    await expect(row).toContainText('Available')
    await expect(preview.getByText('Inventory', { exact: true })).toHaveCount(0)
    await expect(page.getByText('Inventory switched off for Mlin Centar')).toBeVisible()

    // In the unit itself the item is gone, and so is its address.
    await preview.getByRole('link', { name: 'Open Mlin Centar' }).click()
    await expect(page).toHaveURL('/unit/mlin-centar')
    await expect(sidebarLink(page, 'Procurement')).toBeVisible()
    await expect(sidebarLink(page, 'Inventory')).toHaveCount(0)

    // Another cafe keeps it.
    await page.locator('[data-slot="context-switcher"]').click()
    await page.getByRole('button', { name: /Mlin Jarun/ }).click()
    await expect(page).toHaveURL('/unit/mlin-jarun')
    await expect(sidebarLink(page, 'Inventory')).toBeVisible()

    // Switching it back on brings the item back.
    await sidebarLink(page, 'Modules').click()
    await page.getByRole('combobox', { name: 'Business unit' }).click()
    await page.getByRole('option', { name: 'Mlin Centar' }).click()
    await expect(page.locator('[data-module="inventory"]')).toHaveAttribute('data-state', 'available')
    await page.getByRole('switch', { name: 'Inventory for Mlin Centar' }).click()
    await expect(page.locator('[data-module="inventory"]')).toHaveAttribute('data-state', 'enabled')
    await expect(page.locator('[data-slot="navigation-preview"]').getByText('Inventory', { exact: true })).toBeVisible()
    expect(problems).toEqual([])
  })

  test('Modules lists every planned module, and none of them can be switched on', async ({ page }) => {
    await page.goto('/admin/modules')
    const planned = page.locator('[data-slot="planned-modules"]')
    await expect(planned.locator('li')).toHaveCount(12)
    for (const name of [
      'Spa and wellness', 'Events and conferences', 'Parking', 'Document and contract management', 'Compliance register', 'Energy and utilities',
      'Loyalty programme configuration', 'Private dining', 'Wine cellar detail', 'Capacity monitoring', 'Guest web experience', 'Blagajna (till)',
    ]) {
      await expect(planned.getByText(name, { exact: true })).toBeVisible()
    }
    await expect(planned.getByRole('switch')).toHaveCount(0)
    await expect(planned.locator('[data-slot="status-chip"]')).toHaveText(Array.from({ length: 12 }, () => 'Planned'))
    // A planned module is nowhere in the navigation.
    await expect(page.locator('[data-slot="sidebar"]')).not.toContainText('Spa and wellness')

    // Each unit shows the modules of its own application.
    await expect(page.locator('[data-module="front-desk"]')).toBeVisible()
    await page.getByRole('combobox', { name: 'Business unit' }).click()
    await page.getByRole('option', { name: 'Klub Orbita' }).click()
    await expect(page).toHaveURL('/admin/modules?unit=klub-orbita')
    await expect(page.locator('[data-module="guest-lists"]')).toBeVisible()
    await expect(page.locator('[data-module="front-desk"]')).toHaveCount(0)
    await expect(page.locator('[data-module="home"]')).toHaveCount(0)
  })

  test('Organization: the tree down to departments, and the detail of a unit', async ({ page }) => {
    const problems = watch(page)
    await page.goto('/admin/organization')
    const tree = page.getByRole('list', { name: 'Organization tree' })
    await expect(tree).toContainText('Navela Group')
    await expect(tree.locator('[data-company]')).toHaveCount(4)
    await expect(tree.locator('[data-unit]')).toHaveCount(9)
    // Outlets sit inside the unit they live in.
    await expect(tree.locator('[data-unit="hotel-navela"] [data-unit]')).toHaveCount(2)
    await expect(tree.getByRole('list', { name: 'Departments of Hotel Navela' }).locator('li').first()).toBeVisible()

    await tree.getByRole('button', { name: /^Klub Orbita/ }).click()
    const drawer = page.locator('[data-slot="record-drawer"]')
    await expect(drawer).toContainText('Savska cesta 160, 10000 Zagreb')
    await expect(drawer).toContainText('18:00 to 06:00 the next day')
    await expect(drawer).toContainText('Nightclub')
    await expect(drawer).toContainText('20:00 to 05:00 the next day')
    await expect(drawer.getByRole('tab', { name: 'Departments' })).toBeVisible()
    expect(problems).toEqual([])
  })

  test('Users and roles: grants as "role at place", and the role templates', async ({ page }) => {
    const problems = watch(page)
    await page.goto('/admin/users')
    const users = page.getByRole('table', { name: 'Users' })
    await expect(users.locator('tbody tr')).toHaveCount(11)
    // One user, a different role in each unit.
    const manager = users.locator('tbody tr', { hasText: 'Maja Horvat' })
    await expect(manager).toContainText('Manager at Sol')
    await expect(manager).toContainText('Employee at Dim')
    await expect(users.locator('tbody tr', { hasText: 'Tomislav Babić' })).toContainText('General Manager at Hotel Navela and its outlets')
    await expect(users.locator('tbody tr', { hasText: 'Ante Matić' })).toContainText('External')

    await manager.click()
    const drawer = page.locator('[data-slot="record-drawer"]')
    await expect(drawer).toContainText('Employee at Dim')
    await expect(drawer).toContainText('Own tasks and the schedule')
    await page.keyboard.press('Escape')

    await page.getByRole('tab', { name: 'Role templates' }).click()
    const roles = page.getByRole('table', { name: 'Role templates' })
    await expect(roles.getByRole('row', { name: /^Finance / })).toContainText('Platform')
    await expect(roles.getByRole('row', { name: /^Housekeeping / })).toContainText('Industry')
    await page.getByRole('combobox', { name: 'Template' }).click()
    await page.getByRole('option', { name: 'Platform' }).click()
    await expect(roles.locator('tbody tr')).toHaveCount(3)
    await roles.getByRole('row', { name: /^Finance / }).click()
    await expect(drawer).toContainText('Portfolio, Compare, Company')
    await expect(drawer).toContainText('Petra Vuković')
    expect(problems).toEqual([])
  })

  test('Integrations: a card per connector with status, last sync, records and mapping', async ({ page }) => {
    await page.goto('/admin/integrations')
    const cards = page.locator('[data-slot="connector-card"]')
    await expect(cards.first()).toBeVisible()
    expect(await cards.count()).toBeGreaterThanOrEqual(12)
    const ofKind = (kind: string) => page.locator(`[data-slot="connector-card"][data-kind="${kind}"]`)
    for (const [kind, label] of [['pos', 'POS'], ['pms', 'PMS'], ['ticketing', 'Ticketing'], ['access-control', 'Access control'], ['accounting', 'Accounting'], ['messaging', 'Email and SMS']]) {
      await expect(ofKind(kind).first()).toContainText(`· ${label}`)
    }
    const pms = ofKind('pms')
    for (const fact of ['Hotel Navela · PMS', 'Connected', 'Last sync', 'Records imported', 'Rejected', 'Mapping completeness']) await expect(pms).toContainText(fact)
    // One connector needs attention without being broken.
    await expect(page.locator('[data-slot="connector-card"][data-status="attention"]')).toContainText('not mapped yet')

    await page.getByRole('combobox', { name: 'Status' }).click()
    await page.getByRole('option', { name: 'Failed' }).click()
    await expect(cards).toHaveCount(1)
    await cards.getByRole('button').click()
    await expect(page.locator('[data-slot="record-drawer"]').getByRole('list', { name: 'Recent runs' }).locator('li').first()).toContainText('Failed')
  })
})

test.describe('assistant, group context', () => {
  test('answers come from the group figures, and follow the persona', async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 })
    await startAs(page, 'group-owner')
    await page.goto('/group')
    await shellReady(page)
    await page.locator('[data-slot="assistant-trigger"]').click()
    const panel = page.locator('[data-slot="assistant-panel"]')
    const questions = panel.getByRole('button', { name: /\?$/ })
    await expect(questions).toHaveText([
      'Which business unit is furthest behind target?',
      'What needs attention across the group right now?',
      'How does labour cost share compare across units?',
      'Which unit improved most on the previous four weeks?',
    ])
    await panel.getByRole('button', { name: 'What needs attention across the group right now?' }).click()
    const answer = panel.locator('article')
    await expect(answer).toContainText('Reporting period')
    await expect(answer).toContainText('Source figures')
    await expect(answer).toContainText('Completeness')
    await expect(answer).toContainText('Mlin Maksimir')
    await answer.getByRole('link', { name: 'Open report' }).click()
    await expect(page).toHaveURL('/group/exceptions')

    // The controller is not offered what they may not see: no exceptions, no guest ratings.
    await switchPersona(page, 'Financial Controller')
    await expect(page).toHaveURL('/group')
    await page.locator('[data-slot="assistant-trigger"]').click()
    await expect(questions).toHaveText([
      'Which business unit is furthest behind target?',
      'How does labour cost share compare across units?',
      'Which unit improved most on the previous four weeks?',
      'Where is the margin under pressure?',
    ])
  })
})

for (const size of [
  { name: 'tablet', width: 1024, height: 768 },
  { name: 'phone', width: 390, height: 844 },
] as const) {
  test(`the group and administration screens hold at ${size.width} px`, async ({ page }) => {
    await page.setViewportSize({ width: size.width, height: size.height })
    await startAs(page, 'group-owner')
    for (const [path, slot] of [
      ['/group', 'unit-card'],
      ['/group/compare', 'data-table'],
      ['/group/exceptions', 'exception-list'],
      ['/group/companies/navela-hotels', 'unit-card'],
      ['/admin/organization', 'organization'],
      ['/admin/users', 'data-table'],
      ['/admin/modules', 'planned-modules'],
      ['/admin/integrations', 'connector-card'],
    ]) {
      await page.goto(path)
      await expect(page.locator(`[data-slot="${slot}"]`).first()).toBeVisible()
      await expect(page.locator('main [data-slot="loading"]')).toHaveCount(0)
      await noHorizontalOverflow(page)
      await expect(page.locator('[data-slot="not-built-yet"]')).toHaveCount(0)
    }
  })
}
