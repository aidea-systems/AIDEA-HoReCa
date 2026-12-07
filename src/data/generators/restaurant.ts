import { CLEANING_SCHEDULE, KITCHEN_STATIONS, PREP_ITEMS, RESERVATION_NOTES } from '../seed/reference'
import type { DiningTable, RestaurantData, RestaurantReservation, Seating } from '../types/industry'
import type { SeedUnit } from '../types/organization'
import { atHour, clamp, dayAt, hoursBefore, hoursBetween, minutesBefore, personName, phoneOf, type Gen } from './gen'
import { seatsOf, signerOf, staffOf } from './people'
import { PLANTED } from './planted'
import type { Rng } from './rng'
import { tradeFactor } from './sales'

/** Reservations are kept for this window around today (spec 7.3). */
export const RESTAURANT_WINDOW = { from: -30, to: 14 }

/** Seat turns per service on an average day, and the share of covers that book ahead. */
const SERVICE_PLAN: Record<string, { turns: number; reserved: number; minutes: number }> = {
  breakfast: { turns: 0.9, reserved: 0.08, minutes: 45 },
  lunch: { turns: 0.75, reserved: 0.45, minutes: 80 },
  dinner: { turns: 1.25, reserved: 0.68, minutes: 105 },
}

const MINUTE = 60_000

/**
 * How many of `total` to mark so the share rounds to `pct` percent. With a
 * hundred or more records an exact match always exists.
 */
export function quotaFor(total: number, pct: number): number {
  const low = Math.floor((total * pct) / 100)
  for (const count of [low, low + 1]) {
    if (total > 0 && Math.round((count / total) * 100) === pct) return count
  }
  return Math.round((total * pct) / 100)
}

function layTables(unit: SeedUnit): DiningTable[] {
  const tables: DiningTable[] = []
  let label = 1
  for (const area of unit.restaurant?.areas ?? []) {
    // A long table is drawn twice as wide as the others, so it takes two places of its row.
    const spanOf = (seats: number) => (seats >= 6 ? 2 : 1)
    const places = area.tables.reduce((total, seats) => total + spanOf(seats), 0)
    const columns = places <= 4 ? places : Math.ceil(Math.sqrt(places * 1.8))
    let row = 0
    let column = 0
    const placed = area.tables.map((seats) => {
      const span = spanOf(seats)
      if (column + span > columns) {
        row += 1
        column = 0
      }
      const place = { seats, row, centre: column + span / 2 }
      column += span
      return place
    })
    const rows = row + 1
    for (const place of placed) {
      tables.push({
        id: `tbl-${unit.code}-${label}`,
        unitId: unit.id,
        areaId: area.id,
        label: `T${label++}`,
        seats: place.seats,
        shape: place.seats >= 6 ? 'rect' : place.seats === 2 && area.id !== 'dining-room' ? 'round' : 'square',
        x: Math.round(8 + (place.centre / columns) * 84),
        y: Math.round(12 + ((place.row + 0.5) / rows) * 76),
        needsReset: false,
      })
    }
  }
  return tables
}

function buildRestaurant(gen: Gen, unit: SeedUnit): RestaurantData {
  const rng = gen.rng.fork(`restaurant/${unit.id}`)
  const facts = unit.restaurant
  if (!facts) throw new Error(`${unit.name} has no restaurant facts`)
  const { anchor, today } = gen
  const tables = layTables(unit)
  const seats = seatsOf(unit)
  const largest = Math.max(...tables.map((table) => table.seats))
  const people = gen.world.people.filter((person) => person.unitId === unit.id)
  const service = staffOf(gen, unit.id, 'Service')
  const host = (pick: Rng) => (service.length > 0 ? pick.pick(service).name : 'Host')

  /* ----- Reservations ----- */
  const reservations: RestaurantReservation[] = []
  let sequence = 0
  // Table bookings by day, to keep two parties off one table.
  const booked = new Map<string, { from: number; to: number }[]>()
  const isFree = (tableId: string, from: number, to: number) => (booked.get(tableId) ?? []).every((slot) => to <= slot.from || from >= slot.to)
  const hold = (tableId: string, from: number, to: number) => booked.set(tableId, [...(booked.get(tableId) ?? []), { from, to }])
  const fit = (party: number, from: number, to: number) =>
    tables.filter((table) => table.seats >= party && table.seats <= party + 2 && isFree(table.id, from, to)).sort((a, b) => a.seats - b.seats)[0]

  for (let offset = RESTAURANT_WINDOW.from; offset <= RESTAURANT_WINDOW.to; offset++) {
    const date = dayAt(today, offset)
    const factor = tradeFactor(gen.world, unit, date)
    booked.clear()
    for (const period of facts.services) {
      const plan = SERVICE_PLAN[period.id] ?? SERVICE_PLAN.dinner
      // Bookings for the days ahead are still coming in.
      const pace = offset <= 1 ? 1 : clamp(1 - (offset - 1) * 0.055, 0.25, 1)
      const count = Math.round(((seats * plan.turns * factor * plan.reserved) / 2.7) * pace * rng.float(0.9, 1.1))
      for (let index = 0; index < count; index++) {
        const party = Math.min(largest + 2, rng.weighted([[1, 5], [2, 45], [3, 14], [4, 24], [5, 5], [6, 5], [8, 2]]))
        const span = period.to - period.from
        const hour = clamp(Math.round(rng.normal(period.from + span * 0.45, span / 4.5) * 4) / 4, period.from, period.to - Math.min(1.25, span / 2))
        const at = atHour(date, hour)
        const durationMin = plan.minutes + (party > 4 ? 30 : party > 2 ? 15 : 0)
        const start = at.getTime()
        const end = start + durationMin * MINUTE
        const table = fit(party, start, end)
        if (table) hold(table.id, start, end)
        const person = rng.chance(0.6) && people.length > 0 ? rng.pick(people) : undefined

        let createdAt = hoursBefore(at, rng.weighted([[3, 2], [24, 4], [72, 4], [168, 3], [336, 1]]) * rng.float(0.6, 1.4))
        if (createdAt > hoursBefore(anchor, 1)) createdAt = minutesBefore(anchor, rng.int(70, 9 * 1440))
        if (createdAt > at) createdAt = hoursBefore(at, 2)

        const reservation: RestaurantReservation = {
          id: gen.id('rres', unit.code),
          code: `${unit.code}-R${5000 + ++sequence}`,
          unitId: unit.id,
          personId: person?.id,
          guestName: person?.name ?? personName(rng),
          phone: person?.phone ?? phoneOf(rng),
          partySize: party,
          at,
          durationMin,
          serviceId: period.id,
          tableId: table?.id,
          status: rng.chance(0.07) ? 'cancelled' : offset > 0 && rng.chance(0.2) ? 'booked' : 'confirmed',
          source: unit.parentUnitId ? rng.weighted([['hotel', 5], ['phone', 2], ['web', 3]]) : rng.weighted([['phone', 38], ['web', 44], ['partner', 12], ['hotel', 6]]),
          notes: rng.chance(0.15) ? rng.pick(RESERVATION_NOTES) : undefined,
          createdAt,
          history: [{ status: 'booked', at: createdAt, by: 'Reservations' }],
        }
        if (reservation.status === 'cancelled') {
          reservation.tableId = undefined
          reservation.history.push({ status: 'cancelled', at: new Date(Math.min(anchor.getTime() - 30 * MINUTE, createdAt.getTime() + (start - createdAt.getTime()) * rng.float(0.2, 0.9))), by: 'Guest' })
        } else if (reservation.status === 'confirmed') {
          reservation.history.push({ status: 'confirmed', at: new Date(createdAt.getTime() + rng.int(2, 240) * MINUTE), by: 'Reservations' })
        }
        reservations.push(reservation)
      }
    }
  }
  reservations.sort((a, b) => a.at.getTime() - b.at.getTime())

  // Past days: who came and who did not. Sol's Fridays lose 14% to no-shows (spec 7.4).
  const dayStart = today.getTime()
  for (let weekday = 0; weekday < 7; weekday++) {
    const past = reservations.filter((entry) => entry.at.getTime() < dayStart && entry.at.getDay() === weekday && entry.status !== 'cancelled')
    const story = unit.id === PLANTED.noShow.unitId && weekday === PLANTED.noShow.weekday
    const noShows = story ? quotaFor(past.length, PLANTED.noShow.ratePct) : Math.round(past.length * rng.float(0.045, 0.07))
    rng.shuffle(past).forEach((reservation, index) => {
      const end = new Date(reservation.at.getTime() + reservation.durationMin * MINUTE)
      if (index < noShows) {
        reservation.status = 'no-show'
        reservation.history.push({ status: 'no-show', at: new Date(reservation.at.getTime() + 30 * MINUTE), by: host(rng) })
      } else {
        reservation.status = 'completed'
        reservation.history.push({ status: 'seated', at: reservation.at, by: host(rng) }, { status: 'completed', at: end, by: host(rng) })
      }
    })
  }

  /* ----- Today on the floor ----- */
  const seatings: Seating[] = []
  const seat = (tableId: string, guestName: string, partySize: number, seatedAt: Date, releasedAt?: Date, reservationId?: string) =>
    seatings.push({ id: gen.id('seat', unit.code), unitId: unit.id, tableId, reservationId, guestName, partySize, seatedAt, releasedAt })

  const todays = reservations.filter((entry) => entry.at.getTime() >= dayStart && entry.at.getTime() < dayStart + 86_400_000 && entry.status !== 'cancelled')
  // Whatever the time, three parties are still expected, so there is someone to seat (spec 7.5).
  const expected = new Set(todays.filter((entry) => entry.tableId).slice(-3))
  for (const reservation of todays) {
    const end = new Date(reservation.at.getTime() + reservation.durationMin * MINUTE)
    if (!reservation.tableId && end <= anchor) {
      // No table could be held and the time has passed: the booking was given up, so a finished service expects nobody.
      reservation.status = 'cancelled'
      reservation.history.push({ status: 'cancelled', at: new Date(reservation.at.getTime() - 60 * MINUTE), by: 'Reservations', note: 'No table could be held' })
      continue
    }
    if (reservation.at > anchor || expected.has(reservation) || !reservation.tableId) {
      if (reservation.status === 'booked' && reservation.at <= anchor) reservation.status = 'confirmed'
      continue
    }
    if (end <= anchor) {
      if (rng.chance(0.05)) {
        reservation.status = 'no-show'
        reservation.history.push({ status: 'no-show', at: new Date(reservation.at.getTime() + 30 * MINUTE), by: host(rng) })
        continue
      }
      reservation.status = 'completed'
      reservation.history.push({ status: 'seated', at: reservation.at, by: host(rng) }, { status: 'completed', at: end, by: host(rng) })
      seat(reservation.tableId, reservation.guestName, reservation.partySize, reservation.at, end, reservation.id)
    } else {
      reservation.status = 'seated'
      reservation.history.push({ status: 'seated', at: reservation.at, by: host(rng) })
      seat(reservation.tableId, reservation.guestName, reservation.partySize, reservation.at, undefined, reservation.id)
    }
  }
  // Tables held for the parties still expected stay free of walk-ins.
  booked.clear()
  for (const reservation of todays) {
    if (reservation.tableId) hold(reservation.tableId, reservation.at.getTime() - 20 * MINUTE, Math.max(reservation.at.getTime(), expected.has(reservation) ? anchor.getTime() : 0) + reservation.durationMin * MINUTE)
  }

  // Walk-ins fill the tables nobody booked.
  const todayFactor = tradeFactor(gen.world, unit, today)
  for (const period of facts.services) {
    const plan = SERVICE_PLAN[period.id] ?? SERVICE_PLAN.dinner
    const opens = atHour(today, period.from)
    const closes = atHour(today, period.to)
    if (anchor <= opens) continue
    const elapsed = clamp(hoursBetween(opens, anchor) / (period.to - period.from), 0, 1)
    const count = Math.round(((seats * plan.turns * todayFactor * (1 - plan.reserved)) / 2.4) * elapsed)
    for (let index = 0; index < count; index++) {
      const party = rng.weighted([[1, 8], [2, 50], [3, 14], [4, 22], [6, 6]])
      const seatedAt = new Date(opens.getTime() + rng.next() * (Math.min(anchor.getTime(), closes.getTime() - 40 * MINUTE) - opens.getTime()))
      const end = seatedAt.getTime() + (plan.minutes - 10 + rng.int(-10, 20)) * MINUTE
      const table = fit(party, seatedAt.getTime(), end)
      if (!table) continue
      hold(table.id, seatedAt.getTime(), end)
      seat(table.id, 'Walk-in', party, seatedAt, end <= anchor.getTime() ? new Date(end) : undefined)
    }
  }
  seatings.sort((a, b) => a.seatedAt.getTime() - b.seatedAt.getTime())

  // A table that has just been left is waiting to be laid again.
  const openTables = new Set(seatings.filter((entry) => !entry.releasedAt).map((entry) => entry.tableId))
  const left = seatings.filter((entry) => entry.releasedAt && !openTables.has(entry.tableId)).sort((a, b) => (b.releasedAt?.getTime() ?? 0) - (a.releasedAt?.getTime() ?? 0))
  for (const seating of left.slice(0, 2)) {
    const table = tables.find((entry) => entry.id === seating.tableId)
    const mostRecent = left[0] === seating
    if (table && seating.releasedAt && (mostRecent || anchor.getTime() - seating.releasedAt.getTime() < 15 * MINUTE)) table.needsReset = true
  }

  /* ----- Waitlist ----- */
  const waitlist: RestaurantData['waitlist'] = []
  const running = facts.services.find((period) => anchor >= atHour(today, period.from + 0.75) && anchor < atHour(today, period.to - 0.5))
  if (running) {
    for (let index = 0; index < 6; index++) {
      const minutesAgo = index < 3 ? rng.int(3, 24) : rng.int(30, 80)
      waitlist.push({
        id: gen.id('wait', unit.code),
        unitId: unit.id,
        guestName: personName(rng),
        partySize: rng.weighted([[2, 5], [3, 2], [4, 3]]),
        addedAt: minutesBefore(anchor, minutesAgo),
        quotedMin: rng.pick([10, 15, 20, 25, 30]),
        status: index < 3 ? 'waiting' : index < 5 ? 'seated' : 'left',
      })
    }
  }

  /* ----- Kitchen ----- */
  const cooks = staffOf(gen, unit.id, 'Kitchen')
  const cook = () => (cooks.length > 0 ? rng.pick(cooks).name : 'Kitchen')
  const prepShare = clamp(hoursBetween(atHour(today, 9), anchor) / 8, 0, 1)
  const prepTasks: RestaurantData['prepTasks'] = []
  for (const station of KITCHEN_STATIONS) {
    const items = PREP_ITEMS.filter((item) => item[0] === station)
    items.forEach(([, name, unitOfMeasure, range, recipeKey], index) => {
      const done = index < Math.floor(items.length * prepShare + 0.001)
      prepTasks.push({
        id: gen.id('prep', unit.code),
        unitId: unit.id,
        station,
        date: today,
        name,
        qty: Math.round(rng.int(range[0], range[1]) * clamp(todayFactor, 0.5, 1.5)) || range[0],
        unit: unitOfMeasure,
        recipeId: recipeKey ? `rec-${unit.code}-sub-${recipeKey}` : undefined,
        done,
        doneBy: done ? cook() : undefined,
      })
    })
  }

  const production: RestaurantData['production'] = []
  const subRecipes = gen.world.recipes.filter((recipe) => recipe.unitId === unit.id && recipe.kind === 'sub-recipe')
  for (let offset = -7; offset <= 0; offset++) {
    for (const recipe of subRecipes) {
      if (!rng.chance(0.7)) continue
      const at = atHour(dayAt(today, offset), rng.float(9.5, 14))
      if (at > anchor) continue
      production.push({ id: gen.id('prod', unit.code), unitId: unit.id, at, recipeId: recipe.id, portions: recipe.yield * rng.int(1, 2), by: cook() })
    }
  }
  production.sort((a, b) => b.at.getTime() - a.at.getTime())

  /* ----- Food safety ----- */
  const temperatureLogs: RestaurantData['temperatureLogs'] = []
  const story = PLANTED.temperature
  for (const equipment of gen.world.equipment.filter((entry) => entry.unitId === unit.id && entry.monitored)) {
    const watch = equipment.monitored
    if (!watch) continue
    const every = watch.checkEveryHours * 60
    // Dim's walk-in fridge was last checked more than six hours ago, against a four-hour rule (spec 7.4).
    const overdue = unit.id === story.unitId && equipment.name === story.equipment
    let minutesAgo = overdue ? story.lastCheckMinutesAgo : Math.round(every * rng.float(0.12, 0.82))
    const mid = (watch.minC + watch.maxC) / 2
    const spread = (watch.maxC - watch.minC) / 2 - 0.3
    // One reading out of range two days ago at Sol, corrected at the next check.
    const excursionAt = unit.id === 'sol' && equipment.name === 'Line fridge 2' ? Math.round((2 * 1440) / every) : -1
    for (let index = 0; minutesAgo < 7 * 1440; index++) {
      temperatureLogs.push({
        id: gen.id('temp', unit.code),
        unitId: unit.id,
        equipmentId: equipment.id,
        at: minutesBefore(anchor, minutesAgo),
        valueC: index === excursionAt ? Math.round((watch.maxC + 1.4) * 10) / 10 : Math.round((mid + rng.float(-spread, spread)) * 10) / 10,
        by: signerOf(gen, rng, unit.id, equipment.location === 'Bar' || equipment.location === 'Cellar' ? 'Bar' : 'Kitchen'),
        action: index === excursionAt ? 'Door seal reseated and the contents probed: all at 4 °C or below. Back in range at the next check.' : undefined,
      })
      minutesAgo += every + rng.int(-Math.round(every * 0.08), Math.round(every * 0.08))
    }
  }
  temperatureLogs.sort((a, b) => b.at.getTime() - a.at.getTime())

  const cleaning: RestaurantData['cleaning'] = CLEANING_SCHEDULE.map(([area, task, frequency]) => ({
    id: gen.id('clean', unit.code),
    unitId: unit.id,
    area,
    task,
    frequency,
    lastDoneAt: frequency === 'daily' ? hoursBefore(anchor, rng.float(2, 20)) : frequency === 'weekly' ? hoursBefore(anchor, rng.float(20, 140)) : hoursBefore(anchor, rng.float(4 * 24, 26 * 24)),
    by: signerOf(gen, rng, unit.id, area === 'Kitchen' || area === 'Stores' ? 'Kitchen' : area === 'Bar' ? 'Bar' : 'Service'),
  }))

  return {
    unitId: unit.id,
    areas: facts.areas.map((area) => ({ id: area.id, name: area.name })),
    tables,
    services: facts.services.map((period) => ({ ...period })),
    reservations,
    seatings,
    waitlist,
    stations: [...KITCHEN_STATIONS],
    prepTasks,
    production,
    temperatureLogs,
    cleaning,
  }
}

export function generateRestaurants(gen: Gen): void {
  for (const unit of gen.world.units) {
    if (unit.restaurant) gen.world.restaurants[unit.id] = buildRestaurant(gen, unit)
  }
}
