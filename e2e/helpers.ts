import { expect, type Page } from '@playwright/test'

/** Fails the test on any console error, page error, or request that leaves the application. */
export function watch(page: Page) {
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

/**
 * Starts the browser in the light theme, signed in as a persona, or signed out
 * with `null`. Runs once per tab, so a persona switched during the test survives
 * the next navigation.
 */
export async function startAs(page: Page, personaId: string | null) {
  await page.addInitScript((id) => {
    if (!sessionStorage.getItem('e2e-ready')) {
      localStorage.clear()
      localStorage.setItem('aidea-theme', JSON.stringify({ state: { preference: 'light' }, version: 0 }))
      if (id) localStorage.setItem('aidea-session', JSON.stringify({ state: { personaId: id }, version: 0 }))
      sessionStorage.setItem('e2e-ready', '1')
    }
  }, personaId)
}

export async function switchPersona(page: Page, label: string) {
  await page.locator('[data-slot="user-menu-trigger"]').click()
  await page.getByRole('menuitem', { name: 'Switch persona' }).click()
  await page.getByRole('menuitemradio', { name: new RegExp(`^${label}`) }).click()
}

/** The shell draws only after the organization has loaded (repositories are async). */
export const shellReady = (page: Page) => expect(page.locator('[data-slot="app-shell"]')).toBeVisible()

const sectionLabels = (page: Page) =>
  page.locator('[data-slot="sidebar"] nav[aria-label="Main"] section').evaluateAll((nodes) => nodes.map((node) => node.getAttribute('aria-label')))

/** Navigation sections of the sidebar, polled until they match. */
export const expectSections = (page: Page, expected: string[]) => expect.poll(() => sectionLabels(page)).toEqual(expected)

/** Neither the document nor the scrolling region of the shell may be wider than what it shows. */
export async function noHorizontalOverflow(page: Page) {
  const overflow = await page.evaluate(() => {
    const main = document.querySelector('main')
    return Math.max(document.documentElement.scrollWidth - window.innerWidth, main ? main.scrollWidth - main.clientWidth : 0)
  })
  expect(overflow, 'the page must not scroll sideways').toBeLessThanOrEqual(0)
}
