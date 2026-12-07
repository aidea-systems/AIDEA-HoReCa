import { matchRoutes } from 'react-router'
import { beforeAll, describe, expect, it } from 'vitest'

import { resolveException } from '@/apps/group/lib/exceptions'
import { personaById } from '@/core/access/personas'
import type { Persona } from '@/core/access/types'
import { createAccess, type Access } from '@/core/access/useAccess'
import { indexOrganization, type OrgIndex } from '@/core/context/organization'
import { getOrganization, getRoomStandards, listExceptions, listHousekeepingTasks, listPersonas, listRooms, listUnitAssistantAnswers } from '@/data/repositories'
import { moduleRoutes } from '@/modules/routes'

import { PACKS } from './packs'

/**
 * Phase 5: AIDEA Hotel (spec 8.4). Uses the real packs and the real module
 * routes, so it lives in src/app. The demo actions (check in, the guest bill,
 * check out, housekeeping) are tested with the repositories.
 */

const HOTEL = 'hotel-navela'
const hotel = PACKS.hotel
const routes = [...hotel.routes, ...moduleRoutes(hotel.modules)]
const opens = (path: string) => matchRoutes(routes, `/${path}`) !== null
const navigation = hotel.navigation.flatMap((group) => group.items)

let org: OrgIndex
let PERSONAS: Persona[] = []
const as = (personaId: string): Access => createAccess(personaById(PERSONAS, personaId), org, PACKS, {})
const openTo = (access: Access) => navigation.filter((item) => access.canOpenUnitPath(HOTEL, item.path)).map((item) => item.label)

beforeAll(async () => {
  org = indexOrganization(await getOrganization())
  PERSONAS = await listPersonas()
})

describe('the Hotel pack (spec 8.4)', () => {
  it('configures the ten shared modules the spec lists for the hotel, and no others', () => {
    expect(Object.keys(hotel.modules).sort()).toEqual(['analytics', 'feedback', 'finance', 'guests', 'inventory', 'maintenance', 'procurement', 'reports', 'tasks', 'team'])
  })

  it('every navigation item opens a screen: no placeholder and no dead link', () => {
    expect(navigation).toHaveLength(20)
    for (const item of navigation) expect(opens(item.path), item.label).toBe(true)
    for (const path of ['', 'front-desk', 'reservations', 'reservations/res-1/bill', 'rooms', 'housekeeping', 'room-standards', 'linen', 'revenue', 'inventory/count', 'procurement/suppliers']) expect(opens(path), path).toBe(true)
  })

  it('has no food-and-beverage screens of its own: the outlets are applications of their own', () => {
    for (const path of ['menu', 'recipes', 'kitchen', 'floor', 'food-safety', 'marketing', 'door', 'events']) expect(opens(path), path).toBe(false)
    const outlets = as('hotel-gm').outletsOf(HOTEL)
    expect(outlets.map((outlet) => outlet.name)).toEqual(['Navela Terrace', 'Lobby Bar'])
    expect(org.byId.get('navela-terrace')).toMatchObject({ industry: 'restaurant', parentId: HOTEL })
    expect(org.byId.get('lobby-bar')).toMatchObject({ industry: 'cafe', parentId: HOTEL })
    // Each outlet opens its own pack, with the screens the hotel does not have.
    expect(matchRoutes([...PACKS.restaurant.routes, ...moduleRoutes(PACKS.restaurant.modules)], '/floor')).not.toBeNull()
    expect(matchRoutes([...PACKS.cafe.routes, ...moduleRoutes(PACKS.cafe.modules)], '/menu')).not.toBeNull()
  })

  it('is configured for a hotel: department stores, quotes and approval limits, the room link and the code label', () => {
    expect(hotel.modules.inventory?.locationKinds).toEqual({ warehouse: 'Central warehouse', 'department-store': 'Department store' })
    expect(hotel.modules.inventory?.extraColumns).toEqual([{ id: 'linen-state', label: 'In circulation' }])
    expect(hotel.modules.procurement?.quoteComparison).toEqual({ requiredFrom: 1000 })
    const limits = hotel.modules.procurement?.approvalLimits ?? []
    expect(limits.map((limit) => limit.role)).toEqual(['Head of department', 'Purchasing officer', 'General Manager', 'Owner'])
    // Each step may approve more than the one before; the last has no limit.
    expect(limits.map((limit) => limit.upTo)).toEqual([500, 2500, 10000, null])
    expect(hotel.modules.maintenance).toMatchObject({ roomLink: { label: 'Room' }, qrLabel: true })
    // The other applications compare no quotes and print no code labels.
    for (const other of [PACKS.cafe, PACKS.restaurant]) {
      expect(other.modules.procurement?.quoteComparison, other.id).toBeUndefined()
      expect(other.modules.maintenance?.qrLabel ?? false, other.id).toBe(false)
    }
    // Room checklists are run on the Housekeeping screen, not under Tasks.
    expect(hotel.modules.tasks?.checklistKinds.map((entry) => entry.kind)).toEqual(['opening', 'closing'])
  })

  it('names occupancy, ADR, RevPAR and GOPPAR, and every measure Analytics shows, with a definition and a source', () => {
    for (const id of ['occupancy', 'adr', 'revpar', 'goppar', ...(hotel.modules.analytics?.metrics ?? [])]) {
      const metric = hotel.metrics.find((entry) => entry.id === id)
      expect(metric, id).toBeDefined()
      expect(metric?.definition.length ?? 0, id).toBeGreaterThan(20)
      expect(metric?.source, id).toContain('PMS import')
    }
    // Nothing is rung up on a till at the hotel: Analytics has no products to rank.
    expect(hotel.modules.analytics?.withoutProducts).toMatchObject({ categoryLabel: 'Department' })
    expect(hotel.modules.analytics?.quadrant).toBeUndefined()
  })

  it('every report of the catalogue is a table or leads to a screen that exists', () => {
    const reports = hotel.modules.reports?.reports ?? []
    expect(new Set(reports.map((report) => report.id)).size).toBe(reports.length)
    expect(reports.length).toBeGreaterThanOrEqual(20)
    for (const report of reports) {
      expect(Boolean(report.dataset) !== Boolean(report.screen), report.id).toBe(true)
      if (report.screen) expect(opens(report.screen.path), report.id).toBe(true)
      else expect(opens(`reports/${report.id}`), report.id).toBe(true)
    }
  })

  it('every suggested question has an answer with a source and a report that exists', async () => {
    expect(hotel.assistant.length).toBeGreaterThanOrEqual(6)
    const answers = await listUnitAssistantAnswers(HOTEL, { person: hotel.terms.person })
    for (const question of hotel.assistant) {
      const answer = answers.find((entry) => entry.id === question.id)
      expect(answer, question.question).toBeDefined()
      expect(answer?.answer.length ?? 0, question.question).toBeGreaterThan(20)
      expect(answer?.sources.length ?? 0, question.question).toBeGreaterThan(0)
      expect(opens(question.reportPath), question.question).toBe(true)
    }
    expect(answers.find((entry) => entry.id === 'rooms-out-of-order')?.answer).toMatch(/304/)
    expect(answers.find((entry) => entry.id === 'consumption-above-standard')?.answer).toMatch(/floor 3/i)
  })
})

describe('who sees what at the hotel (spec 6)', () => {
  it('the General Manager has every screen, approves in housekeeping and opens both outlets', () => {
    const access = as('hotel-gm')
    expect(openTo(access)).toHaveLength(20)
    expect(access.unitLanding(HOTEL)).toBe('/unit/hotel-navela')
    // Whoever may approve in housekeeping sees the supervisor board.
    expect(access.can('approve', { type: 'module', module: 'housekeeping' }, HOTEL)).toBe(true)
    expect(access.canSee('financial', HOTEL)).toBe(true)
    for (const outlet of ['navela-terrace', 'lobby-bar']) expect(access.canOpenUnit(outlet), outlet).toBe(true)
  })

  it('the Receptionist has the front office and nothing of housekeeping, stock or money', () => {
    const access = as('receptionist')
    expect(openTo(access)).toEqual(['Front desk', 'Reservations', 'Rooms', 'Tasks', 'Guests'])
    expect(access.unitLanding(HOTEL)).toBe('/unit/hotel-navela/front-desk')
    // The guest bill belongs to Reservations.
    expect(access.canOpenUnitPath(HOTEL, 'reservations/res-1/bill')).toBe(true)
    for (const path of ['', 'housekeeping', 'room-standards', 'linen', 'revenue', 'analytics', 'finance', 'inventory', 'procurement', 'maintenance']) expect(access.canOpenUnitPath(HOTEL, path), path).toBe(false)
    expect(access.can('edit', { type: 'module', module: 'front-desk' }, HOTEL)).toBe(true)
    expect(access.can('create', { type: 'module', module: 'reservations' }, HOTEL)).toBe(true)
    expect(access.can('edit', { type: 'module', module: 'housekeeping' }, HOTEL)).toBe(false)
    expect(access.canSee('guest-personal', HOTEL)).toBe(true)
    expect(access.canSee('financial', HOTEL)).toBe(false)
    expect(access.outletsOf(HOTEL)).toEqual([])
  })

  it('the Housekeeper has "My rooms" and tasks: no guest data, no board, no other screen', async () => {
    const access = as('housekeeper')
    expect(openTo(access)).toEqual(['Housekeeping', 'Tasks'])
    expect(access.unitLanding(HOTEL)).toBe('/unit/hotel-navela/housekeeping')
    for (const path of ['', 'front-desk', 'reservations', 'reservations/res-1/bill', 'rooms', 'room-standards', 'linen', 'revenue', 'guests', 'maintenance']) expect(access.canOpenUnitPath(HOTEL, path), path).toBe(false)
    expect(access.can('edit', { type: 'module', module: 'housekeeping' }, HOTEL)).toBe(true)
    // Not a supervisor: the board, assigning and inspecting are not theirs.
    expect(access.can('approve', { type: 'module', module: 'housekeeping' }, HOTEL)).toBe(false)
    expect(access.canSee('guest-personal', HOTEL)).toBe(false)
    expect(access.outletsOf(HOTEL)).toEqual([])

    // The rooms on their list are the ones assigned to them.
    const tasks = await listHousekeepingTasks(HOTEL, { userId: 'housekeeper' })
    const mine = tasks.filter((task) => task.mine)
    expect(mine.length).toBeGreaterThan(0)
    expect(mine.length).toBeLessThan(tasks.length)
    for (const task of mine) expect(task.assigneeName).toBe('Marija Jurić')
  })
})

describe("the hotel's stories (spec 7.3)", () => {
  it('room 304 is out of order, and its exception opens the room', async () => {
    const room = (await listRooms(HOTEL)).find((entry) => entry.number === '304')
    expect(room).toMatchObject({ status: 'out-of-order', floor: 3 })
    const exception = (await listExceptions()).find((entry) => entry.kind === 'room-out-of-order')
    if (!exception || !room) throw new Error('The out-of-order exception is missing')
    expect(exception).toMatchObject({ unitId: HOTEL, sentence: 'Room 304 is out of order' })
    expect(resolveException(exception, as('group-owner'), org, PACKS)).toMatchObject({ href: `/unit/hotel-navela/rooms?record=${room.id}`, screen: 'Rooms', opensRecord: true })
    expect(resolveException(exception, as('hotel-gm'), org, PACKS)).toMatchObject({ href: `/unit/hotel-navela/rooms?record=${room.id}` })
    // The housekeeper may not open Rooms, so the exception is not theirs.
    expect(resolveException(exception, as('housekeeper'), org, PACKS)).toBeNull()
  })

  it('shampoo on floor 3 is 18% above the standard, and its exception opens Room standards', async () => {
    const standards = await getRoomStandards(HOTEL)
    const alert = standards.consumption.find((row) => row.alert)
    expect(alert).toMatchObject({ floor: 3 })
    expect(Math.round((alert?.variance ?? 0) * 100)).toBe(18)
    const exception = (await listExceptions()).find((entry) => entry.kind === 'consumption-above-standard')
    if (!exception) throw new Error('The consumption exception is missing')
    expect(exception.sentence).toMatch(/^Shampoo.* consumption on floor 3 is 18% above standard$/)
    expect(resolveException(exception, as('group-owner'), org, PACKS)).toMatchObject({ href: '/unit/hotel-navela/room-standards', screen: 'Room standards' })
  })
})
