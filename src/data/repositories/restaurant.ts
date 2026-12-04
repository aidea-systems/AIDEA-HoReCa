import { formatTime } from '@/core/format/dates'

import type { DiningTable, RestaurantData, RestaurantReservation, RestaurantReservationStatus } from '../types/industry'
import type { DemoWorld } from '../types/world'
import { nextId } from '../store'
import { ActionError, found, NotFoundError, read, sameDay, sumOf, unitOf, write } from './runtime'

const MINUTE = 60_000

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
  source: 'phone' | 'web' | 'walk-in' | 'hotel' | 'partner'
  notes?: string
  history: { status: string; at: Date; by: string; note?: string }[]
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

/* ---------- Reads ---------- */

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

const hourOf = (date: Date) => date.getHours() + date.getMinutes() / 60
const clock = (hours: number) => `${String(Math.floor(hours)).padStart(2, '0')}:${String(Math.round((hours % 1) * 60)).padStart(2, '0')}`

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
