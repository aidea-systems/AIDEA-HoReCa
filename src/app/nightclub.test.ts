import { matchRoutes } from 'react-router'
import { beforeAll, describe, expect, it } from 'vitest'

import { resolveException } from '@/apps/group/lib/exceptions'
import { personaById } from '@/core/access/personas'
import type { Persona } from '@/core/access/types'
import { createAccess, type Access } from '@/core/access/useAccess'
import { indexOrganization, type OrgIndex } from '@/core/context/organization'
import { NotFoundError, getOrganization, getPromoterList, listEventAllocations, listExceptions, listPersonas, listPromoters, listUnitAssistantAnswers, listUnitAttention } from '@/data/repositories'
import { moduleRoutes } from '@/modules/routes'

import { PACKS } from './packs'

/**
 * Phase 6: AIDEA Nightclub (spec 8.7). Uses the real packs and the real module
 * routes, so it lives in src/app. Runs on the real clock: what it checks holds
 * on any day of the demo.
 */

const CLUB = 'klub-orbita'
const club = PACKS.nightclub
const routes = [...club.routes, ...moduleRoutes(club.modules)]
const opens = (path: string) => matchRoutes(routes, `/${path}`) !== null
const navigation = club.navigation.flatMap((group) => group.items)

let org: OrgIndex
let PERSONAS: Persona[] = []
const as = (personaId: string): Access => createAccess(personaById(PERSONAS, personaId), org, PACKS, {})
const openTo = (access: Access) => navigation.filter((item) => access.canOpenUnitPath(CLUB, item.path)).map((item) => item.label)
const may = (access: Access, action: Parameters<Access['can']>[0], module: string) => access.can(action, { type: 'module', module }, CLUB)

beforeAll(async () => {
  org = indexOrganization(await getOrganization())
  PERSONAS = await listPersonas()
})

describe('the Nightclub pack (spec 8.7)', () => {
  it('configures the shared modules a venue uses', () => {
    expect(Object.keys(club.modules).sort()).toEqual(['analytics', 'feedback', 'finance', 'guests', 'inventory', 'maintenance', 'marketing', 'procurement', 'recipes', 'reports', 'tasks', 'team'])
  })

  it('every navigation item opens a screen: no placeholder and no dead link', () => {
    expect(navigation).toHaveLength(22)
    for (const item of navigation) expect(opens(item.path), item.label).toBe(true)
    for (const path of ['', 'events', 'events/ev-1', 'guest-lists', 'vip', 'promoters', 'ticketing', 'security', 'menu', 'inventory/count', 'procurement/suppliers', 'team/schedule']) expect(opens(path), path).toBe(true)
    // No screens of the other applications, and no till.
    for (const path of ['front-desk', 'reservations', 'rooms', 'housekeeping', 'kitchen', 'floor', 'food-safety', 'revenue', 'pos', 'orders', 'register']) expect(opens(path), path).toBe(false)
  })

  it('is configured for a venue: stock per bar with event allocation, event shifts, event profitability', () => {
    expect(club.modules.inventory?.locationKinds).toEqual({ stockroom: 'Central stockroom', bar: 'Bar' })
    expect(club.modules.inventory?.eventAllocation).toEqual({ label: 'Event allocation' })
    expect(club.modules.team?.eventShifts).toBe(true)
    expect(club.modules.finance?.eventProfitability).toEqual({ label: 'Event profitability', eventPath: 'events' })
    expect(opens(club.modules.finance?.eventProfitability?.eventPath ?? '')).toBe(true)
    expect(club.modules.analytics?.dimensions?.map((dimension) => dimension.kind)).toEqual(['event', 'service-period'])
    // Incidents live on Security and incidents, not under Tasks.
    expect(club.modules.tasks?.incidents).toBe(false)
    // The other applications have none of this.
    for (const other of [PACKS.cafe, PACKS.restaurant, PACKS.hotel]) {
      expect(other.modules.inventory?.eventAllocation, other.id).toBeUndefined()
      expect(other.modules.team?.eventShifts ?? false, other.id).toBe(false)
      expect(other.modules.finance?.eventProfitability, other.id).toBeUndefined()
    }
  })

  it('groups the night by business day, 18:00 to 06:00', () => {
    const parts = club.modules.analytics?.dimensions?.find((dimension) => dimension.kind === 'service-period')
    if (parts?.kind !== 'service-period') throw new Error('The time of night is missing')
    expect(parts.periods[0].fromHour).toBe(18)
    expect(parts.periods[parts.periods.length - 1].toHour).toBe(30)
    // The parts follow each other without a gap.
    for (let index = 1; index < parts.periods.length; index++) expect(parts.periods[index].fromHour).toBe(parts.periods[index - 1].toHour)
  })

  it('names every measure Analytics shows, with a definition and a source', () => {
    for (const id of club.modules.analytics?.metrics ?? []) {
      const metric = club.metrics.find((entry) => entry.id === id)
      expect(metric, id).toBeDefined()
      expect(metric?.definition.length ?? 0, id).toBeGreaterThan(20)
      expect(metric?.source, id).toContain('POS import')
    }
  })

  it('every report of the catalogue is a table or leads to a screen that exists', () => {
    const reports = club.modules.reports?.reports ?? []
    expect(new Set(reports.map((report) => report.id)).size).toBe(reports.length)
    expect(reports.length).toBeGreaterThanOrEqual(25)
    for (const report of reports) {
      expect(Boolean(report.dataset) !== Boolean(report.screen), report.id).toBe(true)
      if (report.screen) expect(opens(report.screen.path), report.id).toBe(true)
      else expect(opens(`reports/${report.id}`), report.id).toBe(true)
    }
  })

  it('every suggested question has an answer with a source and a report that exists', async () => {
    expect(club.assistant.length).toBeGreaterThanOrEqual(6)
    const answers = await listUnitAssistantAnswers(CLUB, { person: club.terms.person })
    for (const question of club.assistant) {
      const answer = answers.find((entry) => entry.id === question.id)
      expect(answer, question.question).toBeDefined()
      expect(answer?.answer.length ?? 0, question.question).toBeGreaterThan(20)
      expect(answer?.sources.length ?? 0, question.question).toBeGreaterThan(0)
      expect(opens(question.reportPath), question.question).toBe(true)
    }
    expect(answers.find((entry) => entry.id === 'stock-out-forecast')?.answer).toMatch(/vodka/i)
    expect(answers.find((entry) => entry.id === 'promoter-arrivals')?.answer).toMatch(/Bruno Jelić/)
  })
})

describe('who sees what at the venue (spec 6)', () => {
  it('the Venue Manager has every screen, security incidents included', () => {
    const access = as('venue-manager')
    expect(openTo(access)).toHaveLength(22)
    expect(access.unitLanding(CLUB)).toBe('/unit/klub-orbita')
    expect(access.canSee('security-incident', CLUB)).toBe(true)
    expect(may(access, 'manage', 'guest-lists')).toBe(true)
    expect(may(access, 'manage', 'promoters')).toBe(true)
  })

  it('the Host has guest-list check-in and nothing else: no other event, no stock, no money, no incidents', () => {
    const access = as('host')
    expect(openTo(access)).toEqual(['Guest lists'])
    expect(access.unitLanding(CLUB)).toBe('/unit/klub-orbita/guest-lists')
    expect(may(access, 'edit', 'guest-lists')).toBe(true)
    // The lists of other nights and adding names belong to those who manage the lists.
    expect(may(access, 'manage', 'guest-lists')).toBe(false)
    expect(may(access, 'create', 'guest-lists')).toBe(false)
    for (const path of ['', 'events', 'events/ev-1', 'vip', 'security', 'promoters', 'ticketing', 'guests', 'inventory', 'finance']) expect(access.canOpenUnitPath(CLUB, path), path).toBe(false)
    expect(access.canSee('security-incident', CLUB)).toBe(false)
    expect(access.canSee('financial', CLUB)).toBe(false)
  })

  it('the Promoter has their portal only, and registers guests without managing anyone', () => {
    const access = as('promoter')
    expect(openTo(access)).toEqual(['Promoters'])
    expect(access.unitLanding(CLUB)).toBe('/unit/klub-orbita/promoters')
    expect(may(access, 'create', 'promoters')).toBe(true)
    expect(may(access, 'manage', 'promoters')).toBe(false)
    for (const path of ['', 'events', 'guest-lists', 'vip', 'security', 'ticketing', 'guests', 'marketing']) expect(access.canOpenUnitPath(CLUB, path), path).toBe(false)
    expect(access.canSee('guest-personal', CLUB)).toBe(false)
    // The questions about every promoter or every list are not offered to them.
    const offered = club.assistant.filter((question) => !question.requires || may(access, question.requires.action, question.requires.module))
    expect(offered.map((question) => question.id)).not.toContain('promoter-arrivals')
  })

  it("the Promoter cannot reach another promoter's list, whatever its address", async () => {
    const promoters = await listPromoters(CLUB)
    expect(promoters.length).toBeGreaterThan(2)
    const ids = ['gl-none', ...promoters.filter((promoter) => promoter.name !== 'Ante Matić').map((promoter) => promoter.id)]
    for (const id of ids) await expect(getPromoterList(id, { userId: 'promoter' })).rejects.toBeInstanceOf(NotFoundError)
  })

  it('Finance sees ticketing and the money, never guest lists, promoters or incidents', () => {
    const access = as('financial-controller')
    const open = openTo(access)
    expect(open).toEqual(expect.arrayContaining(['Ticketing', 'Finance', 'Analytics']))
    for (const label of ['Tonight', 'Events', 'Guest lists', 'VIP tables', 'Security and incidents', 'Promoters']) expect(open, label).not.toContain(label)
    expect(access.canSee('security-incident', CLUB)).toBe(false)
  })

  it('incidents are absent for a reader without the security-incident category', async () => {
    const restricted = await listUnitAttention(CLUB, { includeRestricted: false })
    expect(restricted.some((item) => item.category === 'security-incident')).toBe(false)
    const all = await listUnitAttention(CLUB, { includeRestricted: true })
    expect(all.length).toBeGreaterThanOrEqual(restricted.length)
  })
})

describe("Klub Orbita's stories (spec 7.3)", () => {
  it("last Saturday's event stock is not reconciled, and its exception opens the allocation", async () => {
    const exception = (await listExceptions()).find((entry) => entry.kind === 'event-stock-unreconciled')
    if (!exception) throw new Error('The unreconciled stock exception is missing')
    expect(exception).toMatchObject({ unitId: CLUB, sentence: "Last Saturday's event stock is not reconciled" })
    const allocation = (await listEventAllocations(CLUB)).find((entry) => entry.status === 'not reconciled')
    expect(allocation?.id).toBe(exception.recordId)
    expect(resolveException(exception, as('venue-manager'), org, PACKS)).toMatchObject({ href: `/unit/klub-orbita/inventory?allocation=${allocation?.id}`, screen: 'Inventory', opensRecord: true })
    expect(resolveException(exception, as('host'), org, PACKS)).toBeNull()
  })

  it("Bruno Jelić's guest-list no-show rate is 41%, for those who manage promoters only", async () => {
    const exception = (await listExceptions()).find((entry) => entry.kind === 'promoter-no-show')
    if (!exception) throw new Error('The promoter exception is missing')
    expect(exception).toMatchObject({ unitId: CLUB, sentence: 'Guest-list no-show rate of promoter Bruno Jelić is 41%' })
    const bruno = (await listPromoters(CLUB)).find((promoter) => promoter.name === 'Bruno Jelić')
    expect(resolveException(exception, as('venue-manager'), org, PACKS)).toMatchObject({ href: `/unit/klub-orbita/promoters?record=${bruno?.id}`, screen: 'Promoters' })
    // Another promoter is never told, and neither is the door.
    expect(resolveException(exception, as('promoter'), org, PACKS)).toBeNull()
    expect(resolveException(exception, as('host'), org, PACKS)).toBeNull()
  })

  it('vodka is predicted to run out, and its exception opens the item', async () => {
    const exception = (await listExceptions()).find((entry) => entry.kind === 'stock-out-forecast')
    if (!exception) throw new Error('The stock-out exception is missing')
    expect(exception.unitId).toBe(CLUB)
    expect(exception.sentence).toMatch(/^Vodka predicted to run out (tonight|before Saturday)$/)
    expect(resolveException(exception, as('venue-manager'), org, PACKS)).toMatchObject({ href: `/unit/klub-orbita/inventory?record=${exception.recordId}`, screen: 'Inventory', opensRecord: true })
  })
})
