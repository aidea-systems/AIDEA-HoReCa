import { beforeAll, describe, expect, it } from 'vitest'

import { resolveException, worstSeverity, type OpenException } from '@/apps/group/lib/exceptions'
import { cardMeasures, importSummary, MARGIN_BANDS, marginSignal } from '@/apps/group/lib/measures'
import { personaById } from '@/core/access/personas'
import type { Persona } from '@/core/access/types'
import { createAccess, type Access } from '@/core/access/useAccess'
import { indexOrganization, type OrgIndex } from '@/core/context/organization'
import { modulesOfPack, PLANNED_MODULES } from '@/core/entitlements'
import { getGroupPerformance, getOrganization, listExceptions, listPersonas, type PeriodFiguresView } from '@/data/repositories'

import { PACKS } from './packs'

/**
 * The group layer and Administration (spec 8.2, 8.8): what differs per persona,
 * where an exception leads, and what the Modules screen lists. Uses the real
 * packs and the group screens' own rules, so it lives in src/app.
 */

let org: OrgIndex
let PERSONAS: Persona[] = []
const as = (personaId: string): Access => createAccess(personaById(PERSONAS, personaId), org, PACKS, {})

beforeAll(async () => {
  org = indexOrganization(await getOrganization())
  PERSONAS = await listPersonas()
})

describe('the group layer per persona (spec 8.2)', () => {
  it('Group Owner and Financial Controller open the same routes and see different halves', () => {
    const owner = as('group-owner')
    const controller = as('financial-controller')
    for (const screen of ['portfolio', 'compare'] as const) {
      expect(owner.canOpenGroup(screen), `owner: ${screen}`).toBe(true)
      expect(controller.canOpenGroup(screen), `controller: ${screen}`).toBe(true)
    }
    expect(owner.canOpenGroup('company', 'mlin-coffee')).toBe(true)
    expect(controller.canOpenGroup('company', 'mlin-coffee')).toBe(true)

    // Operational data, the exceptions feed and Administration are the owner's.
    expect(owner.can('view', { type: 'data', category: 'operational' })).toBe(true)
    expect(controller.can('view', { type: 'data', category: 'operational' })).toBe(false)
    expect(controller.can('view', { type: 'data', category: 'financial' })).toBe(true)
    expect(owner.canOpenGroup('exceptions')).toBe(true)
    expect(controller.canOpenGroup('exceptions')).toBe(false)
    expect(owner.canOpenAdmin('users')).toBe(true)
    expect(controller.canOpenAdmin('users')).toBe(false)
  })

  it('nobody below the group opens the group layer', () => {
    for (const persona of PERSONAS) {
      if (persona.id === 'group-owner' || persona.id === 'financial-controller') continue
      const access = createAccess(persona, org, PACKS, {})
      for (const screen of ['portfolio', 'compare', 'exceptions'] as const) expect(access.canOpenGroup(screen), `${persona.id}: ${screen}`).toBe(false)
    }
  })

  it('a unit card leaves out the operational measures for a reader who may not see them', () => {
    expect(cardMeasures(true).map((measure) => measure.id)).toEqual(['attained', 'margin', 'utilization', 'rating', 'exceptions', 'lastImport'])
    expect(cardMeasures(false).map((measure) => measure.id)).toEqual(['attained', 'margin', 'lastImport'])
  })
})

describe('where an exception leads', () => {
  const resolved = async (personaId: string) => {
    const access = as(personaId)
    const entries = await listExceptions()
    return entries.flatMap((entry) => resolveException(entry, access, org, PACKS) ?? [])
  }

  it("the failed import opens its connector on Integrations, for the owner", async () => {
    const entries = await resolved('group-owner')
    const failed = entries.find((entry) => entry.sentence === 'POS import failed')
    expect(failed).toMatchObject({
      unitId: 'mlin-maksimir',
      severity: 'critical',
      href: '/admin/integrations?connector=int-pos-mlin-maksimir',
      screen: 'Integrations',
      opensRecord: true,
    })
  })

  it('an exception inside a unit opens the screen of its record once that screen is built, and the unit until then', async () => {
    const entries = await resolved('group-owner')
    const inUnits = entries.filter((entry) => !entry.href.startsWith('/admin/'))
    expect(inUnits.length).toBeGreaterThan(0)
    for (const entry of inUnits) {
      const unit = org.byId.get(entry.unitId)
      const pack = unit && 'industry' in unit && unit.industry ? PACKS[unit.industry] : undefined
      const configured = Object.keys(pack?.modules ?? {}).length > 0
      expect(entry.screen, entry.sentence).not.toBe('')
      if (entry.opensRecord) {
        // The application of the unit is built: the link is the screen that holds the record.
        expect(configured, entry.sentence).toBe(true)
        expect(entry.href.startsWith(`/unit/${entry.unitId}/`), entry.sentence).toBe(true)
      } else {
        // Not built yet: the unit's landing screen, never a dead link.
        expect(entry.href, entry.sentence).toBe(`/unit/${entry.unitId}`)
      }
    }
    // Cafe is built (Phase 3): the milk variance opens the stock item in Inventory.
    const milk = entries.find((entry) => entry.sentence.startsWith('Unexplained whole milk variance'))
    expect(milk).toMatchObject({ unitId: 'mlin-jarun', screen: 'Inventory', opensRecord: true })
    expect(milk?.href).toMatch(/^\/unit\/mlin-jarun\/inventory\?record=.+/)
    // Every exception of a cafe leads into the cafe.
    for (const entry of inUnits.filter((candidate) => candidate.unitId.startsWith('mlin-'))) expect(entry.opensRecord, entry.sentence).toBe(true)
  })

  it('every exception of the sample data resolves for the owner, and none for the controller', async () => {
    expect(await resolved('group-owner')).toHaveLength((await listExceptions()).length)
    expect(await resolved('financial-controller')).toEqual([])
  })

  it('a manager is offered the exceptions of their own unit only', async () => {
    const entries = await resolved('restaurant-manager')
    expect(entries.length).toBeGreaterThan(0)
    expect(new Set(entries.map((entry) => entry.unitId))).toEqual(new Set(['sol']))
  })

  it('the worst severity of a unit decides its chip', () => {
    const entry = (severity: OpenException['severity']) => ({ severity }) as OpenException
    expect(worstSeverity([])).toBeNull()
    expect(worstSeverity([entry('info'), entry('warning')])).toBe('warning')
    expect(worstSeverity([entry('warning'), entry('critical'), entry('info')])).toBe('critical')
  })
})

describe('how the common measures are judged', () => {
  /** Figures with a planned contribution share of 40% and an actual share `under` points below it. */
  const figures = (under: number): PeriodFiguresView => ({
    revenue: 100_000,
    target: 100_000,
    costOfGoods: 30_000,
    labour: 30_000 + under * 1000,
    contribution: 40_000 - under * 1000,
    plannedContribution: 40_000,
  })

  it('the margin signal has three bands, measured in points under the planned share', () => {
    expect(marginSignal(figures(0))).toMatchObject({ label: 'On plan', tone: 'good' })
    expect(marginSignal(figures(-3))).toMatchObject({ label: 'On plan', tone: 'good' })
    expect(marginSignal(figures(MARGIN_BANDS.onPlan))).toMatchObject({ label: 'On plan', tone: 'good' })
    expect(marginSignal(figures(MARGIN_BANDS.onPlan + 0.5))).toMatchObject({ label: 'Below plan', tone: 'warn' })
    expect(marginSignal(figures(MARGIN_BANDS.belowPlan))).toMatchObject({ label: 'Below plan', tone: 'warn' })
    expect(marginSignal(figures(MARGIN_BANDS.belowPlan + 0.5))).toMatchObject({ label: 'Well below plan', tone: 'bad' })
    expect(marginSignal({ ...figures(0), revenue: 0 })).toMatchObject({ label: 'No data', gap: null })
  })

  it("only Sol's margin is flagged in the sample data: the beef story (spec 7.4)", async () => {
    const performance = await getGroupPerformance()
    const flagged = performance.units.filter((unit) => marginSignal(unit.current).tone !== 'good').map((unit) => unit.unitId)
    expect(flagged).toEqual(['sol'])
  })

  it('a figure built on several imports names the one that is failing', async () => {
    const performance = await getGroupPerformance()
    const group = importSummary(performance.units)
    expect(group).toMatchObject({ source: 'Mlin Maksimir', failed: true })
    expect(group.updatedAt).toEqual(performance.units.find((unit) => unit.unitId === 'mlin-maksimir')?.import?.failedSince)

    const hotels = importSummary(performance.units.filter((unit) => unit.companyId === 'navela-hotels'))
    expect(hotels).toMatchObject({ source: 'Imports of 3 units', failed: false })
    // The oldest of the three imports: the figure is as fresh as its stalest source.
    const stalest = Math.min(...performance.units.filter((unit) => unit.companyId === 'navela-hotels').map((unit) => unit.import?.updatedAt.getTime() ?? Infinity))
    expect(hotels.updatedAt?.getTime()).toBe(stalest)
  })
})

describe('Administration > Modules (spec 8.8)', () => {
  it('lists the modules of each application: no home screen, one entry per module', () => {
    for (const pack of Object.values(PACKS)) {
      const modules = modulesOfPack(pack)
      const slugs = modules.map((entry) => entry.module)
      expect(slugs, pack.id).not.toContain('home')
      expect(new Set(slugs).size, pack.id).toBe(slugs.length)
      // Every navigation item except home belongs to exactly one entry.
      const listed = modules.flatMap((entry) => entry.items.map((item) => item.id)).sort()
      const inNavigation = pack.navigation.flatMap((group) => group.items.filter((item) => item.module !== 'home').map((item) => item.id)).sort()
      expect(listed, pack.id).toEqual(inNavigation)
    }
  })

  it('a module with several screens is one switch', () => {
    const hotel = modulesOfPack(PACKS.hotel)
    expect(hotel.find((entry) => entry.module === 'procurement')).toMatchObject({ label: 'Procurement and suppliers', items: [{ label: 'Procurement' }, { label: 'Suppliers' }] })
    expect(hotel.find((entry) => entry.module === 'team')?.items.map((item) => item.label)).toEqual(['Employees', 'Schedule'])
  })

  it('the Planned modules are the twelve of spec 8.8, and none of them is in any navigation', () => {
    expect(PLANNED_MODULES.map((entry) => entry.label)).toEqual([
      'Spa and wellness',
      'Events and conferences',
      'Parking',
      'Document and contract management',
      'Compliance register',
      'Energy and utilities',
      'Loyalty programme configuration',
      'Private dining',
      'Wine cellar detail',
      'Capacity monitoring',
      'Guest web experience',
      'Blagajna (till)',
    ])
    const inNavigation = new Set(Object.values(PACKS).flatMap((pack) => pack.navigation.flatMap((group) => group.items.flatMap((item) => [item.label, item.module, item.id]))))
    for (const planned of PLANNED_MODULES) {
      expect(inNavigation.has(planned.label), planned.label).toBe(false)
      expect(inNavigation.has(planned.id), planned.id).toBe(false)
      expect(planned.industries.length, planned.label).toBeGreaterThan(0)
    }
  })
})
