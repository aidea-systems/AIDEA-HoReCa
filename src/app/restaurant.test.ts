import { matchRoutes } from 'react-router'
import { beforeAll, describe, expect, it } from 'vitest'

import { resolveException } from '@/apps/group/lib/exceptions'
import { personaById } from '@/core/access/personas'
import type { Persona } from '@/core/access/types'
import { createAccess, type Access } from '@/core/access/useAccess'
import { indexOrganization, type OrgIndex } from '@/core/context/organization'
import { SHARED_MODULE_IDS } from '@/core/packs'
import { getFloorPlan, getFoodSafety, getKitchenBoard, getMenuStructure, getOrganization, getReservationAnalytics, getRestaurantSetup, getServiceDay, listExceptions, listPersonas, listRecipes, listStockItems, listUnitAssistantAnswers } from '@/data/repositories'
import { moduleRoutes } from '@/modules/routes'

import { PACKS } from './packs'

/**
 * Phase 4: AIDEA Restaurant (spec 8.6). Uses the real packs and the real module
 * routes, so it lives in src/app. The demo actions (create, seat, release, the
 * kitchen and food-safety records) are tested with the repositories.
 */

const restaurant = PACKS.restaurant
const routes = [...restaurant.routes, ...moduleRoutes(restaurant.modules)]
const opens = (path: string) => matchRoutes(routes, `/${path}`) !== null

let org: OrgIndex
let PERSONAS: Persona[] = []
const as = (personaId: string): Access => createAccess(personaById(PERSONAS, personaId), org, PACKS, {})

beforeAll(async () => {
  org = indexOrganization(await getOrganization())
  PERSONAS = await listPersonas()
})

describe('the Restaurant pack (spec 8.6)', () => {
  it('configures every shared module of spec 8.3', () => {
    for (const id of SHARED_MODULE_IDS) expect(restaurant.modules[id], id).toBeDefined()
  })

  it('every navigation item opens a screen: no placeholder and no dead link', () => {
    const items = restaurant.navigation.flatMap((group) => group.items)
    expect(items).toHaveLength(20)
    for (const item of items) expect(opens(item.path), item.label).toBe(true)
    for (const path of ['reservations', 'floor', 'menu', 'kitchen', 'food-safety', 'inventory/count']) expect(opens(path), path).toBe(true)
    // Screens of other industries are not here.
    for (const path of ['rooms', 'front-desk', 'door', 'events']) expect(opens(path), path).toBe(false)
  })

  it('is configured for a kitchen: sub-recipes and yields, a cellar, temperature at receiving', () => {
    expect(restaurant.modules.recipes).toMatchObject({ subRecipes: true, costLabel: 'Food cost' })
    expect(restaurant.modules.inventory?.locationKinds).toMatchObject({ 'kitchen-storage': 'Kitchen storage', cellar: 'Cellar', bar: 'Bar' })
    expect(restaurant.modules.inventory?.extraColumns.map((column) => column.label)).toEqual(['Vintage'])
    expect(restaurant.modules.procurement?.receivingTemperature).toEqual({ label: 'Temperature at receiving', maxC: 4 })
    // Food-safety checklists are run on the Food safety screen, by those who may open it.
    expect(restaurant.modules.tasks?.checklistKinds.map((entry) => entry.kind)).toEqual(['opening', 'service', 'closing'])
  })

  it('names every measure Analytics shows in its metric catalogue, with a definition and a source', () => {
    const shown = restaurant.modules.analytics?.metrics ?? []
    expect(shown.length).toBeGreaterThanOrEqual(4)
    for (const id of shown) {
      const metric = restaurant.metrics.find((entry) => entry.id === id)
      expect(metric, id).toBeDefined()
      expect(metric?.definition.length ?? 0, id).toBeGreaterThan(20)
      expect(metric?.source, id).toContain('POS import')
    }
  })

  it('every report of the catalogue is a table or leads to a screen that exists', () => {
    const reports = restaurant.modules.reports?.reports ?? []
    expect(new Set(reports.map((report) => report.id)).size).toBe(reports.length)
    expect(reports.length).toBeGreaterThanOrEqual(20)
    for (const report of reports) {
      expect(Boolean(report.dataset) !== Boolean(report.screen), report.id).toBe(true)
      if (report.screen) expect(opens(report.screen.path), report.id).toBe(true)
      else expect(opens(`reports/${report.id}`), report.id).toBe(true)
    }
  })

  it('asks nine questions of Restaurant PRD 27.1, and each has an answer and a report that exists', async () => {
    expect(restaurant.assistant).toHaveLength(9)
    const answers = await listUnitAssistantAnswers('sol', { person: restaurant.terms.person })
    for (const question of restaurant.assistant) {
      const answer = answers.find((entry) => entry.id === question.id)
      expect(answer, question.question).toBeDefined()
      expect(answer?.answer.length ?? 0, question.question).toBeGreaterThan(20)
      expect(answer?.sources.length ?? 0, question.question).toBeGreaterThan(0)
      expect(opens(question.reportPath), question.question).toBe(true)
    }
  })
})

describe('Navela Terrace, the hotel outlet, opens this same application', () => {
  it('is a unit of the restaurant industry under the hotel, with the pack of Sol and Dim', () => {
    const terrace = org.byId.get('navela-terrace')
    expect(terrace).toMatchObject({ industry: 'restaurant', parentId: 'hotel-navela' })
    for (const unitId of ['sol', 'dim']) expect(org.byId.get(unitId)).toMatchObject({ industry: 'restaurant' })
    expect(PACKS.restaurant.routes.length).toBe(6)
  })

  it('the hotel General Manager lands on its service and opens every group of the navigation', () => {
    const access = as('hotel-gm')
    expect(access.canOpenUnit('navela-terrace')).toBe(true)
    expect(access.unitLanding('navela-terrace')).toBe('/unit/navela-terrace')
    for (const path of ['reservations', 'floor', 'menu', 'kitchen', 'food-safety', 'recipes']) expect(access.canOpenUnitPath('navela-terrace', path), path).toBe(true)
    // The Restaurant Manager of Sol has no business in the hotel's outlet.
    expect(as('restaurant-manager').canOpenUnit('navela-terrace')).toBe(false)
  })

  it('has its own services, floor, menu and kitchen', async () => {
    const [setup, floor, menu, day] = await Promise.all([getRestaurantSetup('navela-terrace'), getFloorPlan('navela-terrace'), getMenuStructure('navela-terrace'), getServiceDay('navela-terrace')])
    expect(setup.services.map((service) => service.name)).toEqual(['Breakfast', 'Dinner'])
    expect(floor.tables.length).toBeGreaterThan(5)
    expect(menu.sections.map((section) => section.name)).toContain('Breakfast')
    expect(day.services.map((service) => service.name)).toEqual(['Breakfast', 'Dinner'])
    // Sol serves no breakfast, and its menu has no such section.
    const sol = await getMenuStructure('sol')
    expect(sol.services.map((service) => service.name)).toEqual(['Lunch', 'Dinner'])
    expect(sol.sections.map((section) => section.name)).not.toContain('Breakfast')
  })
})

describe('who sees what (spec 6)', () => {
  it('the Restaurant Manager has all of Sol, and only tasks and the schedule at Dim', () => {
    const access = as('restaurant-manager')
    for (const item of restaurant.navigation.flatMap((group) => group.items)) expect(access.canOpenUnitPath('sol', item.path), item.label).toBe(true)
    const atDim = restaurant.navigation.flatMap((group) => group.items).filter((item) => access.canOpenUnitPath('dim', item.path))
    expect(atDim.map((item) => item.label)).toEqual(['Tasks', 'Schedule'])
    expect(access.unitLanding('dim')).toBe('/unit/dim/tasks')
  })

  it('the Head Chef has Kitchen, Recipes and Food safety, and no guest data', async () => {
    const access = as('head-chef')
    const open = restaurant.navigation.flatMap((group) => group.items).filter((item) => access.canOpenUnitPath('sol', item.path))
    expect(open.map((item) => item.label)).toEqual(['Kitchen', 'Food safety', 'Recipes and food cost'])
    expect(access.unitLanding('sol')).toBe('/unit/sol/kitchen')
    expect(access.canSee('guest-personal', 'sol')).toBe(false)
    expect(access.canSee('operational', 'sol')).toBe(true)
    for (const path of ['', 'reservations', 'floor', 'guests', 'tasks']) expect(access.canOpenUnitPath('sol', path), path).toBe(false)
    // They record in the kitchen and on the food-safety screen, checklists included.
    expect(access.can('edit', { type: 'module', module: 'kitchen' }, 'sol')).toBe(true)
    expect(access.can('edit', { type: 'module', module: 'food-safety' }, 'sol')).toBe(true)
    expect(access.can('edit', { type: 'module', module: 'tasks' }, 'sol')).toBe(false)

    // What the kitchen reads about the day is counts by service: no name and no phone number.
    const board = await getKitchenBoard('sol')
    expect(Object.keys(board.covers[0]).sort()).toEqual(['booked', 'service'])
  })
})

describe("Sol's beef price story (spec 7.3)", () => {
  it('the supplier raised the beef price 12%, and the dishes with beef cost more to make', async () => {
    const [items, recipes] = await Promise.all([listStockItems('sol'), listRecipes('sol')])
    expect(items.some((item) => /beef/i.test(item.name))).toBe(true)
    const rising = recipes.filter((recipe) => recipe.kind === 'product' && recipe.costChange >= 0.03)
    expect(rising.length).toBeGreaterThan(0)
    // Sub-recipes carry the rise into the dishes that use them.
    expect(recipes.filter((recipe) => recipe.kind === 'sub-recipe').map((recipe) => recipe.name)).toEqual(expect.arrayContaining(['Demi-glace', 'Beef ragù']))
    expect(recipes.find((recipe) => recipe.name === 'Beef ragù')?.costChange ?? 0).toBeGreaterThan(0.03)

    const answers = await listUnitAssistantAnswers('sol', { person: restaurant.terms.person })
    expect(answers.find((entry) => entry.id === 'supplier-price-rise')?.answer).toMatch(/^Mesnica Brdo raised prices most: 12%/)
    expect(answers.find((entry) => entry.id === 'rising-food-cost')?.answer).toMatch(/cost at least 2% more to make/)
  })

  it('its exception opens Recipes and food cost, and the Head Chef is told too', async () => {
    const beef = (await listExceptions()).find((entry) => entry.kind === 'supplier-price-rise')
    if (!beef) throw new Error('The beef exception is missing')
    expect(beef).toMatchObject({ unitId: 'sol', sentence: 'Beef supplier raised prices 12%; food cost is rising' })
    expect(resolveException(beef, as('group-owner'), org, PACKS)).toMatchObject({ href: '/unit/sol/recipes', screen: 'Recipes and food cost', opensRecord: true })
    expect(resolveException(beef, as('head-chef'), org, PACKS)).toMatchObject({ href: '/unit/sol/recipes', opensRecord: true })
  })

  it('Friday is the day of no-shows at Sol: 14% against a few percent on other days', async () => {
    const analytics = await getReservationAnalytics('sol')
    // The week starts on Monday.
    expect(analytics.byWeekday.map((day) => day.weekday)).toEqual(['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'])
    const friday = analytics.byWeekday[4]
    expect(friday.noShowRate).toBeGreaterThan(0.12)
    expect(friday.noShowRate).toBeLessThan(0.16)
    for (const day of analytics.byWeekday.filter((entry) => entry !== friday)) expect(day.noShowRate, day.weekday).toBeLessThan(0.09)
    const noShow = (await listExceptions()).find((entry) => entry.kind === 'no-show-rate')
    if (!noShow) throw new Error('The no-show exception is missing')
    expect(resolveException(noShow, as('group-owner'), org, PACKS)).toMatchObject({ href: '/unit/sol/reservations', screen: 'Reservations', opensRecord: true })
  })
})

describe("Dim's overdue temperature check (spec 7.3)", () => {
  it('the walk-in fridge is the one check that is overdue, and it is critical', async () => {
    const [dim, sol] = await Promise.all([getFoodSafety('dim'), getFoodSafety('sol')])
    expect(dim.equipment.filter((entry) => entry.overdue).map((entry) => entry.name)).toEqual(['Walk-in fridge'])
    expect(sol.equipment.filter((entry) => entry.overdue)).toEqual([])

    const overdue = (await listExceptions()).find((entry) => entry.kind === 'temperature-overdue')
    if (!overdue) throw new Error('The temperature exception is missing')
    expect(overdue).toMatchObject({ unitId: 'dim', severity: 'critical' })
    // The link opens the fridge itself on the Food safety screen.
    expect(resolveException(overdue, as('group-owner'), org, PACKS)).toMatchObject({ href: `/unit/dim/food-safety?record=${dim.equipment[0].id}`, screen: 'Food safety', opensRecord: true })
    // At Dim the Restaurant Manager is an employee: food safety there is not theirs to open.
    expect(resolveException(overdue, as('restaurant-manager'), org, PACKS)).toBeNull()

    const answers = await listUnitAssistantAnswers('dim', { person: restaurant.terms.person })
    expect(answers.find((entry) => entry.id === 'overdue-food-safety')?.answer).toMatch(/^1 temperature check is overdue: the walk-in fridge/)
  })
})
