import { addDays, format } from 'date-fns'

import { EVENT_BUDGET, EVENT_SERIES, PERFORMERS, PROMOTER_NAMES, SPECIAL_EVENT, TICKET_TIERS, VIP_PACKAGES } from '../seed/reference'
import type {
  ClubEvent,
  ClubEventStatus,
  EventStock,
  EventTicketing,
  GuestList,
  GuestListEntry,
  NightclubData,
  Promoter,
  VipReservation,
  VipTable,
} from '../types/industry'
import type { SeedUnit } from '../types/organization'
import { atHour, businessToday, clamp, dayAt, emailOf, hoursBefore, minutesBefore, personName, phoneOf, round, type Gen } from './gen'
import { staffOf } from './people'
import { PLANTED } from './planted'
import type { Rng } from './rng'

/** Events are kept from eight weeks back to four weeks ahead (spec 7.3). */
export const EVENT_WINDOW = { from: -56, to: 28 }

const HOUR = 3_600_000

/**
 * Share of a night's guests who have arrived, by hours after doors. About a
 * tenth are in after the first hour; the floor is full around 01:00.
 */
const ARRIVALS: [hoursAfterDoors: number, share: number][] = [[0, 0], [1, 0.1], [2, 0.3], [3, 0.58], [4, 0.8], [5, 0.93], [6, 1]]

export function arrivedShare(hoursAfterDoors: number): number {
  if (hoursAfterDoors <= 0) return 0
  for (let index = 1; index < ARRIVALS.length; index++) {
    const [hour, share] = ARRIVALS[index]
    const [previousHour, previousShare] = ARRIVALS[index - 1]
    if (hoursAfterDoors <= hour) return previousShare + ((hoursAfterDoors - previousHour) / (hour - previousHour)) * (share - previousShare)
  }
  return 1
}

/** A random arrival time, in hours after doors, following the curve above. */
function arrivalOffset(rng: Rng): number {
  const roll = rng.next()
  for (let index = 1; index < ARRIVALS.length; index++) {
    const [hour, share] = ARRIVALS[index]
    const [previousHour, previousShare] = ARRIVALS[index - 1]
    if (roll <= share) return previousHour + ((roll - previousShare) / (share - previousShare)) * (hour - previousHour)
  }
  return 6
}

/**
 * The event calendar. An event always exists on the business date of the demo
 * clock: when that is not a regular night, a special event is put on (spec 7.3).
 * Runs first, because sales and shifts follow the calendar.
 */
export function planEvents(gen: Gen): void {
  for (const unit of gen.world.units) {
    const facts = unit.nightclub
    if (!facts) continue
    const rng = gen.rng.fork(`events/${unit.id}`)
    const tonight = businessToday(unit, gen.anchor)
    const events: ClubEvent[] = []
    for (let offset = EVENT_WINDOW.from; offset <= EVENT_WINDOW.to; offset++) {
      const date = addDays(tonight, offset)
      const series = facts.eventWeekdays.includes(date.getDay()) ? EVENT_SERIES[date.getDay()] : offset === 0 ? SPECIAL_EVENT : undefined
      if (!series) continue
      const doorsAt = atHour(date, facts.doors)
      const endsAt = atHour(date, facts.close)
      const fill = round(rng.float(series.fill[0], series.fill[1]), 3)
      const status: ClubEventStatus =
        endsAt <= gen.anchor ? (offset < -14 ? 'reviewed' : 'closed') : doorsAt <= gen.anchor ? 'live' : offset <= 14 ? 'on sale' : offset <= 21 ? 'announced' : 'planned'
      events.push({
        id: `evt-${unit.code}-${format(date, 'yyyyMMdd')}`,
        unitId: unit.id,
        name: series.name,
        type: series.type,
        businessDate: date,
        doorsAt,
        endsAt,
        status,
        performers: rng.sample(PERFORMERS, date.getDay() === 6 ? 3 : 2),
        capacity: facts.capacity,
        expectedAttendance: Math.round((facts.capacity * (series.fill[0] + series.fill[1])) / 2 / 10) * 10,
        fill,
        promoterIds: [],
        special: series === SPECIAL_EVENT,
      })
    }
    gen.world.nightclubs[unit.id] = {
      unitId: unit.id,
      capacity: facts.capacity,
      zones: facts.zones.map((zone) => ({ ...zone })),
      bars: facts.bars.map((bar) => ({ ...bar, locationId: `loc-${unit.code}-${bar.id}` })),
      vipAreas: facts.vipAreas.map((area) => ({ id: area.id, name: area.name })),
      vipTables: [],
      vipPackages: VIP_PACKAGES.map((entry) => ({ ...entry })),
      events,
      guestLists: [],
      entries: [],
      vipReservations: [],
      promoters: [],
      ticketing: [],
      budgets: [],
      eventStock: [],
    }
  }
}

/** The latest Saturday event that has finished: the one whose stock is still not reconciled (spec 7.4). */
export function lastSaturdayEvent(events: ClubEvent[], now: Date): ClubEvent | undefined {
  return events.filter((event) => event.businessDate.getDay() === 6 && event.endsAt <= now).sort((a, b) => b.endsAt.getTime() - a.endsAt.getTime())[0]
}

function layVipTables(unit: SeedUnit): VipTable[] {
  const tables: VipTable[] = []
  let label = 1
  for (const area of unit.nightclub?.vipAreas ?? []) {
    const columns = Math.ceil(area.tables / 2)
    for (let index = 0; index < area.tables; index++) {
      const seats = index % 5 === 0 ? 10 : index % 2 === 0 ? 8 : 6
      tables.push({
        id: `vip-${unit.code}-${label}`,
        areaId: area.id,
        label: `V${label++}`,
        seats,
        shape: seats === 10 ? 'rect' : seats === 8 ? 'square' : 'round',
        x: Math.round(8 + (((index % columns) + 0.5) / columns) * 84),
        y: index < columns ? 30 : 70,
      })
    }
  }
  return tables
}

function fillClub(gen: Gen, unit: SeedUnit, club: NightclubData): void {
  const rng = gen.rng.fork(`club/${unit.id}`)
  const { anchor } = gen
  const story = PLANTED.club
  const people = gen.world.people.filter((person) => person.unitId === unit.id)
  const door = staffOf(gen, unit.id, 'Door')
  const doorName = () => (door.length > 0 ? rng.pick(door).name : 'Door')
  const hosts = staffOf(gen, unit.id, 'Bar').filter((employee) => employee.jobTitle === 'VIP host')
  club.vipTables = layVipTables(unit)

  /* ----- Promoters ----- */
  const persona = gen.world.users.find((user) => user.promoterAt === unit.id)
  const names = [...PROMOTER_NAMES, ...(persona ? [persona.name] : [])]
  const promoters: Promoter[] = names.map((name, index) => ({
    id: `pro-${unit.code}-${index + 1}`,
    unitId: unit.id,
    name,
    email: emailOf(name, 'promo.example'),
    phone: phoneOf(rng),
    since: dayAt(gen.today, -rng.int(90, 1100)),
    commissionPerArrival: rng.pick([2, 2.5, 3, 3.5]),
    userId: persona && name === persona.name ? persona.id : undefined,
  }))
  club.promoters = promoters
  const planted = promoters.find((promoter) => promoter.name === story.promoter)
  const own = promoters.find((promoter) => promoter.userId)
  const others = promoters.filter((promoter) => promoter !== planted && promoter !== own)

  /* ----- Guest lists and entries ----- */
  const entriesOf = new Map<string, GuestListEntry[]>()
  for (const event of club.events) {
    const finished = event.endsAt <= anchor
    const started = event.doorsAt <= anchor
    const weekend = event.businessDate.getDay() === 5 || event.businessDate.getDay() === 6
    const daysAhead = Math.max(0, (event.doorsAt.getTime() - anchor.getTime()) / 86_400_000)
    // Registrations build up over the two weeks before a night.
    const pace = started ? 1 : clamp(1 - daysAhead / 16, 0, 1) ** 1.4

    // Who promotes the night. The planted promoter works every weekend night; the demo promoter is always on tonight and on what comes next.
    const assigned = new Set<Promoter>(rng.sample(others, weekend ? 3 : 2))
    if (planted && weekend) assigned.add(planted)
    if (own && (!finished || rng.chance(0.55))) assigned.add(own)
    event.promoterIds = [...assigned].map((promoter) => promoter.id)

    const lists: GuestList[] = [
      { id: `gl-${event.id}-general`, eventId: event.id, name: 'General list', type: 'general', capacity: 150, closesAt: new Date(event.doorsAt.getTime() + 2 * HOUR) },
      ...[...assigned].map((promoter): GuestList => ({ id: `gl-${event.id}-${promoter.id}`, eventId: event.id, name: `${promoter.name}'s list`, type: 'promoter', promoterId: promoter.id, capacity: 50, closesAt: new Date(event.doorsAt.getTime() + 2 * HOUR) })),
      { id: `gl-${event.id}-staff`, eventId: event.id, name: 'Staff and friends', type: 'staff', capacity: 25, closesAt: event.doorsAt },
    ]
    if (weekend && rng.chance(0.6)) lists.push({ id: `gl-${event.id}-birthday`, eventId: event.id, name: 'Birthday list', type: 'birthday', capacity: 30, closesAt: event.doorsAt })
    club.guestLists.push(...lists)

    for (const list of lists) {
      const base = list.type === 'general' ? 110 : list.type === 'promoter' ? (list.promoterId === planted?.id ? 13 : 22) : list.type === 'staff' ? 12 : 18
      const count = Math.max(list.promoterId === planted?.id ? 12 : 0, Math.round(base * (0.45 + event.fill * 0.75) * pace * rng.float(0.85, 1.15)))
      const seen = new Set<string>()
      for (let index = 0; index < Math.min(count, list.capacity); index++) {
        const person = rng.chance(0.4) && people.length > 0 ? rng.pick(people) : undefined
        let name = person?.name ?? personName(rng)
        while (seen.has(name)) name = personName(rng)
        seen.add(name)
        const entry: GuestListEntry = {
          id: gen.id('gle', unit.code),
          eventId: event.id,
          listId: list.id,
          personId: person && person.name === name ? person.id : undefined,
          name,
          plusOnes: rng.weighted([[0, 50], [1, 30], [2, 12], [3, 8]]),
          promoterId: list.promoterId,
          status: 'registered',
          addedAt: new Date(Math.min(anchor.getTime() - 20 * 60_000, event.doorsAt.getTime() - rng.float(3, 14 * 24) * HOUR)),
        }
        if (rng.chance(0.03)) entry.status = 'cancelled'
        else if (started) {
          // Tonight: who has come through the door so far. A finished night is settled below.
          const arrival = new Date(event.doorsAt.getTime() + arrivalOffset(rng) * HOUR)
          const comes = rng.chance(0.8)
          if (finished) {
            entry.checkedInAt = arrival
          } else if (comes && arrival <= anchor) {
            entry.status = 'checked-in'
            entry.checkedInAt = arrival
            entry.checkedInBy = doorName()
          }
        }
        club.entries.push(entry)
        entriesOf.set(list.id, [...(entriesOf.get(list.id) ?? []), entry])
      }
    }
  }

  // Finished nights: who came. Each promoter's lists lose a fixed share to no-shows, so the rates hold on every run.
  // One promoter's lists lose 41% (spec 7.4).
  const finishedLists = club.guestLists.filter((list) => (club.events.find((event) => event.id === list.eventId)?.endsAt ?? anchor) <= anchor)
  const settle = (entries: GuestListEntry[], noShowPct: number) => {
    const open = rng.shuffle(entries.filter((entry) => entry.status !== 'cancelled'))
    const noShows = Math.round((open.length * noShowPct) / 100)
    open.forEach((entry, index) => {
      if (index < noShows) {
        entry.status = 'no-show'
        entry.checkedInAt = undefined
      } else {
        entry.status = 'checked-in'
        entry.checkedInBy = doorName()
      }
    })
  }
  for (const promoter of promoters) {
    const entries = finishedLists.filter((list) => list.promoterId === promoter.id).flatMap((list) => entriesOf.get(list.id) ?? [])
    settle(entries, promoter === planted ? story.promoterNoShowPct : rng.int(13, 26))
  }
  settle(finishedLists.filter((list) => !list.promoterId).flatMap((list) => entriesOf.get(list.id) ?? []), 19)

  /* ----- VIP reservations ----- */
  let vipCode = 700
  for (const event of club.events) {
    const finished = event.endsAt <= anchor
    const started = event.doorsAt <= anchor
    const daysAhead = Math.max(0, (event.doorsAt.getTime() - anchor.getTime()) / 86_400_000)
    if (daysAhead > 21) continue
    const share = clamp(event.fill * 0.95 - daysAhead * 0.03, 0.08, 0.96)
    const tables = rng.sample(club.vipTables, Math.round(club.vipTables.length * share))
    for (const table of tables) {
      const person = rng.chance(0.55) && people.length > 0 ? rng.pick(people) : undefined
      const createdAt = new Date(Math.min(anchor.getTime() - HOUR, event.doorsAt.getTime() - rng.float(6, 20 * 24) * HOUR))
      const arrival = new Date(event.doorsAt.getTime() + (1.5 + arrivalOffset(rng) * 0.6) * HOUR)
      const hostName = person?.name ?? personName(rng)
      const pack = rng.weighted([[VIP_PACKAGES[0], 5], [VIP_PACKAGES[1], 4], [VIP_PACKAGES[2], table.seats === 10 ? 3 : 0.5]])
      const promoter = rng.chance(0.25) && event.promoterIds.length > 0 ? rng.pick(event.promoterIds) : undefined
      const reservation: VipReservation = {
        id: gen.id('vipres', unit.code),
        code: `${unit.code}-V${++vipCode}`,
        eventId: event.id,
        tableId: table.id,
        personId: person?.id,
        hostName,
        phone: person?.phone ?? phoneOf(rng),
        partySize: rng.int(Math.max(2, table.seats - 4), table.seats),
        packageId: pack.id,
        status: 'confirmed',
        promoterId: promoter,
        notes: rng.chance(0.2) ? rng.pick(['Birthday: sparklers with the first bottle', 'Company night out', 'Prefers a table near the stage', 'Arriving after midnight']) : undefined,
        createdAt,
        history: [
          { status: 'requested', at: createdAt, by: promoter ? (promoters.find((entry) => entry.id === promoter)?.name ?? 'Promoter') : 'Web form' },
        ],
      }
      const confirmedAt = new Date(Math.min(anchor.getTime() - 30 * 60_000, createdAt.getTime() + rng.float(1, 30) * HOUR))
      if (rng.chance(0.05)) {
        reservation.status = 'cancelled'
        reservation.history.push({ status: 'cancelled', at: confirmedAt, by: 'Guest' })
      } else if (!started && daysAhead > 2 && rng.chance(0.3)) {
        reservation.status = 'requested'
      } else {
        reservation.history.push({ status: 'confirmed', at: confirmedAt, by: hosts.length > 0 ? rng.pick(hosts).name : 'VIP host' })
        const comes = rng.chance(0.94)
        if (finished) {
          reservation.status = comes ? 'completed' : 'no-show'
          if (comes) {
            reservation.arrivedAt = arrival
            reservation.history.push({ status: 'arrived', at: arrival, by: doorName() }, { status: 'completed', at: event.endsAt, by: 'System' })
          } else reservation.history.push({ status: 'no-show', at: new Date(event.doorsAt.getTime() + 5 * HOUR), by: doorName() })
        } else if (started && comes && arrival <= anchor) {
          reservation.status = 'arrived'
          reservation.arrivedAt = arrival
          reservation.history.push({ status: 'arrived', at: arrival, by: doorName() })
        }
      }
      club.vipReservations.push(reservation)
    }
  }

  /* ----- Ticketing: sales and scans stay separate figures ----- */
  for (const event of club.events) {
    const finished = event.endsAt <= anchor
    const started = event.doorsAt <= anchor
    const daysAhead = Math.max(0, Math.ceil((event.doorsAt.getTime() - anchor.getTime()) / 86_400_000))
    if (daysAhead > 28) continue
    const tiers = TICKET_TIERS.map((tier) => ({ id: tier.id, name: tier.name, price: tier.price, allocation: Math.round((event.capacity * 0.8 * tier.share) / 10) * 10 }))
    // About two thirds of a night's guests hold a ticket; the rest come on lists and to VIP tables.
    const target = event.capacity * event.fill * 0.68
    const ticketing: EventTicketing = { eventId: event.id, tiers, sales: [], scanned: {}, scansByHour: new Array<number>(9).fill(0), importedAt: minutesBefore(anchor, rng.int(3, 9)) }
    const hoursIn = (anchor.getTime() - event.doorsAt.getTime()) / HOUR
    for (const [index, tier] of tiers.entries()) {
      const share = TICKET_TIERS[index].share
      const planned = Math.min(tier.allocation, Math.round(target * share * rng.float(0.92, 1.08)))
      let sold = 0
      if (tier.id === 'door') {
        // Sold at the door, on the night.
        sold = started ? Math.round(planned * (finished ? 1 : arrivedShare(hoursIn))) : 0
        if (sold > 0) ticketing.sales.push({ tierId: tier.id, channel: 'Door', day: event.businessDate, qty: sold })
      } else {
        // Early birds sell first; the rest pick up towards the night.
        const first = tier.id === 'early-bird' ? 24 : 16
        const last = tier.id === 'early-bird' ? 9 : 0
        const weightOf = (before: number) => (tier.id === 'early-bird' ? 1 : 1 / (before + 1.5))
        let total = 0
        for (let before = first; before >= last; before--) total += weightOf(before)
        for (let before = first; before >= Math.max(last, daysAhead); before--) {
          const qty = Math.round(((planned * weightOf(before)) / total) * rng.float(0.8, 1.2))
          if (qty <= 0) continue
          const day = addDays(event.businessDate, -before)
          const partner = Math.round(qty * 0.18)
          ticketing.sales.push({ tierId: tier.id, channel: 'Online', day, qty: qty - partner })
          if (partner > 0) ticketing.sales.push({ tierId: tier.id, channel: 'Partner outlets', day, qty: partner })
          sold += qty
        }
      }
      const turnout = tier.id === 'door' ? 1 : rng.float(0.88, 0.95)
      ticketing.scanned[tier.id] = started ? Math.round(sold * turnout * (finished || tier.id === 'door' ? 1 : arrivedShare(hoursIn))) : 0
    }
    const scans = Object.values(ticketing.scanned).reduce((total, value) => total + value, 0)
    if (started && scans > 0) {
      const reached = finished ? 1 : arrivedShare(hoursIn)
      for (let hour = 0; hour < 9; hour++) {
        const share = arrivedShare(Math.min(hour + 1, finished ? 9 : hoursIn)) - arrivedShare(Math.min(hour, finished ? 9 : hoursIn))
        ticketing.scansByHour[hour] = Math.round((scans * share) / Math.max(reached, 0.0001))
      }
    }
    club.ticketing.push(ticketing)

    /* ----- Budget ----- */
    const takings = event.capacity * event.fill * 38
    for (const [category, share] of EVENT_BUDGET) {
      const budget = Math.round((takings * 0.3 * share) / 10) * 10
      club.budgets.push({ eventId: event.id, category, budget, actual: finished ? Math.round(budget * rng.float(0.9, 1.16)) : started ? Math.round(budget * rng.float(0.5, 0.8)) : 0 })
    }
  }

  /* ----- Event stock: what each bar was given, and what came back ----- */
  const unreconciled = lastSaturdayEvent(club.events, anchor)
  const allocated = gen.world.stockItems.filter((item) => item.unitId === unit.id && ['Spirits', 'Sparkling and wine', 'Beer', 'Mixers and soft drinks'].includes(item.category))
  for (const event of club.events) {
    const finished = event.endsAt <= anchor
    const daysAhead = (event.doorsAt.getTime() - anchor.getTime()) / 86_400_000
    if (daysAhead > 7 || event.endsAt < hoursBefore(anchor, 30 * 24)) continue
    const stock: EventStock = { eventId: event.id, status: !finished ? 'allocated' : event === unreconciled ? 'not reconciled' : 'reconciled', lines: [] }
    if (stock.status === 'reconciled') stock.reconciledAt = new Date(event.endsAt.getTime() + rng.float(9, 14) * HOUR)
    for (const item of rng.sample(allocated, 18)) {
      for (const bar of club.bars) {
        const share = bar.id === 'main-bar' ? 0.5 : bar.id === 'terrace-bar' ? 0.28 : 0.22
        const given = Math.max(2, Math.round((item.unit === 'pcs' ? 30 : 12) * event.fill * share * rng.float(0.7, 1.5)))
        stock.lines.push({ itemId: item.id, barId: bar.id, allocated: given, returned: stock.status === 'reconciled' ? Math.round(given * rng.float(0.05, 0.4)) : undefined })
      }
    }
    club.eventStock.push(stock)
  }
}

export function generateNightclubs(gen: Gen): void {
  for (const unit of gen.world.units) {
    const club = gen.world.nightclubs[unit.id]
    if (unit.nightclub && club) fillClub(gen, unit, club)
  }
}

