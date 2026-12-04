import { beforeAll, describe, expect, it } from 'vitest'

import { personaById } from '@/core/access/personas'
import type { Persona } from '@/core/access/types'
import { createAccess, type Access } from '@/core/access/useAccess'
import { indexOrganization, type OrgIndex } from '@/core/context/organization'
import { NAV_GROUPS } from '@/core/packs'
import { isUnitNode } from '@/core/context/organization'
import { notificationHref } from '@/core/notifications/visible'
import { getDisabledModules, getOrganization, listExceptions, listNotifications, listPersonas, resetDemoData, searchEntities, setModuleEnabled } from '@/data/repositories'

import { PACKS } from './packs'

/**
 * What each persona sees in navigation (spec 5.2, 5.3, 6). Uses the real packs,
 * so it lives in src/app, the only layer allowed to import them.
 */

let org: OrgIndex
let PERSONAS: Persona[] = []
const as = (personaId: string, disabled: Record<string, string[]> = {}): Access =>
  createAccess(personaById(PERSONAS, personaId), org, PACKS, disabled)
const groups = (access: Access, unitId: string) => access.navigation(unitId).map((group) => group.label)
const items = (access: Access, unitId: string) => access.navigation(unitId).flatMap((group) => group.items.map((item) => item.label))

beforeAll(async () => {
  org = indexOrganization(await getOrganization())
  PERSONAS = await listPersonas()
})

describe('packs', () => {
  it('every application has the same six groups, in order (spec 5.2)', () => {
    for (const pack of Object.values(PACKS)) {
      expect(pack.navigation.map((group) => group.id)).toEqual(NAV_GROUPS.map((group) => group.id))
    }
  })

  it('shared modules use one slug in every industry (spec 5.4)', () => {
    const shared = ['inventory', 'procurement', 'recipes', 'team', 'maintenance', 'guests', 'marketing', 'tasks', 'finance', 'analytics', 'reports', 'feedback']
    for (const pack of Object.values(PACKS)) {
      for (const item of pack.navigation.flatMap((group) => group.items)) {
        if (shared.includes(item.module)) expect(item.path.split('/')[0], `${pack.id}: ${item.label}`).toBe(item.module)
      }
    }
  })

  it('navigation matches the table in spec 5.2', () => {
    const labels = (industry: keyof typeof PACKS, group: string) =>
      PACKS[industry].navigation.find((entry) => entry.id === group)?.items.map((item) => item.label)
    expect(labels('hotel', 'operations')).toEqual(['Front desk', 'Reservations', 'Rooms', 'Housekeeping', 'Maintenance', 'Tasks'])
    expect(labels('hotel', 'products')).toEqual(['Inventory', 'Room standards', 'Linen', 'Procurement', 'Suppliers'])
    expect(labels('cafe', 'operations')).toEqual(['Tasks and checklists', 'Maintenance'])
    expect(labels('cafe', 'guests')).toEqual(['Customers', 'Marketing', 'Feedback'])
    expect(labels('restaurant', 'home')).toEqual(["Today's service"])
    expect(labels('restaurant', 'operations')).toEqual(['Reservations', 'Floor and tables', 'Kitchen', 'Food safety', 'Maintenance', 'Tasks'])
    expect(labels('nightclub', 'operations')).toEqual(['Events', 'Guest lists', 'VIP tables', 'Security and incidents', 'Maintenance', 'Tasks'])
    expect(labels('nightclub', 'performance')).toEqual(['Analytics', 'Ticketing', 'Finance', 'Reports'])
  })
})

describe('navigation per persona', () => {
  it('Group Owner sees all six groups in every unit', () => {
    const access = as('group-owner')
    for (const unitId of ['hotel-navela', 'navela-terrace', 'lobby-bar', 'mlin-centar', 'sol', 'dim', 'klub-orbita']) {
      expect(groups(access, unitId), unitId).toHaveLength(6)
    }
  })

  it('Financial Controller sees no Operations, Guests or Team group', () => {
    const access = as('financial-controller')
    expect(groups(access, 'hotel-navela')).toEqual(['Products and stock', 'Performance'])
    expect(items(access, 'hotel-navela')).toEqual(['Procurement', 'Suppliers', 'Revenue', 'Analytics', 'Finance', 'Reports'])
    expect(access.unitLanding('hotel-navela')).toBe('/unit/hotel-navela/finance')
  })

  it('Hotel General Manager sees the hotel, its outlets, and nothing else', () => {
    const access = as('hotel-gm')
    expect(groups(access, 'hotel-navela')).toHaveLength(6)
    expect(access.outletsOf('hotel-navela').map((outlet) => outlet.name)).toEqual(['Navela Terrace', 'Lobby Bar'])
    expect(groups(access, 'navela-terrace')).toHaveLength(6)
    expect(access.canOpenUnit('sol')).toBe(false)
    expect(access.canOpenGroup('portfolio')).toBe(false)
  })

  it('Receptionist: front office items only, lands on Front desk, no outlets', () => {
    const access = as('receptionist')
    expect(items(access, 'hotel-navela')).toEqual(['Front desk', 'Reservations', 'Rooms', 'Tasks', 'Guests'])
    expect(access.home()).toBe('/unit/hotel-navela/front-desk')
    expect(access.outletsOf('hotel-navela')).toEqual([])
    expect(access.canOpenUnitPath('hotel-navela', 'finance')).toBe(false)
    expect(access.canOpenUnitPath('hotel-navela', '')).toBe(false)
  })

  it('Housekeeper: Housekeeping and Tasks only', () => {
    const access = as('housekeeper')
    expect(items(access, 'hotel-navela')).toEqual(['Housekeeping', 'Tasks'])
    expect(access.home()).toBe('/unit/hotel-navela/housekeeping')
  })

  it('Cafe Manager: Mlin Centar only', () => {
    const access = as('cafe-manager')
    expect(groups(access, 'mlin-centar')).toHaveLength(6)
    expect(access.canOpenUnit('mlin-jarun')).toBe(false)
    expect(access.canOpenUnit('lobby-bar')).toBe(false)
  })

  it('Restaurant Manager: Sol is complete; Dim shows only tasks and schedule', () => {
    const access = as('restaurant-manager')
    expect(groups(access, 'sol')).toHaveLength(6)
    expect(items(access, 'dim')).toEqual(['Tasks', 'Schedule'])
    expect(access.unitLanding('dim')).toBe('/unit/dim/tasks')
    expect(access.canOpenUnitPath('dim', 'team')).toBe(false)
    expect(access.canOpenUnitPath('dim', 'team/schedule')).toBe(true)
  })

  it('Head Chef sees Kitchen, Recipes and Food safety', () => {
    const access = as('head-chef')
    expect(items(access, 'sol')).toEqual(['Kitchen', 'Food safety', 'Recipes and food cost'])
    expect(access.home()).toBe('/unit/sol/kitchen')
  })

  it('Host and Promoter see only their own area', () => {
    expect(items(as('host'), 'klub-orbita')).toEqual(['Guest lists'])
    expect(items(as('promoter'), 'klub-orbita')).toEqual(['Promoters'])
    expect(as('promoter').canOpenUnitPath('klub-orbita', 'guest-lists')).toBe(false)
  })

  it('only the Group Owner sees Administration in Phase 0', () => {
    const withAdmin = PERSONAS.filter((persona) => createAccess(persona, org, PACKS, {}).canOpenAdmin('modules')).map((persona) => persona.id)
    expect(withAdmin).toEqual(['group-owner'])
  })

  it('every persona has somewhere to land', () => {
    for (const persona of PERSONAS) {
      const home = createAccess(persona, org, PACKS, {}).home()
      expect(home, persona.id).not.toBe('/no-access')
    }
  })
})

describe('entitlements (filter 2)', () => {
  it('switching a module off removes its navigation items for that unit only', () => {
    const access = as('group-owner', { 'mlin-centar': ['procurement'] })
    expect(items(access, 'mlin-centar')).not.toContain('Procurement')
    expect(items(access, 'mlin-centar')).not.toContain('Suppliers')
    expect(items(access, 'mlin-jarun')).toContain('Procurement')
    expect(access.canOpenUnitPath('mlin-centar', 'procurement/suppliers')).toBe(false)
  })
})

describe('the sample data behind the shell (Phase 1)', () => {
  /** What the context switcher lists: the units and outlets a persona may open. */
  const openable = (personaId: string) => org.nodes.filter((node) => isUnitNode(node) && as(personaId).canOpenUnit(node.id)).map((node) => node.id)

  it('the context switcher shows the real sample organization, filtered per persona', () => {
    expect(org.nodes.filter((node) => node.kind === 'company').map((node) => node.name)).toEqual(['Navela Hotels d.o.o.', 'Mlin Coffee d.o.o.', 'Sol i Dim d.o.o.', 'Orbita Events d.o.o.'])
    expect(openable('group-owner')).toEqual(['hotel-navela', 'navela-terrace', 'lobby-bar', 'mlin-centar', 'mlin-jarun', 'mlin-maksimir', 'sol', 'dim', 'klub-orbita'])
    expect(openable('financial-controller')).toHaveLength(9)
    expect(openable('hotel-gm')).toEqual(['hotel-navela', 'navela-terrace', 'lobby-bar'])
    expect(openable('receptionist')).toEqual(['hotel-navela'])
    expect(openable('housekeeper')).toEqual(['hotel-navela'])
    expect(openable('cafe-manager')).toEqual(['mlin-centar'])
    expect(openable('restaurant-manager')).toEqual(['sol', 'dim'])
    expect(openable('head-chef')).toEqual(['sol'])
    expect(openable('venue-manager')).toEqual(['klub-orbita'])
    expect(openable('host')).toEqual(['klub-orbita'])
    expect(openable('promoter')).toEqual(['klub-orbita'])
  })

  it('a module switched off in the sample data leaves the navigation, and a reset brings it back', async () => {
    expect(items(as('cafe-manager', await getDisabledModules()), 'mlin-centar')).toContain('Inventory')
    await setModuleEnabled('mlin-centar', 'inventory', false)
    const disabled = await getDisabledModules()
    expect(items(as('cafe-manager', disabled), 'mlin-centar')).not.toContain('Inventory')
    expect(items(as('group-owner', disabled), 'mlin-jarun')).toContain('Inventory')
    expect(as('cafe-manager', disabled).canOpenUnitPath('mlin-centar', 'inventory')).toBe(false)
    await resetDemoData()
    expect(items(as('cafe-manager', await getDisabledModules()), 'mlin-centar')).toContain('Inventory')
  })

  it('notifications reach only the personas they concern', async () => {
    const notifications = await listNotifications()
    const seenBy = (personaId: string) => notifications.filter((entry) => notificationHref(entry, as(personaId)) !== null)
    const failed = notifications.find((entry) => entry.sentence === 'POS import failed')
    if (!failed) throw new Error('The failed import is missing')

    // The owner sees every story and every approval; the failed import opens Integrations.
    expect(seenBy('group-owner')).toHaveLength(notifications.length)
    expect(notificationHref(failed, as('group-owner'))).toBe('/admin/integrations')

    // The Cafe Manager runs Mlin Centar: its own approval, and nothing from the other cafes.
    const cafe = seenBy('cafe-manager')
    expect(new Set(cafe.map((entry) => entry.unitId))).toEqual(new Set(['mlin-centar']))
    expect(cafe.filter((entry) => entry.requires)).toHaveLength(1)
    expect(cafe.map((entry) => entry.sentence)).not.toContain('POS import failed')

    // The Financial Controller approves for all four companies and sees no operational exceptions.
    const controller = seenBy('financial-controller')
    expect(controller).toHaveLength(8)
    expect(controller.every((entry) => entry.requires?.action === 'approve')).toBe(true)

    // The Head Chef sees what touches the kitchen, and no approvals.
    const chef = seenBy('head-chef')
    expect(chef.map((entry) => entry.sentence)).toEqual(['Beef supplier raised prices 12%; food cost is rising'])
    expect(notificationHref(chef[0], as('head-chef'))).toBe('/unit/sol/recipes')

    expect(seenBy('venue-manager').map((entry) => entry.sentence)).toEqual(expect.arrayContaining(["Last Saturday's event stock is not reconciled", 'Guest-list no-show rate of promoter Bruno Jelić is 41%']))
    // An external promoter is never told about another promoter's figures (spec 6).
    expect(seenBy('promoter')).toEqual([])
    expect(seenBy('host')).toEqual([])
    const exceptions = await listExceptions({ unitIds: ['klub-orbita'] })
    expect(exceptions.filter((entry) => notificationHref(entry, as('promoter')) !== null)).toEqual([])
    expect(exceptions.filter((entry) => notificationHref(entry, as('venue-manager')) !== null)).toHaveLength(3)
  })

  it('search results resolve only where the persona may open the screen and see the data', async () => {
    const results = await searchEntities('milk', { unitIds: ['mlin-centar', 'sol'] })
    const visibleTo = (personaId: string) => results.filter((entry) => as(personaId).hrefFor(entry.target, entry.unitId) !== null && as(personaId).canSee(entry.category, entry.unitId))
    expect(visibleTo('cafe-manager').some((entry) => entry.type === 'item' && entry.title === 'Whole milk' && entry.unitId === 'mlin-centar')).toBe(true)
    expect(visibleTo('cafe-manager').every((entry) => entry.unitId === 'mlin-centar')).toBe(true)
    expect(visibleTo('host')).toEqual([])
  })
})

describe('links from search and notifications', () => {
  it('resolve to a route only when the persona may follow them', () => {
    expect(as('group-owner').hrefFor({ kind: 'admin', screen: 'integrations' }, 'mlin-maksimir')).toBe('/admin/integrations')
    expect(as('cafe-manager').hrefFor({ kind: 'admin', screen: 'integrations' }, 'mlin-maksimir')).toBeNull()
    expect(as('head-chef').hrefFor({ kind: 'unit', path: 'procurement' }, 'sol')).toBeNull()
    expect(as('restaurant-manager').hrefFor({ kind: 'unit', path: 'procurement' }, 'sol')).toBe('/unit/sol/procurement')
  })
})
