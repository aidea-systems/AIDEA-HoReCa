import { addDays } from 'date-fns'

import { formatTime } from '@/core/format/dates'

import { dayOfIndex, hourTotals } from '../domain/sales'
import type { DiningTable, RestaurantData, RestaurantReservation, RestaurantReservationStatus, WaitlistEntry } from '../types/industry'
import type { DemoWorld } from '../types/world'
import { nextId } from '../store'
import { ActionError, found, NotFoundError, read, round2, sameDay, sumOf, unitOf, write } from './runtime'
import { salesImportOf, type SalesImportView } from './sales'

const MINUTE = 60_000
const DAY = 86_400_000

/* ---------- Views ---------- */

export type TableStatusView = 'free' | 'reserved' | 'occupied' | 'needs-reset'

export interface FloorTableView {
  id: string
  areaId: string
  label: string
  seats: number
  shape: 'round' | 'square' | 'rect'
  /** Position on the floor plan, in percent. */
  x: number
  y: number
  status: TableStatusView
  /** The party at the table now. */
  party?: { guestName: string; partySize: number; seatedAt: Date; reservationId?: string }
  /** The next reservation holding the table today. */
  next?: { reservationId: string; guestName: string; partySize: number; at: Date }
}

export interface FloorPlanView {
  areas: { id: string; name: string }[]
  tables: FloorTableView[]
  covers: {
    /** Guests at tables now. */
    seated: number
    /** Guests seated so far today, those who have left included. */
    today: number
    /** Guests of reservations still to arrive today. */
    expected: number
  }
  seats: number
}

export type ReservationSourceView = 'phone' | 'web' | 'walk-in' | 'hotel' | 'partner'

export interface RestaurantReservationView {
  id: string
  code: string
  unitId: string
  personId?: string
  guestName: string
  phone: string
  partySize: number
  at: Date
  durationMin: number
  serviceId: string
  serviceName: string
  tableId?: string
  tableLabel?: string
  status: RestaurantReservationStatus
  source: ReservationSourceView
  notes?: string
  createdAt: Date
  history: { status: string; at: Date; by: string; note?: string }[]
}

export interface ServicePeriodView {
  id: string
  name: string
  /** Clock hours: 12 and 15.5 for a lunch from 12:00 to 15:30. */
  from: number
  to: number
}

/** What a restaurant is laid out as: its areas, tables and service periods. */
export interface RestaurantSetupView {
  /** The business date that is trading. */
  today: Date
  /** Reservations are taken from today up to this day. */
  bookableUntil: Date
  areas: { id: string; name: string }[]
  tables: { id: string; areaId: string; areaName: string; label: string; seats: number }[]
  services: ServicePeriodView[]
}

export interface WaitlistEntryView {
  id: string
  guestName: string
  partySize: number
  addedAt: Date
  /** The wait the party was told, in minutes. */
  quotedMin: number
  status: 'waiting' | 'seated' | 'left'
  /** Minutes waited so far, for a party that is still waiting. */
  waitedMin: number
  /** Place in the queue, for a party that is still waiting. */
  position?: number
}

export interface ReservationSourceRowView {
  source: ReservationSourceView
  reservations: number
  covers: number
  noShows: number
  cancelled: number
  /** No-shows over the reservations that were not cancelled, 0 to 1. */
  noShowRate: number
  /** Share of all reservations of the period, 0 to 1. */
  share: number
}

export interface ReservationAnalyticsView {
  /** Completed days only: today is left out. Both ends included. */
  period: { days: number; from: Date; to: Date }
  reservations: number
  /** Guests of the reservations that were not cancelled. */
  covers: number
  /** Guests who came. */
  arrivedCovers: number
  noShows: number
  cancelled: number
  /** No-shows over the reservations that were not cancelled, 0 to 1. */
  noShowRate: number
  /** Cancellations over all reservations, 0 to 1. */
  cancellationRate: number
  averageParty: number
  /** Average days between taking the booking and the meal. */
  leadDays: number
  bySource: ReservationSourceRowView[]
  /** Monday first. */
  byWeekday: { weekday: string; reservations: number; noShows: number; noShowRate: number }[]
  byService: { id: string; name: string; reservations: number; covers: number; noShows: number; noShowRate: number }[]
  /** The waitlist of today. */
  waitlist: { waiting: number; seated: number; left: number }
  calculatedAt: Date
}

export interface ServicePeriodDayView {
  id: string
  name: string
  from: Date
  to: Date
  state: 'upcoming' | 'running' | 'finished'
  /** Reservations of the service that were not cancelled. */
  reservations: number
  coversBooked: number
  /** Guests seated in the service so far, walk-ins included. */
  coversSeated: number
  walkInCovers: number
  /** Guests of reservations still to arrive. */
  coversExpected: number
  noShows: number
  /** Imported sales of the service hours so far. */
  revenue: number
  /** Covers the POS has reported for the service hours so far. */
  importedCovers: number
  spendPerCover: number | null
  /** The same service on the same weekday a week earlier. */
  comparableSpendPerCover: number | null
}

/** The business date that is trading, by service period (spec 8.6 "Today's service"). */
export interface ServiceDayView {
  businessDate: Date
  services: ServicePeriodDayView[]
  totals: {
    reservations: number
    coversBooked: number
    coversSeated: number
    coversExpected: number
    noShows: number
    revenue: number
    importedCovers: number
    spendPerCover: number | null
    comparableSpendPerCover: number | null
  }
  seats: number
  comparableDate: Date | null
  importedThrough: Date | null
  import?: SalesImportView
  calculatedAt: Date
}

/* ---------- Helpers ---------- */

const restaurantOf = (world: DemoWorld, unitId: string): RestaurantData => found(world.restaurants[unitId], 'The restaurant')

function reservationOf(world: DemoWorld, reservationId: string): { restaurant: RestaurantData; reservation: RestaurantReservation } {
  for (const restaurant of Object.values(world.restaurants)) {
    const reservation = restaurant.reservations.find((entry) => entry.id === reservationId)
    if (reservation) return { restaurant, reservation }
  }
  throw new NotFoundError('The reservation')
}

const isExpected = (reservation: RestaurantReservation) => reservation.status === 'booked' || reservation.status === 'confirmed'
const tableOf = (restaurant: RestaurantData, tableId: string) => found(restaurant.tables.find((entry) => entry.id === tableId), 'The table')
const openSeating = (restaurant: RestaurantData, tableId: string) => restaurant.seatings.find((seating) => seating.tableId === tableId && !seating.releasedAt)
const hourOf = (date: Date) => date.getHours() + date.getMinutes() / 60
const clock = (hours: number) => `${String(Math.floor(hours)).padStart(2, '0')}:${String(Math.round((hours % 1) * 60)).padStart(2, '0')}`
const atClock = (day: Date, hours: number) => new Date(day.getFullYear(), day.getMonth(), day.getDate(), Math.floor(hours), Math.round((hours % 1) * 60))

function toReservationView(restaurant: RestaurantData, reservation: RestaurantReservation): RestaurantReservationView {
  return {
    id: reservation.id,
    code: reservation.code,
    unitId: reservation.unitId,
    personId: reservation.personId,
    guestName: reservation.guestName,
    phone: reservation.phone,
    partySize: reservation.partySize,
    at: reservation.at,
    durationMin: reservation.durationMin,
    serviceId: reservation.serviceId,
    serviceName: restaurant.services.find((service) => service.id === reservation.serviceId)?.name ?? 'Service',
    tableId: reservation.tableId,
    tableLabel: restaurant.tables.find((table) => table.id === reservation.tableId)?.label,
    status: reservation.status,
    source: reservation.source,
    notes: reservation.notes,
    createdAt: reservation.createdAt,
    history: reservation.history.map((event) => ({ ...event })),
  }
}

function floorOf(world: DemoWorld, restaurant: RestaurantData, asOf: Date): FloorPlanView {
  const today = restaurant.seatings.filter((seating) => sameDay(seating.seatedAt, world.today))
  const open = new Map(restaurant.seatings.filter((seating) => !seating.releasedAt).map((seating) => [seating.tableId, seating]))
  const upcoming = restaurant.reservations.filter((entry) => isExpected(entry) && sameDay(entry.at, world.today)).sort((a, b) => a.at.getTime() - b.at.getTime())
  const tables = restaurant.tables.map((table): FloorTableView => {
    const party = open.get(table.id)
    const next = upcoming.find((entry) => entry.tableId === table.id)
    // A table is held from half an hour after the booked time back to two hours before it.
    const held = next !== undefined && next.at.getTime() - asOf.getTime() <= 120 * MINUTE && asOf.getTime() - next.at.getTime() <= 30 * MINUTE
    return {
      id: table.id,
      areaId: table.areaId,
      label: table.label,
      seats: table.seats,
      shape: table.shape,
      x: table.x,
      y: table.y,
      status: party ? 'occupied' : table.needsReset ? 'needs-reset' : held ? 'reserved' : 'free',
      party: party ? { guestName: party.guestName, partySize: party.partySize, seatedAt: party.seatedAt, reservationId: party.reservationId } : undefined,
      next: next ? { reservationId: next.id, guestName: next.guestName, partySize: next.partySize, at: next.at } : undefined,
    }
  })
  return {
    areas: restaurant.areas.map((area) => ({ ...area })),
    tables,
    covers: {
      seated: sumOf([...open.values()], (seating) => seating.partySize),
      today: sumOf(today, (seating) => seating.partySize),
      expected: sumOf(upcoming, (entry) => entry.partySize),
    },
    seats: sumOf(restaurant.tables, (table) => table.seats),
  }
}

function toWaitlistView(restaurant: RestaurantData, entry: WaitlistEntry, now: Date): WaitlistEntryView {
  const queue = restaurant.waitlist.filter((other) => other.status === 'waiting').sort((a, b) => a.addedAt.getTime() - b.addedAt.getTime())
  const waiting = entry.status === 'waiting'
  return {
    id: entry.id,
    guestName: entry.guestName,
    partySize: entry.partySize,
    addedAt: entry.addedAt,
    quotedMin: entry.quotedMin,
    status: entry.status,
    waitedMin: waiting ? Math.max(0, Math.round((now.getTime() - entry.addedAt.getTime()) / MINUTE)) : 0,
    position: waiting ? queue.indexOf(entry) + 1 : undefined,
  }
}

/* ---------- Reads ---------- */

/** The areas, tables and service periods of a restaurant. */
export function getRestaurantSetup(unitId: string): Promise<RestaurantSetupView> {
  return read((world) => {
    const restaurant = restaurantOf(world, unitId)
    const areaName = new Map(restaurant.areas.map((area) => [area.id, area.name]))
    return {
      today: world.today,
      bookableUntil: addDays(world.today, 60),
      areas: restaurant.areas.map((area) => ({ ...area })),
      tables: restaurant.tables.map((table) => ({ id: table.id, areaId: table.areaId, areaName: areaName.get(table.areaId) ?? '', label: table.label, seats: table.seats })),
      services: restaurant.services.map((service) => ({ ...service })),
    }
  })
}

/** The floor plan now: every table with its status, and the covers of today. */
export function getFloorPlan(unitId: string): Promise<FloorPlanView> {
  return read((world, { asOf }) => floorOf(world, restaurantOf(world, unitId), asOf))
}

/** The reservations of one day, in time order. Today when no date is given. */
export function listRestaurantReservations(unitId: string, filter: { date?: Date } = {}): Promise<RestaurantReservationView[]> {
  return read((world) => {
    const restaurant = restaurantOf(world, unitId)
    const date = filter.date ?? world.today
    return restaurant.reservations
      .filter((entry) => sameDay(entry.at, date))
      .sort((a, b) => a.at.getTime() - b.at.getTime())
      .map((entry) => toReservationView(restaurant, entry))
  })
}

/** The waitlist of today: those still waiting first, in the order they arrived. */
export function listWaitlist(unitId: string): Promise<WaitlistEntryView[]> {
  return read((world, { now }) => {
    const restaurant = restaurantOf(world, unitId)
    const rank = { waiting: 0, seated: 1, left: 2 }
    return restaurant.waitlist
      .map((entry) => toWaitlistView(restaurant, entry, now))
      .sort((a, b) => rank[a.status] - rank[b.status] || a.addedAt.getTime() - b.addedAt.getTime())
  })
}

const WEEKDAYS = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday']
const SOURCES: ReservationSourceView[] = ['web', 'phone', 'partner', 'hotel', 'walk-in']

/** No-shows, cancellations and where bookings come from, over the last `days` completed days. */
export function getReservationAnalytics(unitId: string, days = 28): Promise<ReservationAnalyticsView> {
  return read((world, { asOf }) => {
    const restaurant = restaurantOf(world, unitId)
    const from = addDays(world.today, -days)
    const rows = restaurant.reservations.filter((entry) => entry.at >= from && entry.at < world.today)
    const kept = rows.filter((entry) => entry.status !== 'cancelled')
    const rate = (list: RestaurantReservation[]) => {
      const held = list.filter((entry) => entry.status !== 'cancelled')
      return held.length > 0 ? held.filter((entry) => entry.status === 'no-show').length / held.length : 0
    }
    const noShows = kept.filter((entry) => entry.status === 'no-show')
    return {
      period: { days, from, to: addDays(world.today, -1) },
      reservations: rows.length,
      covers: sumOf(kept, (entry) => entry.partySize),
      arrivedCovers: sumOf(kept.filter((entry) => entry.status === 'completed'), (entry) => entry.partySize),
      noShows: noShows.length,
      cancelled: rows.length - kept.length,
      noShowRate: rate(rows),
      cancellationRate: rows.length > 0 ? (rows.length - kept.length) / rows.length : 0,
      averageParty: kept.length > 0 ? sumOf(kept, (entry) => entry.partySize) / kept.length : 0,
      leadDays: rows.length > 0 ? sumOf(rows, (entry) => Math.max(0, entry.at.getTime() - entry.createdAt.getTime())) / rows.length / DAY : 0,
      bySource: SOURCES.flatMap((source) => {
        const list = rows.filter((entry) => entry.source === source)
        if (list.length === 0) return []
        const held = list.filter((entry) => entry.status !== 'cancelled')
        return [{ source, reservations: list.length, covers: sumOf(held, (entry) => entry.partySize), noShows: held.filter((entry) => entry.status === 'no-show').length, cancelled: list.length - held.length, noShowRate: rate(list), share: list.length / rows.length }]
      }).sort((a, b) => b.reservations - a.reservations),
      byWeekday: WEEKDAYS.map((weekday, index) => {
        const list = kept.filter((entry) => (entry.at.getDay() + 6) % 7 === index)
        return { weekday, reservations: list.length, noShows: list.filter((entry) => entry.status === 'no-show').length, noShowRate: rate(list) }
      }),
      byService: restaurant.services.map((service) => {
        const list = kept.filter((entry) => entry.serviceId === service.id)
        return { id: service.id, name: service.name, reservations: list.length, covers: sumOf(list, (entry) => entry.partySize), noShows: list.filter((entry) => entry.status === 'no-show').length, noShowRate: rate(list) }
      }),
      waitlist: {
        waiting: restaurant.waitlist.filter((entry) => entry.status === 'waiting').length,
        seated: restaurant.waitlist.filter((entry) => entry.status === 'seated').length,
        left: restaurant.waitlist.filter((entry) => entry.status === 'left').length,
      },
      calculatedAt: asOf,
    }
  })
}

/** Today by service period: covers booked, seated and still expected, no-shows and what a cover spends. */
export function getServiceDay(unitId: string): Promise<ServiceDayView> {
  return read((world, { asOf }) => {
    const unit = unitOf(world, unitId)
    const restaurant = restaurantOf(world, unitId)
    const cube = world.sales[unit.id]
    const day = cube ? cube.days - 1 : -1
    const todays = restaurant.reservations.filter((entry) => sameDay(entry.at, world.today) && entry.status !== 'cancelled')
    const seated = restaurant.seatings.filter((seating) => sameDay(seating.seatedAt, world.today))
    // A party seated between services counts with the service that is nearest.
    const distance = (service: { from: number; to: number }, hour: number) => (hour < service.from ? service.from - hour : hour >= service.to ? hour - service.to : 0)
    const serviceAt = (moment: Date) => restaurant.services.reduce((best, service) => (distance(service, hourOf(moment)) < distance(best, hourOf(moment)) ? service : best))
    const spend = (revenue: number, covers: number) => (covers > 0 ? round2(revenue / covers) : null)

    const services = restaurant.services.map((service): ServicePeriodDayView => {
      const from = atClock(world.today, service.from)
      const to = atClock(world.today, service.to)
      const booked = todays.filter((entry) => entry.serviceId === service.id)
      const parties = seated.filter((seating) => serviceAt(seating.seatedAt).id === service.id)
      const sales = { revenue: 0, covers: 0, thenRevenue: 0, thenCovers: 0 }
      if (cube) {
        for (let hour = Math.floor(service.from); hour < Math.ceil(service.to); hour++) {
          const now = hourTotals(cube, day, hour)
          sales.revenue += now.revenue
          sales.covers += now.covers
          if (day >= 7) {
            const then = hourTotals(cube, day - 7, hour)
            sales.thenRevenue += then.revenue
            sales.thenCovers += then.covers
          }
        }
      }
      return {
        id: service.id,
        name: service.name,
        from,
        to,
        state: asOf < from ? 'upcoming' : asOf >= to ? 'finished' : 'running',
        reservations: booked.length,
        coversBooked: sumOf(booked, (entry) => entry.partySize),
        coversSeated: sumOf(parties, (seating) => seating.partySize),
        walkInCovers: sumOf(parties.filter((seating) => !seating.reservationId), (seating) => seating.partySize),
        coversExpected: sumOf(booked.filter(isExpected), (entry) => entry.partySize),
        noShows: booked.filter((entry) => entry.status === 'no-show').length,
        revenue: round2(sales.revenue),
        importedCovers: sales.covers,
        spendPerCover: spend(sales.revenue, sales.covers),
        comparableSpendPerCover: spend(sales.thenRevenue, sales.thenCovers),
      }
    })

    const revenue = sumOf(services, (service) => service.revenue)
    const importedCovers = sumOf(services, (service) => service.importedCovers)
    let thenRevenue = 0
    let thenCovers = 0
    if (cube && day >= 7) {
      for (const service of restaurant.services) {
        for (let hour = Math.floor(service.from); hour < Math.ceil(service.to); hour++) {
          const then = hourTotals(cube, day - 7, hour)
          thenRevenue += then.revenue
          thenCovers += then.covers
        }
      }
    }
    return {
      businessDate: world.today,
      services,
      totals: {
        reservations: todays.length,
        coversBooked: sumOf(services, (service) => service.coversBooked),
        coversSeated: sumOf(services, (service) => service.coversSeated),
        coversExpected: sumOf(services, (service) => service.coversExpected),
        noShows: sumOf(services, (service) => service.noShows),
        revenue: round2(revenue),
        importedCovers,
        spendPerCover: spend(revenue, importedCovers),
        comparableSpendPerCover: spend(thenRevenue, thenCovers),
      },
      seats: sumOf(restaurant.tables, (table) => table.seats),
      comparableDate: cube && day >= 7 ? dayOfIndex(cube, day - 7) : null,
      importedThrough: cube?.importedThrough ?? null,
      import: salesImportOf(world, unit),
      calculatedAt: asOf,
    }
  })
}

/* ---------- Demo actions (spec 7.5) ---------- */

export interface NewRestaurantReservation {
  unitId: string
  guestName: string
  phone?: string
  partySize: number
  at: Date
  notes?: string
  source?: 'phone' | 'web' | 'hotel' | 'partner'
  /** Who takes the booking. */
  by: string
}

/** Creates a reservation and, when one is free, holds the smallest table that fits the party. */
export function createRestaurantReservation(input: NewRestaurantReservation): Promise<RestaurantReservationView> {
  return write((world, { asOf, now }) => {
    const unit = unitOf(world, input.unitId)
    const restaurant = restaurantOf(world, input.unitId)
    const guestName = input.guestName.trim()
    if (!guestName) throw new ActionError('Enter the name of the guest.')
    if (!(input.partySize >= 1) || input.partySize > 20) throw new ActionError('A party is between 1 and 20 guests.')
    if (input.at < world.today) throw new ActionError('The reservation cannot be in the past.')
    const service = restaurant.services.find((entry) => hourOf(input.at) >= entry.from && hourOf(input.at) < entry.to)
    if (!service) throw new ActionError(`${unit.name} is not serving at ${formatTime(input.at)}. Service: ${restaurant.services.map((entry) => `${entry.name.toLowerCase()} ${clock(entry.from)} to ${clock(entry.to)}`).join(', ')}.`)

    const durationMin = input.partySize <= 2 ? 90 : input.partySize <= 4 ? 105 : 120
    const from = input.at.getTime() - 20 * MINUTE
    const to = input.at.getTime() + durationMin * MINUTE
    // A party at the table now is expected to stay about a hundred minutes, and at least another quarter of an hour.
    const busyUntil = (table: DiningTable) => {
      const party = restaurant.seatings.find((seating) => seating.tableId === table.id && !seating.releasedAt)
      return party ? Math.max(party.seatedAt.getTime() + 100 * MINUTE, asOf.getTime() + 15 * MINUTE) : 0
    }
    const taken = (table: DiningTable) =>
      busyUntil(table) > from ||
      restaurant.reservations.some((entry) => entry.tableId === table.id && isExpected(entry) && entry.at.getTime() - 20 * MINUTE < to && entry.at.getTime() + entry.durationMin * MINUTE > from)
    const table = restaurant.tables.filter((entry) => entry.seats >= input.partySize && !taken(entry)).sort((a, b) => a.seats - b.seats)[0]

    const last = Math.max(5000, ...restaurant.reservations.map((entry) => Number(entry.code.split('-R').pop()) || 0))
    const reservation: RestaurantReservation = {
      id: nextId(world, 'rres'),
      code: `${unit.code}-R${last + 1}`,
      unitId: unit.id,
      guestName,
      phone: input.phone?.trim() ?? '',
      partySize: input.partySize,
      at: input.at,
      durationMin,
      serviceId: service.id,
      tableId: table?.id,
      status: 'confirmed',
      source: input.source ?? 'phone',
      notes: input.notes?.trim() || undefined,
      createdAt: now,
      history: [{ status: 'confirmed', at: now, by: input.by }],
    }
    restaurant.reservations.push(reservation)
    return toReservationView(restaurant, reservation)
  })
}

/** Seats a reservation at a table: the table becomes occupied and the covers go up. */
export function seatReservation(reservationId: string, options: { by: string; tableId?: string }): Promise<{ reservation: RestaurantReservationView; floor: FloorPlanView }> {
  return write((world, { asOf, now }) => {
    const { restaurant, reservation } = reservationOf(world, reservationId)
    if (reservation.status === 'seated') throw new ActionError(`${reservation.guestName} is already seated.`)
    if (!isExpected(reservation)) throw new ActionError(`This reservation is ${reservation.status.replace('-', ' ')} and cannot be seated.`)
    if (!sameDay(reservation.at, world.today)) throw new ActionError('Only a reservation for today can be seated.')
    const tableId = options.tableId ?? reservation.tableId
    if (!tableId) throw new ActionError('Choose a table for this party.')
    const table = found(restaurant.tables.find((entry) => entry.id === tableId), 'The table')
    if (restaurant.seatings.some((seating) => seating.tableId === table.id && !seating.releasedAt)) throw new ActionError(`Table ${table.label} is occupied.`)
    if (table.seats < reservation.partySize) throw new ActionError(`Table ${table.label} seats ${table.seats}; the party is ${reservation.partySize}.`)

    reservation.tableId = table.id
    reservation.status = 'seated'
    reservation.history.push({ status: 'seated', at: now, by: options.by, note: `Table ${table.label}` })
    table.needsReset = false
    restaurant.seatings.push({ id: nextId(world, 'seat'), unitId: restaurant.unitId, tableId: table.id, reservationId: reservation.id, guestName: reservation.guestName, partySize: reservation.partySize, seatedAt: now })
    return { reservation: toReservationView(restaurant, reservation), floor: floorOf(world, restaurant, asOf) }
  })
}

/** The steps a reservation can take without a table being chosen. Seating goes through `seatReservation`. */
const NEXT_STATUS: Record<RestaurantReservationStatus, RestaurantReservationStatus[]> = {
  booked: ['confirmed', 'cancelled', 'no-show'],
  confirmed: ['cancelled', 'no-show'],
  seated: ['completed'],
  completed: [],
  'no-show': [],
  cancelled: [],
}

/**
 * Moves a reservation on: confirmed, cancelled, no-show, or completed. Every
 * step is stamped with who took it and when. Completing releases the table.
 */
export function setReservationStatus(reservationId: string, status: RestaurantReservationStatus, options: { by: string; note?: string }): Promise<RestaurantReservationView> {
  return write((world, { now }) => {
    const { restaurant, reservation } = reservationOf(world, reservationId)
    if (status === 'seated') throw new ActionError('Seat the party on the floor plan, where the table is chosen.')
    if (!NEXT_STATUS[reservation.status].includes(status)) throw new ActionError(`A reservation that is ${reservation.status.replace('-', ' ')} cannot become ${status.replace('-', ' ')}.`)
    if (status === 'no-show' && reservation.at > now) throw new ActionError(`${reservation.guestName} is not due until ${formatTime(reservation.at)}.`)
    if (status === 'completed') {
      const seating = restaurant.seatings.find((entry) => entry.reservationId === reservation.id && !entry.releasedAt)
      if (seating) {
        seating.releasedAt = now
        tableOf(restaurant, seating.tableId).needsReset = true
      }
    }
    if (status === 'cancelled') reservation.tableId = undefined
    reservation.status = status
    reservation.history.push({ status, at: now, by: options.by, note: options.note?.trim() || undefined })
    return toReservationView(restaurant, reservation)
  })
}

/** Seats a party without a reservation, or one from the waitlist, at a free table. */
export function seatWalkIn(input: { unitId: string; tableId: string; partySize: number; guestName?: string; waitlistId?: string; by: string }): Promise<FloorPlanView> {
  return write((world, { asOf, now }) => {
    const restaurant = restaurantOf(world, input.unitId)
    const table = tableOf(restaurant, input.tableId)
    const waiting = input.waitlistId ? found(restaurant.waitlist.find((entry) => entry.id === input.waitlistId), 'The waitlist entry') : undefined
    if (waiting && waiting.status !== 'waiting') throw new ActionError(`${waiting.guestName} is no longer waiting.`)
    const partySize = waiting?.partySize ?? input.partySize
    if (!(partySize >= 1) || partySize > 20) throw new ActionError('A party is between 1 and 20 guests.')
    const view = found(floorOf(world, restaurant, asOf).tables.find((entry) => entry.id === table.id), 'The table')
    if (view.status === 'occupied') throw new ActionError(`Table ${table.label} is occupied.`)
    if (view.status === 'reserved' && view.next) throw new ActionError(`Table ${table.label} is held for ${view.next.guestName} at ${formatTime(view.next.at)}.`)
    if (view.status === 'needs-reset') throw new ActionError(`Table ${table.label} has not been reset yet.`)
    if (table.seats < partySize) throw new ActionError(`Table ${table.label} seats ${table.seats}; the party is ${partySize}.`)

    restaurant.seatings.push({ id: nextId(world, 'seat'), unitId: restaurant.unitId, tableId: table.id, guestName: waiting?.guestName ?? (input.guestName?.trim() || 'Walk-in'), partySize, seatedAt: now })
    if (waiting) waiting.status = 'seated'
    return floorOf(world, restaurant, asOf)
  })
}

/** Moves the party at one table to another that is free. The table they leave has to be reset. */
export function moveParty(input: { unitId: string; fromTableId: string; toTableId: string; by: string }): Promise<FloorPlanView> {
  return write((world, { asOf, now }) => {
    const restaurant = restaurantOf(world, input.unitId)
    const from = tableOf(restaurant, input.fromTableId)
    const to = tableOf(restaurant, input.toTableId)
    const seating = openSeating(restaurant, from.id)
    if (!seating) throw new ActionError(`Nobody is seated at table ${from.label}.`)
    const target = found(floorOf(world, restaurant, asOf).tables.find((entry) => entry.id === to.id), 'The table')
    if (target.status !== 'free') throw new ActionError(`Table ${to.label} is not free.`)
    if (to.seats < seating.partySize) throw new ActionError(`Table ${to.label} seats ${to.seats}; the party is ${seating.partySize}.`)

    seating.tableId = to.id
    from.needsReset = true
    const reservation = seating.reservationId ? restaurant.reservations.find((entry) => entry.id === seating.reservationId) : undefined
    if (reservation) {
      reservation.tableId = to.id
      reservation.history.push({ status: 'seated', at: now, by: input.by, note: `Moved from table ${from.label} to table ${to.label}` })
    }
    return floorOf(world, restaurant, asOf)
  })
}

/** The party has left: the table is released and waits to be laid again. A reservation is completed. */
export function releaseTable(input: { unitId: string; tableId: string; by: string }): Promise<FloorPlanView> {
  return write((world, { asOf, now }) => {
    const restaurant = restaurantOf(world, input.unitId)
    const table = tableOf(restaurant, input.tableId)
    const seating = openSeating(restaurant, table.id)
    if (!seating) throw new ActionError(`Nobody is seated at table ${table.label}.`)
    seating.releasedAt = now
    table.needsReset = true
    const reservation = seating.reservationId ? restaurant.reservations.find((entry) => entry.id === seating.reservationId) : undefined
    if (reservation && reservation.status === 'seated') {
      reservation.status = 'completed'
      reservation.history.push({ status: 'completed', at: now, by: input.by, note: `Table ${table.label} released` })
    }
    return floorOf(world, restaurant, asOf)
  })
}

/** The table is cleared and laid again: it can be seated. */
export function markTableReset(input: { unitId: string; tableId: string }): Promise<FloorPlanView> {
  return write((world, { asOf }) => {
    const restaurant = restaurantOf(world, input.unitId)
    tableOf(restaurant, input.tableId).needsReset = false
    return floorOf(world, restaurant, asOf)
  })
}

/** Puts a party that could not be seated on the waitlist, with the wait they were told. */
export function addToWaitlist(input: { unitId: string; guestName: string; partySize: number; quotedMin: number }): Promise<WaitlistEntryView> {
  return write((world, { now }) => {
    const restaurant = restaurantOf(world, input.unitId)
    const guestName = input.guestName.trim()
    if (!guestName) throw new ActionError('Enter the name of the guest.')
    if (!(input.partySize >= 1) || input.partySize > 20) throw new ActionError('A party is between 1 and 20 guests.')
    const entry: WaitlistEntry = { id: nextId(world, 'wait'), unitId: restaurant.unitId, guestName, partySize: input.partySize, addedAt: now, quotedMin: input.quotedMin, status: 'waiting' }
    restaurant.waitlist.push(entry)
    return toWaitlistView(restaurant, entry, now)
  })
}

/** The party gave up waiting. */
export function leaveWaitlist(unitId: string, entryId: string): Promise<WaitlistEntryView> {
  return write((world, { now }) => {
    const restaurant = restaurantOf(world, unitId)
    const entry = found(restaurant.waitlist.find((candidate) => candidate.id === entryId), 'The waitlist entry')
    if (entry.status !== 'waiting') throw new ActionError(`${entry.guestName} is no longer waiting.`)
    entry.status = 'left'
    return toWaitlistView(restaurant, entry, now)
  })
}
