import { matchRoutes } from 'react-router'
import { describe, expect, it } from 'vitest'

import { SHARED_MODULE_IDS } from '@/core/packs'
import { getConsumption, listStockAlerts, listStockItems, listUnitAssistantAnswers } from '@/data/repositories'
import { moduleRoutes } from '@/modules/routes'

import { PACKS } from './packs'

/**
 * Phase 3: AIDEA Cafe proves the shared modules (spec 8.3, 8.5). Uses the real
 * packs and the real module routes, so it lives in src/app.
 */

const cafe = PACKS.cafe
const routes = [...cafe.routes, ...moduleRoutes(cafe.modules)]
const opens = (path: string) => matchRoutes(routes, `/${path}`) !== null

describe('the shared modules know no industry', () => {
  it('no module file names an industry: differences arrive through ModuleConfig', () => {
    const sources = import.meta.glob<string>('/src/modules/**/*.{ts,tsx}', { query: '?raw', import: 'default', eager: true })
    expect(Object.keys(sources).length).toBeGreaterThan(30)
    for (const [file, source] of Object.entries(sources)) {
      expect(source.match(/\b(hotel|cafe|restaurant|nightclub)s?\b/gi) ?? [], file).toEqual([])
      // Modules never import an application (spec 3.1).
      expect(source.includes("from '@/apps"), file).toBe(false)
    }
  })

  it('a module is mounted only when the pack configures it', () => {
    expect(moduleRoutes({})).toEqual([])
    expect(moduleRoutes({ inventory: cafe.modules.inventory }).map((route) => route.path)).toEqual(['inventory', 'inventory/count'])
    expect(moduleRoutes({ reports: cafe.modules.reports }).map((route) => route.path)).toEqual(['reports', 'reports/:reportId'])
  })
})

describe('the Cafe pack (spec 8.5)', () => {
  it('configures every shared module of spec 8.3', () => {
    for (const id of SHARED_MODULE_IDS) expect(cafe.modules[id], id).toBeDefined()
  })

  it('every navigation item opens a screen: no placeholder and no dead link', () => {
    const items = cafe.navigation.flatMap((group) => group.items)
    expect(items).toHaveLength(16)
    for (const item of items) expect(opens(item.path), item.label).toBe(true)
    expect(opens('inventory/count')).toBe(true)
    expect(opens('reservations')).toBe(false)
  })

  it('names every measure Analytics shows in its metric catalogue, with a definition and a source', () => {
    for (const id of cafe.modules.analytics?.metrics ?? []) {
      const metric = cafe.metrics.find((entry) => entry.id === id)
      expect(metric, id).toBeDefined()
      expect(metric?.definition.length ?? 0, id).toBeGreaterThan(20)
      expect(metric?.source, id).toContain('POS import')
    }
  })

  it('every report of the catalogue is a table or leads to a screen that exists', () => {
    const reports = cafe.modules.reports?.reports ?? []
    expect(new Set(reports.map((report) => report.id)).size).toBe(reports.length)
    expect(reports.length).toBeGreaterThanOrEqual(16)
    for (const report of reports) {
      expect(Boolean(report.dataset) !== Boolean(report.screen), report.id).toBe(true)
      if (report.screen) expect(opens(report.screen.path), report.id).toBe(true)
      else expect(opens(`reports/${report.id}`), report.id).toBe(true)
    }
  })

  it('asks the nine questions of Cafe PRD 20.1, and each has an answer and a report that exists', async () => {
    expect(cafe.assistant).toHaveLength(9)
    const answers = await listUnitAssistantAnswers('mlin-centar', { person: cafe.terms.person })
    for (const question of cafe.assistant) {
      const answer = answers.find((entry) => entry.id === question.id)
      expect(answer, question.question).toBeDefined()
      expect(answer?.answer.length ?? 0, question.question).toBeGreaterThan(20)
      expect(answer?.sources.length ?? 0, question.question).toBeGreaterThan(0)
      expect(opens(question.reportPath), question.question).toBe(true)
    }
    // The hotel's Lobby Bar is one of a kind in its company: it is not asked to rank locations it does not have.
    const lobby = await listUnitAssistantAnswers('lobby-bar', { person: cafe.terms.person })
    expect(lobby.some((entry) => entry.id === 'best-location')).toBe(false)
    expect(lobby.length).toBeGreaterThanOrEqual(6)
  })
})

describe('the Mlin Jarun milk story (spec 7.3) in cafe configuration', () => {
  const share = cafe.modules.inventory?.varianceAlertShare ?? 1

  it('Inventory flags the whole milk at 7% of its expected use', async () => {
    const milk = (await listStockItems('mlin-jarun')).find((item) => item.key === 'whole-milk')
    expect(milk?.variance?.ofUsage ?? 0).toBeGreaterThanOrEqual(0.065)
    expect(milk?.variance?.ofUsage ?? 1).toBeLessThan(0.075)
    expect(milk?.variance?.ofUsage ?? 0).toBeGreaterThanOrEqual(share)
    const alerts = await listStockAlerts('mlin-jarun', { varianceShare: share })
    expect(alerts.filter((alert) => alert.kind === 'variance').map((alert) => alert.record.id)).toEqual([milk?.id])
    // The other cafes count within tolerance.
    for (const unitId of ['mlin-centar', 'mlin-maksimir', 'lobby-bar']) {
      expect((await listStockAlerts(unitId, { varianceShare: share })).filter((alert) => alert.kind === 'variance'), unitId).toEqual([])
    }
  })

  it('Recipes shows it as use beyond what recipes and sales explain', async () => {
    const consumption = await getConsumption('mlin-jarun')
    const worst = [...(consumption?.rows ?? [])].sort((a, b) => b.varianceShare - a.varianceShare)[0]
    expect(worst.name).toBe('Whole milk')
    expect(worst.varianceShare).toBeGreaterThanOrEqual(0.065)
    expect(worst.variance).toBeGreaterThan(0)
  })
})
