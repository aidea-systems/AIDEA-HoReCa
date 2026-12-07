import { afterAll, beforeEach, describe, expect, it } from 'vitest'

import { configureDemoStore, getWorld, resetWorld } from '../store'
import {
  ActionError,
  NotFoundError,
  addGuestListEntry,
  checkInGuestListEntry,
  findGuestListEntries,
  getEvent,
  getEventTicketing,
  getPerson,
  getPromoterList,
  getPromoterPortal,
  getSalesBreakdown,
  getTonight,
  getVipFloor,
  listEventAllocations,
  listEventResults,
  listEvents,
  listGuestLists,
  listPromoters,
  listStockAlerts,
  listTicketedEvents,
  setVipReservationStatus,
} from './index'

/**
 * Phase 6: the nightclub (spec 8.7). Friday 4 December 2026 at 23:30: the
 * night is on, last Saturday's stock was never counted back and the vodka
 * will not last the weekend.
 */
const NOW = new Date(2026, 11, 4, 23, 30)
const CLUB = 'klub-orbita'
const DOOR = 'Nika Šimić'
const MANAGER = 'Luka Pavlović'

configureDemoStore({ clock: () => NOW, latency: [0, 0] })
beforeEach(() => resetWorld())
afterAll(() => configureDemoStore({ latency: [150, 400] }))

const club = () => getWorld().nightclubs[CLUB]

async function tonightsEvent() {
  const tonight = await getTonight(CLUB)
  if (!tonight.event) throw new Error('Nothing is on tonight')
  return { tonight, event: tonight.event }
}

describe('Tonight and the business day (18:00 to 06:00)', () => {
  it('Tonight is the live event of the business date; ticket sales and entry scans are separate figures', async () => {
    const { tonight, event } = await tonightsEvent()
    expect(event.status).toBe('live')
    expect(event.businessDate).toEqual(new Date(2026, 11, 4))
    expect(tonight.tickets.sold).toBeGreaterThan(0)
    expect(tonight.tickets.scanned).toBeGreaterThan(0)
    expect(tonight.tickets.scanned).toBeLessThan(tonight.tickets.sold)
    // The hours of the night run from the doors past midnight.
    expect(tonight.byHour[0].hour).toBe(event.doorsAt.getHours())
    expect(tonight.byHour.map((row) => row.hour)).toContain(2)
    // Attendance is scans, guest-list arrivals with their plus-ones and VIP parties: never tickets sold.
    const vip = club().vipReservations.filter((entry) => entry.eventId === event.id && (entry.status === 'arrived' || entry.status === 'completed'))
    expect(tonight.attendance).toBe(tonight.tickets.scanned + tonight.guestList.guests + vip.reduce((sum, entry) => sum + entry.partySize, 0))
  })

  it('at 02:00 the night still belongs to the business day before', async () => {
    const late = new Date(2026, 11, 5, 2, 0)
    configureDemoStore({ clock: () => late })
    try {
      resetWorld()
      const tonight = await getTonight(CLUB)
      expect(tonight.event?.businessDate).toEqual(new Date(2026, 11, 4))
      expect(tonight.event?.status).toBe('live')
    } finally {
      configureDemoStore({ clock: () => NOW })
    }
  })

  it('the events list and the event page agree, and each night is one business date', async () => {
    const events = await listEvents(CLUB)
    expect(events.length).toBeGreaterThan(20)
    // In date order, one event per business date.
    expect(events.map((event) => event.doorsAt.getTime())).toEqual([...events.map((event) => event.doorsAt.getTime())].sort((a, b) => a - b))
    expect(new Set(events.map((event) => event.businessDate.getTime())).size).toBe(events.length)
    for (const event of events) expect(event.endsAt.getDate(), event.name).not.toBe(event.businessDate.getDate())

    const { event } = await tonightsEvent()
    const listed = events.find((entry) => entry.id === event.id)
    const detail = await getEvent(event.id)
    expect(detail.unitId).toBe(CLUB)
    expect(detail.figures.attendance).toBe(listed?.attendance)
    expect(detail.lists.reduce((sum, list) => sum + list.registered, 0)).toBe(listed?.guestList.registered)
    expect(detail.figures.started).toBe(true)
    expect(detail.figures.finished).toBe(false)
    await expect(getEvent('ev-none')).rejects.toBeInstanceOf(NotFoundError)
  })

  it('sales by event put every business date under its event; the dates without one are a line of their own', async () => {
    const rows = await getSalesBreakdown(CLUB, 28, { kind: 'event' })
    expect(rows.length).toBeGreaterThan(1)
    const names = new Set(club().events.map((event) => event.name))
    for (const row of rows) expect(names.has(row.label) || row.label === 'No event', row.label).toBe(true)
    // Largest first.
    expect(rows.map((row) => row.revenue)).toEqual([...rows.map((row) => row.revenue)].sort((a, b) => b - a))
    const total = rows.reduce((sum, row) => sum + row.revenue, 0)
    const byCategory = (await getSalesBreakdown(CLUB, 28, { kind: 'category' })).reduce((sum, row) => sum + row.revenue, 0)
    expect(total).toBeCloseTo(byCategory, 0)
  })
})

describe('the door (spec 8.7)', () => {
  it('a name taken off the list, a night that is over and an unknown entry are refused; nothing changes', async () => {
    const { event } = await tonightsEvent()
    const waiting = (await findGuestListEntries(event.id, '', 1000)).filter((entry) => entry.status === 'registered')
    const taken = club().entries.find((entry) => entry.id === waiting[0].id)
    if (!taken) throw new Error('No name waiting tonight')
    taken.status = 'cancelled'
    await expect(checkInGuestListEntry(taken.id, { by: DOOR })).rejects.toThrow(/taken off the list/)

    const past = club().events.find((entry) => entry.endsAt <= NOW)
    const missed = club().entries.find((entry) => entry.eventId === past?.id && entry.status === 'no-show')
    if (!missed) throw new Error('No no-show on a past night')
    await expect(checkInGuestListEntry(missed.id, { by: DOOR })).rejects.toThrow(/has ended/)
    expect(club().entries.find((entry) => entry.id === missed.id)?.status).toBe('no-show')

    await expect(checkInGuestListEntry('gle-none', { by: DOOR })).rejects.toBeInstanceOf(NotFoundError)
  })

  it('a name goes on an open list once; a past night or a full list refuses it', async () => {
    const open = club().guestLists.find((list) => {
      const event = club().events.find((entry) => entry.id === list.eventId)
      const names = club().entries.filter((entry) => entry.listId === list.id && entry.status !== 'cancelled').length
      return event && list.closesAt > NOW && event.endsAt > NOW && names < list.capacity
    })
    if (!open) throw new Error('No open list')
    const before = (await listGuestLists(CLUB, { eventId: open.eventId })).find((list) => list.id === open.id)

    const added = await addGuestListEntry({ listId: open.id, name: '  Iva   Novak ', plusOnes: 2, by: MANAGER })
    expect(added).toMatchObject({ name: 'Iva Novak', plusOnes: 2, status: 'registered', listId: open.id, addedAt: NOW })
    expect((await listGuestLists(CLUB, { eventId: open.eventId })).find((list) => list.id === open.id)?.registered).toBe((before?.registered ?? 0) + 1)

    await expect(addGuestListEntry({ listId: open.id, name: 'iva novak', plusOnes: 0, by: MANAGER })).rejects.toThrow(/already on/)
    await expect(addGuestListEntry({ listId: open.id, name: 'I', plusOnes: 0, by: MANAGER })).rejects.toBeInstanceOf(ActionError)
    await expect(addGuestListEntry({ listId: open.id, name: 'Ana Kos', plusOnes: 6, by: MANAGER })).rejects.toThrow(/up to five/)

    const pastList = club().guestLists.find((list) => (club().events.find((event) => event.id === list.eventId)?.endsAt ?? NOW) < NOW)
    if (!pastList) throw new Error('No list of a past night')
    await expect(addGuestListEntry({ listId: pastList.id, name: 'Ana Kos', plusOnes: 0, by: MANAGER })).rejects.toThrow(/is over/)

    // Fill the list to its capacity: the next name is refused.
    let free = open.capacity - club().entries.filter((entry) => entry.listId === open.id && entry.status !== 'cancelled').length
    for (let index = 0; free > 0; index++, free--) await addGuestListEntry({ listId: open.id, name: `Guest Number ${index}`, plusOnes: 0, by: MANAGER })
    await expect(addGuestListEntry({ listId: open.id, name: 'One Too Many', plusOnes: 0, by: MANAGER })).rejects.toThrow(/is full/)
  })
})

describe('promoters (spec 8.7, Nightclub PRD 8)', () => {
  it('the promoter persona sees only assigned events and their own lists', async () => {
    const own = club().promoters.find((promoter) => promoter.userId === 'promoter')
    if (!own) throw new Error('The demo promoter is missing')
    const portal = await getPromoterPortal(CLUB, 'promoter')
    expect(portal.promoter).toMatchObject({ id: own.id, name: 'Ante Matić' })
    expect(portal.events.length).toBeGreaterThan(0)
    for (const { event } of portal.events) expect(club().events.find((entry) => entry.id === event.id)?.promoterIds, event.name).toContain(own.id)
    expect(portal.lists.length).toBeGreaterThan(0)
    for (const list of portal.lists) expect(list.promoterId).toBe(own.id)

    const mine = await getPromoterList(portal.lists[0].id, { userId: 'promoter' })
    expect(mine.list.id).toBe(portal.lists[0].id)
    for (const entry of mine.entries) expect(entry.listId).toBe(portal.lists[0].id)
  })

  it("another promoter's list, a venue list and an unknown list are all simply not found", async () => {
    const own = club().promoters.find((promoter) => promoter.userId === 'promoter')
    const others = club().guestLists.filter((list) => list.promoterId && list.promoterId !== own?.id)
    expect(others.length).toBeGreaterThan(10)
    for (const list of others) await expect(getPromoterList(list.id, { userId: 'promoter' }), list.id).rejects.toBeInstanceOf(NotFoundError)
    const venue = club().guestLists.find((list) => !list.promoterId)
    await expect(getPromoterList(venue?.id ?? '', { userId: 'promoter' })).rejects.toBeInstanceOf(NotFoundError)
    await expect(getPromoterList('gl-none', { userId: 'promoter' })).rejects.toBeInstanceOf(NotFoundError)

    // Registering a guest on someone else's list is refused the same way, and nothing is added.
    const before = club().entries.length
    await expect(addGuestListEntry({ listId: others[0].id, name: 'Test Guest', plusOnes: 0, by: 'Ante Matić', promoterUserId: 'promoter' })).rejects.toBeInstanceOf(NotFoundError)
    expect(club().entries).toHaveLength(before)
    // Someone who is not a promoter has no portal.
    await expect(getPromoterPortal(CLUB, 'host')).rejects.toBeInstanceOf(NotFoundError)
  })

  it('the promoter registers a guest on their own open list', async () => {
    const portal = await getPromoterPortal(CLUB, 'promoter')
    const open = portal.lists.find((list) => list.open && list.registered < list.capacity)
    if (!open) throw new Error('The demo promoter has no open list')
    const added = await addGuestListEntry({ listId: open.id, name: 'Marta Babić', plusOnes: 1, by: 'Ante Matić', promoterUserId: 'promoter' })
    expect(added).toMatchObject({ listId: open.id, promoterName: 'Ante Matić', status: 'registered' })
    expect((await getPromoterList(open.id, { userId: 'promoter' })).entries.map((entry) => entry.id)).toContain(added.id)
  })

  it('one promoter is flagged for no-shows: Bruno Jelić at 41%, and commission is an estimate from guests in', async () => {
    const promoters = await listPromoters(CLUB)
    const flagged = promoters.filter((promoter) => promoter.flagged)
    expect(flagged.map((promoter) => promoter.name)).toEqual(['Bruno Jelić'])
    expect(Math.round((flagged[0].noShowRate ?? 0) * 100)).toBe(41)
    for (const promoter of promoters) {
      expect(promoter.estimatedCommission, promoter.name).toBeCloseTo(promoter.commissionPerArrival * promoter.guests, 2)
      if (promoter.registrations > 0) expect(promoter.arrivals + promoter.noShows, promoter.name).toBe(promoter.registrations)
    }
  })
})

describe('VIP tables (Nightclub PRD 7)', () => {
  it('a reservation moves through its statuses; an arrival adds the party; nothing is charged', async () => {
    const { tonight, event } = await tonightsEvent()
    const floor = await getVipFloor(CLUB, event.id)
    const confirmed = floor.reservations.find((reservation) => reservation.status === 'confirmed')
    if (!confirmed) throw new Error('No confirmed table tonight')
    expect(floor.tables.find((table) => table.id === confirmed.tableId)?.status).toBe('confirmed')
    expect(confirmed.package.minimumSpend).toBeGreaterThan(0)

    await expect(setVipReservationStatus(confirmed.id, 'completed', { by: MANAGER })).rejects.toBeInstanceOf(ActionError)
    const arrived = await setVipReservationStatus(confirmed.id, 'arrived', { by: MANAGER })
    expect(arrived).toMatchObject({ status: 'arrived', arrivedAt: NOW })
    expect(arrived.history.at(-1)).toMatchObject({ status: 'arrived', at: NOW, by: MANAGER })
    const after = await getTonight(CLUB)
    expect(after.vip.arrived).toBe(tonight.vip.arrived + 1)
    expect(after.attendance).toBe(tonight.attendance + confirmed.partySize)
    expect((await getVipFloor(CLUB, event.id)).tables.find((table) => table.id === confirmed.tableId)?.status).toBe('arrived')

    expect((await setVipReservationStatus(confirmed.id, 'completed', { by: MANAGER })).status).toBe('completed')
    // The reservation records statuses only: no amount was charged or collected.
    expect(Object.keys(club().vipReservations.find((entry) => entry.id === confirmed.id) ?? {})).not.toContain('payment')
  })

  it('a party cannot arrive before the doors open', async () => {
    const next = club().events.find((event) => event.doorsAt > NOW)
    const waiting = club().vipReservations.find((entry) => entry.eventId === next?.id && entry.status === 'confirmed')
    if (!waiting) throw new Error('No confirmed table on the next night')
    await expect(setVipReservationStatus(waiting.id, 'arrived', { by: MANAGER })).rejects.toThrow(/doors open/)
    expect((await setVipReservationStatus(waiting.id, 'cancelled', { by: MANAGER })).status).toBe('cancelled')
    // A cancelled reservation frees its table.
    expect((await getVipFloor(CLUB, waiting.eventId)).tables.find((table) => table.id === waiting.tableId)?.status).toBe('free')
  })
})

describe('ticketing (Nightclub PRD 12)', () => {
  it('sales and scans come from the provider and stay separate, by tier and by hour', async () => {
    const ticketed = await listTicketedEvents(CLUB)
    expect(ticketed.length).toBeGreaterThan(5)
    const { event } = await tonightsEvent()
    const view = await getEventTicketing(event.id)
    expect(view.sold).toBe(view.tiers.reduce((sum, tier) => sum + tier.sold, 0))
    expect(view.scanned).toBe(view.tiers.reduce((sum, tier) => sum + tier.scanned, 0))
    expect(view.scanned).toBe(view.scansByHour.reduce((sum, row) => sum + row.scans, 0))
    expect(view.sold).toBe(view.channels.reduce((sum, channel) => sum + channel.sold, 0))
    expect(view.scanThrough).toBeCloseTo(view.scanned / view.sold, 5)
    // The no-show rate of tickets is known once the night is over.
    expect(view.noShowRate).toBeNull()
    const finished = ticketed.find((entry) => entry.event.endsAt <= NOW && entry.sold > 0)
    if (!finished) throw new Error('No finished ticketed night')
    const over = await getEventTicketing(finished.event.id)
    expect(over.noShowRate).toBeCloseTo((over.sold - over.scanned) / over.sold, 5)
  })
})

describe('shared modules in nightclub configuration', () => {
  it("last Saturday's stock allocation is not reconciled, and its alert opens the allocation", async () => {
    const allocations = await listEventAllocations(CLUB)
    const open = allocations.filter((allocation) => allocation.status === 'not reconciled')
    expect(open).toHaveLength(1)
    expect(open[0].date).toEqual(new Date(2026, 10, 28))
    expect(open[0].usedValue).toBeNull()
    expect(open[0].outlets.length).toBeGreaterThan(1)
    expect(open[0].lines.every((line) => line.returned === null)).toBe(true)
    const reconciled = allocations.find((allocation) => allocation.status === 'reconciled')
    expect(reconciled?.usedValue).toBeGreaterThan(0)

    const alerts = await listStockAlerts(CLUB, { varianceShare: 0.05 })
    expect(alerts.find((alert) => alert.kind === 'allocation')).toMatchObject({ record: { param: 'allocation', id: open[0].id }, sentence: `Event stock of ${open[0].eventName} on 28 Nov is not reconciled` })
    const forecast = alerts.find((alert) => alert.kind === 'forecast')
    expect(forecast?.sentence).toMatch(/^Vodka .* is predicted to run out (tonight|before Saturday)$/)
    expect(forecast?.record.param).toBe('record')
  })

  it('event profitability: the finished events, latest first, with the contribution and per-attendee figures', async () => {
    const results = await listEventResults(CLUB)
    expect(results.length).toBeGreaterThan(10)
    expect(results.map((result) => result.date.getTime())).toEqual([...results.map((result) => result.date.getTime())].sort((a, b) => b - a))
    for (const result of results.slice(0, 5)) {
      expect(result.revenue, result.name).toBeCloseTo(result.barRevenue + result.ticketRevenue, 1)
      expect(result.contribution, result.name).toBeCloseTo(result.revenue - result.eventCosts - result.beverageCost - result.commissions, 1)
      expect(result.revenuePerAttendee ?? 0, result.name).toBeCloseTo(result.revenue / result.attendance, 1)
    }
    // A unit that runs no events has none.
    expect(await listEventResults('sol')).toEqual([])
  })

  it("a guest's timeline shows the nights they came through the door", async () => {
    const entry = club().entries.find((candidate) => candidate.personId && candidate.status === 'checked-in')
    if (!entry?.personId) throw new Error('No known guest checked in')
    const person = await getPerson(entry.personId, { includeSensitive: true })
    expect(person.timeline.find((item) => item.id === `entry:${entry.id}`)).toMatchObject({ kind: 'attendance' })
    const missed = club().entries.find((candidate) => candidate.personId && candidate.status === 'no-show')
    if (!missed?.personId) throw new Error('No known guest missed a night')
    expect((await getPerson(missed.personId, { includeSensitive: true })).timeline.find((item) => item.id === `entry:${missed.id}`)).toMatchObject({ kind: 'reservation', meta: 'No-show' })
  })
})
