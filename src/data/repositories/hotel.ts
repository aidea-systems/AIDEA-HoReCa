import { differenceInCalendarDays, startOfDay } from 'date-fns'

import { formatDate } from '@/core/format/dates'
import { formatMoney } from '@/core/format/numbers'

import { roomConsumption } from '../domain/analysis'
import type { FolioDepartment, HotelData, HotelReservation, HotelReservationStatus, HousekeepingTask, Room, RoomStatus } from '../types/industry'
import type { DemoWorld } from '../types/world'
import { nextId } from '../store'
import { ActionError, found, NotFoundError, read, round2, sameDay, sumOf, unitOf, write } from './runtime'

/* ------------------------------------------------------------------ */
/* Views                                                                */
/* ------------------------------------------------------------------ */

export interface HotelReservationView {
  id: string
  code: string
  unitId: string
  personId: string
  guestName: string
  adults: number
  children: number
  roomTypeId: string
  roomTypeName: string
  roomId?: string
  roomNumber?: string
  arrival: Date
  departure: Date
  nights: number
  ratePlanId: string
  ratePlanName: string
  /** Per night, EUR. */
  rate: number
  channel: string
  status: HotelReservationStatus
  eta: Date
  requests?: string
  checkedInAt?: Date
  checkedOutAt?: Date
  /** Charges less payments. Positive means the guest still owes. */
  balance: number
  history: { status: string; at: Date; by: string; note?: string }[]
}

export interface RoomView {
  id: string
  number: string
  floor: number
  typeId: string
  typeName: string
  status: RoomStatus
  outOfOrder?: { since: Date; reason: string }
  /** The guest in the room now. */
  guest?: { reservationId: string; guestName: string; departure: Date }
  /** The next guest expected into the room today. */
  arrivingToday?: { reservationId: string; guestName: string; eta: Date }
}

export interface FrontDeskView {
  date: Date
  /** Expected today and not yet in. */
  arrivals: HotelReservationView[]
  /** In the house and due out today. */
  departures: HotelReservationView[]
  counts: { arrivalsDue: number; arrived: number; departuresDue: number; departed: number; inHouse: number; roomsReady: number }
  rooms: { total: number; occupied: number; outOfOrder: number; occupancy: number }
  /** The reservations come from the property management system import. */
  source: { name: string; importedAt: Date }
}

export interface GuestBillView {
  reservation: HotelReservationView
  lines: { id: string; date: Date; department: FolioDepartment; description: string; amount: number }[]
  payments: { id: string; at: Date; method: 'card' | 'cash' | 'bank transfer'; amount: number; kind: 'deposit' | 'payment' }[]
  charges: number
  paid: number
  balance: number
}

export interface HousekeepingTaskView {
  id: string
  roomId: string
  roomNumber: string
  floor: number
  roomTypeName: string
  roomStatus: RoomStatus
  type: 'checkout' | 'stayover'
  status: 'pending' | 'in-progress' | 'done' | 'inspected'
  priority: boolean
  assigneeName?: string
  /** Assigned to the user the list was asked for. */
  mine: boolean
  completedAt?: Date
  /** What one clean of this room is allowed to use. */
  standard: { itemKey: string; name: string; unit: string; qty: number }[]
  consumables?: Record<string, number>
  checklist?: { templateId: string; name: string; items: { id: string; label: string; section?: string; required: boolean }[] }
  issue?: string
}

export interface RoomConsumptionView {
  floor: number
  itemKey: string
  itemName: string
  /** What the room standards allow for the cleans recorded. */
  expected: number
  actual: number
  /** (actual - expected) / expected. */
  variance: number
}

export interface HotelBookingOptionsView {
  roomTypes: { id: string; name: string; capacity: number; rate: number }[]
  ratePlans: { id: string; name: string; includes: string; adjustPct: number }[]
  channels: string[]
}

/* ------------------------------------------------------------------ */
/* Helpers                                                              */
/* ------------------------------------------------------------------ */

const hotelOf = (world: DemoWorld, unitId: string): HotelData => found(world.hotels[unitId], 'The hotel')

function reservationOf(world: DemoWorld, reservationId: string): { hotel: HotelData; reservation: HotelReservation } {
  for (const hotel of Object.values(world.hotels)) {
    const reservation = hotel.reservations.find((entry) => entry.id === reservationId)
    if (reservation) return { hotel, reservation }
  }
  throw new NotFoundError('The reservation')
}

/** Charges less payments, per reservation. */
function balances(hotel: HotelData): Map<string, number> {
  const totals = new Map<string, number>()
  for (const line of hotel.folioLines) totals.set(line.reservationId, (totals.get(line.reservationId) ?? 0) + line.amount)
  for (const payment of hotel.payments) totals.set(payment.reservationId, (totals.get(payment.reservationId) ?? 0) - payment.amount)
  return totals
}

const balanceOf = (hotel: HotelData, reservationId: string) =>
  round2(sumOf(hotel.folioLines.filter((line) => line.reservationId === reservationId), (line) => line.amount) - sumOf(hotel.payments.filter((payment) => payment.reservationId === reservationId), (payment) => payment.amount))

function toReservationView(hotel: HotelData, reservation: HotelReservation, balance: number): HotelReservationView {
  const room = reservation.roomId ? hotel.rooms.find((entry) => entry.id === reservation.roomId) : undefined
  return {
    id: reservation.id,
    code: reservation.code,
    unitId: reservation.unitId,
    personId: reservation.personId,
    guestName: reservation.guestName,
    adults: reservation.adults,
    children: reservation.children,
    roomTypeId: reservation.roomTypeId,
    roomTypeName: hotel.roomTypes.find((type) => type.id === reservation.roomTypeId)?.name ?? 'Room',
    roomId: room?.id,
    roomNumber: room?.number,
    arrival: reservation.arrival,
    departure: reservation.departure,
    nights: differenceInCalendarDays(reservation.departure, reservation.arrival),
    ratePlanId: reservation.ratePlanId,
    ratePlanName: hotel.ratePlans.find((plan) => plan.id === reservation.ratePlanId)?.name ?? 'Rate',
    rate: reservation.rate,
    channel: reservation.channel,
    status: reservation.status,
    eta: reservation.eta,
    requests: reservation.requests,
    checkedInAt: reservation.checkedInAt,
    checkedOutAt: reservation.checkedOutAt,
    balance: round2(balance),
    history: reservation.history.map((event) => ({ ...event })),
  }
}

const isExpected = (reservation: HotelReservation) => reservation.status === 'booked' || reservation.status === 'confirmed'
const holdsRoom = (reservation: HotelReservation) => isExpected(reservation) || reservation.status === 'in-house'
const isReady = (room: Room) => room.status === 'clean' || room.status === 'inspected'

/** Is the room free of other reservations for these nights? */
function isRoomFree(hotel: HotelData, roomId: string, arrival: Date, departure: Date, except?: string): boolean {
  return !hotel.reservations.some((entry) => entry.id !== except && entry.roomId === roomId && holdsRoom(entry) && entry.arrival < departure && entry.departure > arrival)
}

function toTaskView(world: DemoWorld, hotel: HotelData, task: HousekeepingTask, userId?: string): HousekeepingTaskView {
  const room = found(hotel.rooms.find((entry) => entry.id === task.roomId), 'The room')
  const assignee = task.assigneeId ? world.employees.find((employee) => employee.id === task.assigneeId) : undefined
  const allowed = hotel.standards.find((entry) => entry.roomTypeId === room.typeId && entry.taskType === task.type)?.items ?? {}
  const code = unitOf(world, hotel.unitId).code
  const template = world.checklistTemplates.find((entry) => entry.id === (task.type === 'checkout' ? `chk-${code}-departure-${room.typeId}` : `chk-${code}-stayover`))
  return {
    id: task.id,
    roomId: room.id,
    roomNumber: room.number,
    floor: room.floor,
    roomTypeName: hotel.roomTypes.find((type) => type.id === room.typeId)?.name ?? 'Room',
    roomStatus: room.status,
    type: task.type,
    status: task.status,
    priority: task.priority,
    assigneeName: assignee?.name,
    mine: userId !== undefined && assignee?.userId === userId,
    completedAt: task.completedAt,
    standard: Object.entries(allowed).map(([itemKey, qty]) => {
      const item = world.stockItems.find((entry) => entry.unitId === hotel.unitId && entry.key === itemKey)
      return { itemKey, name: item?.name ?? itemKey, unit: item?.unit ?? 'pcs', qty }
    }),
    consumables: task.consumables ? { ...task.consumables } : undefined,
    checklist: template ? { templateId: template.id, name: template.name, items: template.items.map((item) => ({ id: item.id, label: item.label, section: item.section, required: item.required })) } : undefined,
    issue: task.issue,
  }
}

/* ------------------------------------------------------------------ */
/* Reads                                                                */
/* ------------------------------------------------------------------ */

/** Front desk: who arrives and who leaves today, and how full the house is. */
export function getFrontDesk(unitId: string): Promise<FrontDeskView> {
  return read((world) => {
    const hotel = hotelOf(world, unitId)
    const owed = balances(hotel)
    const view = (reservation: HotelReservation) => toReservationView(hotel, reservation, owed.get(reservation.id) ?? 0)
    const today = world.today
    const arrivingToday = hotel.reservations.filter((entry) => sameDay(entry.arrival, today))
    const leavingToday = hotel.reservations.filter((entry) => sameDay(entry.departure, today))
    const arrivals = arrivingToday.filter(isExpected).sort((a, b) => a.eta.getTime() - b.eta.getTime())
    const departures = leavingToday.filter((entry) => entry.status === 'in-house').sort((a, b) => a.guestName.localeCompare(b.guestName))
    const occupied = hotel.rooms.filter((room) => room.status === 'occupied').length
    const outOfOrder = hotel.rooms.filter((room) => room.status === 'out-of-order').length
    const pms = world.integrations.find((integration) => integration.kind === 'pms' && integration.unitId === unitId)
    return {
      date: today,
      arrivals: arrivals.map(view),
      departures: departures.map(view),
      counts: {
        arrivalsDue: arrivals.length,
        arrived: arrivingToday.filter((entry) => entry.status === 'in-house' || entry.status === 'checked-out').length,
        departuresDue: departures.length,
        departed: leavingToday.filter((entry) => entry.status === 'checked-out').length,
        inHouse: hotel.reservations.filter((entry) => entry.status === 'in-house').length,
        roomsReady: hotel.rooms.filter(isReady).length,
      },
      rooms: { total: hotel.rooms.length, occupied, outOfOrder, occupancy: occupied / Math.max(1, hotel.rooms.length - outOfOrder) },
      source: { name: pms?.name ?? 'Property management system', importedAt: pms?.lastSuccessAt ?? world.anchor },
    }
  })
}

/** Reservations that touch a period: the booking chart and the reservations list. */
export function listHotelReservations(unitId: string, filter: { from?: Date; to?: Date; statuses?: HotelReservationStatus[] } = {}): Promise<HotelReservationView[]> {
  return read((world) => {
    const hotel = hotelOf(world, unitId)
    const owed = balances(hotel)
    return hotel.reservations
      .filter((entry) => (!filter.from || entry.departure >= startOfDay(filter.from)) && (!filter.to || entry.arrival <= filter.to) && (!filter.statuses || filter.statuses.includes(entry.status)))
      .sort((a, b) => a.arrival.getTime() - b.arrival.getTime() || a.guestName.localeCompare(b.guestName))
      .map((entry) => toReservationView(hotel, entry, owed.get(entry.id) ?? 0))
  })
}

/** The guest bill: charges, payments and what is still owed. */
export function getGuestBill(reservationId: string): Promise<GuestBillView> {
  return read((world) => billOf(world, reservationId))
}

function billOf(world: DemoWorld, reservationId: string): GuestBillView {
  const { hotel, reservation } = reservationOf(world, reservationId)
  const lines = hotel.folioLines.filter((line) => line.reservationId === reservationId).sort((a, b) => a.date.getTime() - b.date.getTime())
  const payments = hotel.payments.filter((payment) => payment.reservationId === reservationId).sort((a, b) => a.at.getTime() - b.at.getTime())
  const charges = round2(sumOf(lines, (line) => line.amount))
  const paid = round2(sumOf(payments, (payment) => payment.amount))
  return {
    reservation: toReservationView(hotel, reservation, charges - paid),
    lines: lines.map(({ id, date, department, description, amount }) => ({ id, date, department, description, amount })),
    payments: payments.map(({ id, at, method, amount, kind }) => ({ id, at, method, amount, kind })),
    charges,
    paid,
    balance: round2(charges - paid),
  }
}

/** The room rack: every room, its status and who is in it. */
export function listRooms(unitId: string): Promise<RoomView[]> {
  return read((world) => {
    const hotel = hotelOf(world, unitId)
    return hotel.rooms.map((room) => {
      const guest = hotel.reservations.find((entry) => entry.roomId === room.id && entry.status === 'in-house')
      const next = hotel.reservations.find((entry) => entry.roomId === room.id && isExpected(entry) && sameDay(entry.arrival, world.today))
      return {
        id: room.id,
        number: room.number,
        floor: room.floor,
        typeId: room.typeId,
        typeName: hotel.roomTypes.find((type) => type.id === room.typeId)?.name ?? 'Room',
        status: room.status,
        outOfOrder: room.outOfOrder ? { ...room.outOfOrder } : undefined,
        guest: guest ? { reservationId: guest.id, guestName: guest.guestName, departure: guest.departure } : undefined,
        arrivingToday: next ? { reservationId: next.id, guestName: next.guestName, eta: next.eta } : undefined,
      }
    })
  })
}

/** Today's rooms to clean. Pass the signed-in user to mark their own. */
export function listHousekeepingTasks(unitId: string, options: { userId?: string } = {}): Promise<HousekeepingTaskView[]> {
  return read((world) => {
    const hotel = hotelOf(world, unitId)
    return hotel.housekeeping
      .filter((task) => sameDay(task.date, world.today))
      .map((task) => toTaskView(world, hotel, task, options.userId))
      .sort((a, b) => Number(b.priority) - Number(a.priority) || a.roomNumber.localeCompare(b.roomNumber))
  })
}

/** What housekeeping recorded against what the room standards allow, by floor and item. */
export function getRoomConsumption(unitId: string): Promise<RoomConsumptionView[]> {
  return read((world) => {
    hotelOf(world, unitId)
    const names = new Map(world.stockItems.filter((item) => item.unitId === unitId).map((item) => [item.key, item.name]))
    return roomConsumption(world, unitId).map((row) => ({ ...row, itemName: names.get(row.itemKey) ?? row.itemKey }))
  })
}

/** What a new reservation can choose from. */
export function getHotelBookingOptions(unitId: string): Promise<HotelBookingOptionsView> {
  return read((world) => {
    const hotel = hotelOf(world, unitId)
    return {
      roomTypes: hotel.roomTypes.map(({ id, name, capacity, rate }) => ({ id, name, capacity, rate })),
      ratePlans: hotel.ratePlans.map((plan) => ({ ...plan })),
      channels: [...hotel.channels],
    }
  })
}

/* ------------------------------------------------------------------ */
/* Demo actions (spec 7.5)                                              */
/* ------------------------------------------------------------------ */

export interface NewHotelReservation {
  unitId: string
  guestName: string
  email?: string
  phone?: string
  adults: number
  children?: number
  roomTypeId: string
  arrival: Date
  departure: Date
  ratePlanId: string
  channel?: string
  requests?: string
  /** Who takes the booking. */
  by: string
}

/** Creates a reservation and holds a room of the chosen type for it. */
export function createHotelReservation(input: NewHotelReservation): Promise<HotelReservationView> {
  return write((world, { now }) => {
    const unit = unitOf(world, input.unitId)
    const hotel = hotelOf(world, input.unitId)
    const arrival = startOfDay(input.arrival)
    const departure = startOfDay(input.departure)
    const type = found(hotel.roomTypes.find((entry) => entry.id === input.roomTypeId), 'The room type')
    const plan = found(hotel.ratePlans.find((entry) => entry.id === input.ratePlanId), 'The rate plan')
    const guestName = input.guestName.trim()
    const children = input.children ?? 0
    if (!guestName) throw new ActionError('Enter the name of the guest.')
    if (departure <= arrival) throw new ActionError('The departure must be after the arrival.')
    if (arrival < world.today) throw new ActionError('The arrival cannot be in the past.')
    if (input.adults < 1) throw new ActionError('A reservation needs at least one adult.')
    if (input.adults + children > type.capacity) throw new ActionError(`A ${type.name} sleeps ${type.capacity}.`)

    const room = hotel.rooms.find((entry) => entry.typeId === type.id && entry.status !== 'out-of-order' && isRoomFree(hotel, entry.id, arrival, departure))
    if (!room) throw new ActionError(`No ${type.name} is free from ${formatDate(arrival)} to ${formatDate(departure)}.`)

    let person = world.people.find((entry) => entry.companyId === unit.companyId && entry.name.toLowerCase() === guestName.toLowerCase() && (!input.email || entry.email.toLowerCase() === input.email.toLowerCase()))
    if (!person) {
      person = {
        id: nextId(world, 'per'),
        companyId: unit.companyId,
        unitId: unit.id,
        name: guestName,
        email: input.email ?? '',
        phone: input.phone ?? '',
        city: '',
        country: '',
        since: now,
        visits: 0,
        lastVisitAt: now,
        totalSpend: 0,
        vip: false,
        birthMonth: 1,
        consent: { email: false, sms: false },
        tags: [],
      }
      world.people.push(person)
    }

    const last = Math.max(0, ...hotel.reservations.map((entry) => Number(entry.code.split('-').pop()) || 0))
    const reservation: HotelReservation = {
      id: nextId(world, 'hres'),
      code: `${unit.code}-${last + 1}`,
      unitId: unit.id,
      personId: person.id,
      guestName,
      adults: input.adults,
      children,
      roomTypeId: type.id,
      roomId: room.id,
      arrival,
      departure,
      ratePlanId: plan.id,
      rate: round2(type.rate * (1 + plan.adjustPct / 100)),
      channel: input.channel ?? hotel.channels[0] ?? 'Direct',
      status: 'confirmed',
      createdAt: now,
      eta: new Date(arrival.getFullYear(), arrival.getMonth(), arrival.getDate(), 15, 0),
      requests: input.requests?.trim() || undefined,
      history: [{ status: 'confirmed', at: now, by: input.by }],
    }
    hotel.reservations.push(reservation)
    return toReservationView(hotel, reservation, 0)
  })
}

/** Checks a guest in: the reservation becomes in-house and the room occupied. */
export function checkInGuest(reservationId: string, options: { by: string; roomId?: string }): Promise<HotelReservationView> {
  return write((world, { now }) => {
    const { hotel, reservation } = reservationOf(world, reservationId)
    if (reservation.status === 'in-house') throw new ActionError(`${reservation.guestName} is already checked in.`)
    if (!isExpected(reservation)) throw new ActionError(`This reservation is ${reservation.status.replace('-', ' ')} and cannot be checked in.`)
    if (reservation.arrival > world.today) throw new ActionError(`This reservation arrives on ${formatDate(reservation.arrival)}.`)

    const wanted = options.roomId ?? reservation.roomId
    const room = wanted
      ? found(hotel.rooms.find((entry) => entry.id === wanted), 'The room')
      : hotel.rooms.find((entry) => entry.typeId === reservation.roomTypeId && isReady(entry) && isRoomFree(hotel, entry.id, reservation.arrival, reservation.departure, reservation.id))
    if (!room) throw new ActionError('No room of this type is ready yet.')
    if (!isReady(room)) throw new ActionError(`Room ${room.number} is not ready: it is ${room.status.replace(/-/g, ' ')}.`)
    if (!isRoomFree(hotel, room.id, world.today, reservation.departure, reservation.id)) throw new ActionError(`Room ${room.number} is held for another guest.`)

    reservation.roomId = room.id
    reservation.status = 'in-house'
    reservation.checkedInAt = now
    reservation.history.push({ status: 'in-house', at: now, by: options.by, note: `Room ${room.number}` })
    room.status = 'occupied'
    return toReservationView(hotel, reservation, balanceOf(hotel, reservation.id))
  })
}

/** Adds a charge to the guest bill. */
export function addBillCharge(reservationId: string, charge: { department: FolioDepartment; description: string; amount: number; by: string }): Promise<GuestBillView> {
  return write((world, { now }) => {
    const { hotel, reservation } = reservationOf(world, reservationId)
    if (reservation.status !== 'in-house') throw new ActionError('Charges can be added only while the guest is in the house.')
    if (!(charge.amount > 0)) throw new ActionError('Enter an amount above zero.')
    if (!charge.description.trim()) throw new ActionError('Describe the charge.')
    hotel.folioLines.push({ id: nextId(world, 'fl'), reservationId, date: now, department: charge.department, description: charge.description.trim(), amount: round2(charge.amount) })
    return billOf(world, reservationId)
  })
}

/**
 * Records a payment on the guest bill. A plain entry on sample data: nothing is
 * charged to a card and no receipt is issued (spec 1).
 */
export function recordBillPayment(reservationId: string, payment: { method: 'card' | 'cash' | 'bank transfer'; amount: number; by: string }): Promise<GuestBillView> {
  return write((world, { now }) => {
    const { hotel, reservation } = reservationOf(world, reservationId)
    if (reservation.status === 'cancelled' || reservation.status === 'no-show') throw new ActionError('This reservation is closed.')
    if (!(payment.amount > 0)) throw new ActionError('Enter an amount above zero.')
    hotel.payments.push({ id: nextId(world, 'pay'), reservationId, at: now, method: payment.method, amount: round2(payment.amount), kind: reservation.status === 'in-house' || reservation.status === 'checked-out' ? 'payment' : 'deposit' })
    return billOf(world, reservationId)
  })
}

/** Checks a guest out: the room becomes dirty and housekeeping gets a departure clean for it. */
export function checkOutGuest(reservationId: string, options: { by: string }): Promise<{ reservation: HotelReservationView; housekeepingTaskId: string }> {
  return write((world, { now }) => {
    const { hotel, reservation } = reservationOf(world, reservationId)
    if (reservation.status !== 'in-house') throw new ActionError(`${reservation.guestName} is not in the house.`)
    const balance = balanceOf(hotel, reservation.id)
    if (balance > 0.004) throw new ActionError(`The bill has an open balance of ${formatMoney(balance)}. Record the payment before check-out.`)
    const room = found(hotel.rooms.find((entry) => entry.id === reservation.roomId), 'The room')

    reservation.status = 'checked-out'
    reservation.checkedOutAt = now
    reservation.history.push({ status: 'checked-out', at: now, by: options.by })
    room.status = 'dirty'

    const person = world.people.find((entry) => entry.id === reservation.personId)
    if (person) {
      person.visits += 1
      person.lastVisitAt = now
      person.totalSpend = round2(person.totalSpend + sumOf(hotel.folioLines.filter((line) => line.reservationId === reservation.id), (line) => line.amount))
    }

    // The demo housekeeper gets the room, so the next step of the walkthrough always has an owner.
    const housekeeping = world.employees.filter((employee) => employee.unitId === hotel.unitId && employee.department === 'Housekeeping')
    const attendant = housekeeping.find((employee) => employee.userId) ?? housekeeping.find((employee) => employee.jobTitle === 'Room attendant')
    const task: HousekeepingTask = {
      id: nextId(world, 'hk'),
      unitId: hotel.unitId,
      roomId: room.id,
      date: world.today,
      type: 'checkout',
      status: 'pending',
      assigneeId: attendant?.id,
      // Someone else is due into this room today.
      priority: hotel.reservations.some((entry) => entry.roomId === room.id && isExpected(entry) && sameDay(entry.arrival, world.today)),
      reservationId: reservation.id,
    }
    hotel.housekeeping.push(task)
    return { reservation: toReservationView(hotel, reservation, balance), housekeepingTaskId: task.id }
  })
}

/**
 * The housekeeper finishes a room: the checklist is done and the consumables
 * are recorded. The room becomes clean and inspected, and what was used counts
 * against the room standard.
 */
export function completeHousekeepingTask(taskId: string, record: { by: string; consumables: Record<string, number>; checked?: string[]; issue?: string }): Promise<HousekeepingTaskView> {
  return write((world, { now }) => {
    const hotel = found(Object.values(world.hotels).find((entry) => entry.housekeeping.some((task) => task.id === taskId)), 'The housekeeping task')
    const task = found(hotel.housekeeping.find((entry) => entry.id === taskId), 'The housekeeping task')
    if (task.status === 'done' || task.status === 'inspected') throw new ActionError('This room has already been completed.')
    const room = found(hotel.rooms.find((entry) => entry.id === task.roomId), 'The room')
    const unit = unitOf(world, hotel.unitId)

    const consumables: Record<string, number> = {}
    for (const [itemKey, qty] of Object.entries(record.consumables)) if (qty > 0) consumables[itemKey] = qty
    task.status = 'inspected'
    task.startedAt ??= now
    task.completedAt = now
    task.inspectedAt = now
    task.consumables = consumables
    task.issue = record.issue?.trim() || undefined
    // A stayover clean leaves the guest in the room; a room that is out of order stays so.
    if (room.status === 'dirty' || room.status === 'clean') room.status = 'inspected'

    // What was used leaves the housekeeping store.
    const store = world.stockLocations.find((location) => location.unitId === unit.id && location.id.endsWith('-housekeeping'))
    for (const [itemKey, qty] of Object.entries(consumables)) {
      const item = world.stockItems.find((entry) => entry.unitId === unit.id && entry.key === itemKey)
      if (!item || !store || item.balances[store.id] === undefined) continue
      item.balances[store.id] = Math.max(0, round2(item.balances[store.id] - qty))
      world.stockMovements.push({ id: nextId(world, 'mov'), unitId: unit.id, itemId: item.id, locationId: store.id, at: now, type: 'issue', qty: -qty, reference: `Room ${room.number}`, by: record.by })
    }

    const view = toTaskView(world, hotel, task)
    if (view.checklist) {
      const done = new Set(record.checked ?? view.checklist.items.map((item) => item.id))
      world.checklistRuns.push({
        id: nextId(world, 'run'),
        unitId: unit.id,
        templateId: view.checklist.templateId,
        date: world.today,
        status: 'completed',
        assigneeId: task.assigneeId,
        completedAt: now,
        answers: Object.fromEntries(view.checklist.items.map((item) => [item.id, { done: done.has(item.id) }])),
      })
    }
    return view
  })
}
