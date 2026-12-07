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
  /** The next reservation that holds the room, today or later. */
  nextArrival?: { reservationId: string; guestName: string; arrival: Date }
}

export interface FrontDeskView {
  date: Date
  /** Expected today and not yet in. */
  arrivals: HotelReservationView[]
  /** Everyone in the house, by room. */
  inHouse: HotelReservationView[]
  /** In the house and due out today. */
  departures: HotelReservationView[]
  counts: { arrivalsDue: number; arrived: number; departuresDue: number; departed: number; inHouse: number; roomsReady: number }
  rooms: { total: number; occupied: number; outOfOrder: number; occupancy: number }
  /** The reservations come from the property management system import. */
  source: { name: string; importedAt: Date }
}

export type BillNumber = 1 | 2
export type PaymentMethod = 'card' | 'cash' | 'bank transfer'

export interface GuestBillView {
  reservation: HotelReservationView
  lines: { id: string; date: Date; department: FolioDepartment; description: string; amount: number; bill: BillNumber }[]
  payments: { id: string; at: Date; method: PaymentMethod; amount: number; kind: 'deposit' | 'payment'; bill: BillNumber }[]
  charges: number
  paid: number
  balance: number
  /** One entry while the bill is whole, two once it has been split. */
  bills: { bill: BillNumber; label: string; charges: number; paid: number; balance: number }[]
  byDepartment: { department: FolioDepartment; amount: number }[]
  /** Who issues the bill, for the preview. */
  property: { name: string; company: string; address: string; city: string }
}

export interface RoomChoiceView {
  id: string
  number: string
  floor: number
  status: RoomStatus
  /** Clean or inspected: a guest can go in now. */
  ready: boolean
  /** The room the reservation holds. */
  held: boolean
}

export interface HousekeepingStaffView {
  id: string
  name: string
  jobTitle: string
  /** Rooms still to clean today. */
  open: number
  /** Rooms finished today. */
  finished: number
}

export interface LostFoundView {
  id: string
  description: string
  foundAt: Date
  roomNumber?: string
  finder: string
  storage: string
  status: 'stored' | 'returned' | 'disposed'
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
  assigneeId?: string
  assigneeName?: string
  /** Assigned to the user the list was asked for. */
  mine: boolean
  startedAt?: Date
  completedAt?: Date
  /** The guest staying in the room, for a stayover clean. */
  guestName?: string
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
    assigneeId: assignee?.id,
    assigneeName: assignee?.name,
    mine: userId !== undefined && assignee?.userId === userId,
    startedAt: task.startedAt,
    completedAt: task.completedAt,
    guestName: task.type === 'stayover' ? hotel.reservations.find((entry) => entry.roomId === room.id && entry.status === 'in-house')?.guestName : undefined,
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
    const roomNumber = new Map(hotel.rooms.map((room) => [room.id, room.number]))
    const inHouse = hotel.reservations
      .filter((entry) => entry.status === 'in-house')
      .sort((a, b) => (roomNumber.get(a.roomId ?? '') ?? '').localeCompare(roomNumber.get(b.roomId ?? '') ?? ''))
    return {
      date: today,
      arrivals: arrivals.map(view),
      inHouse: inHouse.map(view),
      departures: departures.map(view),
      counts: {
        arrivalsDue: arrivals.length,
        arrived: arrivingToday.filter((entry) => entry.status === 'in-house' || entry.status === 'checked-out').length,
        departuresDue: departures.length,
        departed: leavingToday.filter((entry) => entry.status === 'checked-out').length,
        inHouse: inHouse.length,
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

const BILL_LABELS: Record<BillNumber, string> = { 1: 'Bill A', 2: 'Bill B' }

function billOf(world: DemoWorld, reservationId: string): GuestBillView {
  const { hotel, reservation } = reservationOf(world, reservationId)
  const unit = unitOf(world, hotel.unitId)
  const lines = hotel.folioLines.filter((line) => line.reservationId === reservationId).sort((a, b) => a.date.getTime() - b.date.getTime())
  const payments = hotel.payments.filter((payment) => payment.reservationId === reservationId).sort((a, b) => a.at.getTime() - b.at.getTime())
  const charges = round2(sumOf(lines, (line) => line.amount))
  const paid = round2(sumOf(payments, (payment) => payment.amount))
  const split = lines.some((line) => line.bill === 2) || payments.some((payment) => payment.bill === 2)
  const bills = (split ? ([1, 2] as const) : ([1] as const)).map((bill) => {
    const billCharges = round2(sumOf(lines.filter((line) => (line.bill ?? 1) === bill), (line) => line.amount))
    const billPaid = round2(sumOf(payments.filter((payment) => (payment.bill ?? 1) === bill), (payment) => payment.amount))
    return { bill, label: BILL_LABELS[bill], charges: billCharges, paid: billPaid, balance: round2(billCharges - billPaid) }
  })
  const departments = new Map<FolioDepartment, number>()
  for (const line of lines) departments.set(line.department, (departments.get(line.department) ?? 0) + line.amount)
  return {
    reservation: toReservationView(hotel, reservation, charges - paid),
    lines: lines.map(({ id, date, department, description, amount, bill }) => ({ id, date, department, description, amount, bill: bill ?? 1 })),
    payments: payments.map(({ id, at, method, amount, kind, bill }) => ({ id, at, method, amount, kind, bill: bill ?? 1 })),
    charges,
    paid,
    balance: round2(charges - paid),
    bills,
    byDepartment: [...departments].map(([department, amount]) => ({ department, amount: round2(amount) })).sort((a, b) => b.amount - a.amount),
    property: { name: unit.name, company: world.companies.find((company) => company.id === unit.companyId)?.name ?? unit.name, address: unit.address, city: unit.city },
  }
}

function toRoomView(world: DemoWorld, hotel: HotelData, room: Room): RoomView {
  const guest = hotel.reservations.find((entry) => entry.roomId === room.id && entry.status === 'in-house')
  const expected = hotel.reservations.filter((entry) => entry.roomId === room.id && isExpected(entry) && entry.arrival >= world.today).sort((a, b) => a.arrival.getTime() - b.arrival.getTime())
  const next = expected[0]
  return {
    id: room.id,
    number: room.number,
    floor: room.floor,
    typeId: room.typeId,
    typeName: hotel.roomTypes.find((type) => type.id === room.typeId)?.name ?? 'Room',
    status: room.status,
    outOfOrder: room.outOfOrder ? { ...room.outOfOrder } : undefined,
    guest: guest ? { reservationId: guest.id, guestName: guest.guestName, departure: guest.departure } : undefined,
    arrivingToday: next && sameDay(next.arrival, world.today) ? { reservationId: next.id, guestName: next.guestName, eta: next.eta } : undefined,
    nextArrival: next ? { reservationId: next.id, guestName: next.guestName, arrival: next.arrival } : undefined,
  }
}

/** The room rack: every room, its status and who is in it. */
export function listRooms(unitId: string): Promise<RoomView[]> {
  return read((world) => {
    const hotel = hotelOf(world, unitId)
    return hotel.rooms.map((room) => toRoomView(world, hotel, room))
  })
}

export interface RoomDetailView extends RoomView {
  /** Maintenance on the room, newest first. */
  workOrders: { id: string; number: string; title: string; status: 'open' | 'in-progress' | 'waiting-parts' | 'done'; priority: 'low' | 'normal' | 'high' | 'urgent'; reportedAt: Date; dueAt: Date; overdue: boolean }[]
  /** The latest cleans with what they used against the standard, newest first. */
  cleans: { id: string; date: Date; type: 'checkout' | 'stayover'; status: HousekeepingTaskView['status']; attendant?: string; used: number; standard: number; items: { itemKey: string; name: string; used: number; standard: number }[] }[]
  /** Recent and coming stays, newest first. */
  stays: { reservationId: string; code: string; guestName: string; arrival: Date; departure: Date; status: HotelReservationStatus }[]
  lostProperty: LostFoundView[]
}

/** One room with its maintenance, cleaning and stay history. */
export function getRoom(roomId: string): Promise<RoomDetailView> {
  return read((world, { asOf }) => {
    const { hotel, room } = roomOf(world, roomId)
    const names = new Map(world.stockItems.filter((item) => item.unitId === hotel.unitId).map((item) => [item.key, item.name]))
    const standards = new Map(hotel.standards.filter((entry) => entry.roomTypeId === room.typeId).map((entry) => [entry.taskType, entry.items]))
    const cleans = hotel.housekeeping
      .filter((task) => task.roomId === room.id && task.consumables)
      .sort((a, b) => (b.completedAt ?? b.date).getTime() - (a.completedAt ?? a.date).getTime())
      .slice(0, 8)
      .map((task) => {
        const allowed = standards.get(task.type) ?? {}
        const used = task.consumables ?? {}
        const items = [...new Set([...Object.keys(allowed), ...Object.keys(used)])].map((itemKey) => ({ itemKey, name: names.get(itemKey) ?? itemKey, used: used[itemKey] ?? 0, standard: allowed[itemKey] ?? 0 }))
        return {
          id: task.id,
          date: task.completedAt ?? task.date,
          type: task.type,
          status: task.status,
          attendant: task.assigneeId ? world.employees.find((employee) => employee.id === task.assigneeId)?.name : undefined,
          used: sumOf(items, (item) => item.used),
          standard: sumOf(items, (item) => item.standard),
          items,
        }
      })
    const stays = hotel.reservations
      .filter((entry) => entry.roomId === room.id && entry.status !== 'cancelled' && entry.status !== 'no-show')
      .sort((a, b) => b.arrival.getTime() - a.arrival.getTime())
      .filter((entry) => entry.arrival.getTime() <= world.today.getTime() + 14 * 86_400_000)
      .slice(0, 8)
      .map((entry) => ({ reservationId: entry.id, code: entry.code, guestName: entry.guestName, arrival: entry.arrival, departure: entry.departure, status: entry.status }))
    return {
      ...toRoomView(world, hotel, room),
      workOrders: world.workOrders
        .filter((order) => order.roomId === room.id)
        .sort((a, b) => b.reportedAt.getTime() - a.reportedAt.getTime())
        .map((order) => ({ id: order.id, number: order.number, title: order.title, status: order.status, priority: order.priority, reportedAt: order.reportedAt, dueAt: order.dueAt, overdue: order.status !== 'done' && order.dueAt < asOf })),
      cleans,
      stays,
      lostProperty: hotel.lostFound
        .filter((item) => item.roomId === room.id)
        .map((item) => ({ id: item.id, description: item.description, foundAt: item.foundAt, roomNumber: room.number, finder: item.finder, storage: item.storage, status: item.status })),
    }
  })
}

/** One reservation, for a deep link from the front desk or a notification. */
export function getHotelReservation(reservationId: string): Promise<HotelReservationView> {
  return read((world) => {
    const { hotel, reservation } = reservationOf(world, reservationId)
    return toReservationView(hotel, reservation, balanceOf(hotel, reservation.id))
  })
}

/** The rooms a reservation can be given: its room type, free for the whole stay. Ready rooms first. */
export function listRoomChoices(reservationId: string): Promise<RoomChoiceView[]> {
  return read((world) => {
    const { hotel, reservation } = reservationOf(world, reservationId)
    const from = reservation.status === 'in-house' ? world.today : reservation.arrival
    return hotel.rooms
      .filter((room) => room.typeId === reservation.roomTypeId && room.status !== 'out-of-order' && (room.id === reservation.roomId || isRoomFree(hotel, room.id, from, reservation.departure, reservation.id)))
      .map((room) => ({ id: room.id, number: room.number, floor: room.floor, status: room.status, ready: isReady(room), held: room.id === reservation.roomId }))
      .sort((a, b) => Number(b.held) - Number(a.held) || Number(b.ready) - Number(a.ready) || a.number.localeCompare(b.number))
  })
}

/** The room attendants and supervisors who can be given a room, with today's load. */
export function listHousekeepingStaff(unitId: string): Promise<HousekeepingStaffView[]> {
  return read((world) => {
    const hotel = hotelOf(world, unitId)
    const today = hotel.housekeeping.filter((task) => sameDay(task.date, world.today))
    return world.employees
      .filter((employee) => employee.unitId === unitId && employee.department === 'Housekeeping' && /attendant|supervisor/i.test(employee.jobTitle) && !/laundry/i.test(employee.jobTitle))
      .map((employee) => {
        const own = today.filter((task) => task.assigneeId === employee.id)
        const open = own.filter((task) => task.status === 'pending' || task.status === 'in-progress').length
        return { id: employee.id, name: employee.name, jobTitle: employee.jobTitle, open, finished: own.length - open }
      })
      .sort((a, b) => a.jobTitle.localeCompare(b.jobTitle) || a.name.localeCompare(b.name))
  })
}

/** Lost property, newest first. */
export function listLostFound(unitId: string): Promise<LostFoundView[]> {
  return read((world) => {
    const hotel = hotelOf(world, unitId)
    const numbers = new Map(hotel.rooms.map((room) => [room.id, room.number]))
    return hotel.lostFound
      .map((item) => ({ id: item.id, description: item.description, foundAt: item.foundAt, roomNumber: item.roomId ? numbers.get(item.roomId) : undefined, finder: item.finder, storage: item.storage, status: item.status }))
      .sort((a, b) => b.foundAt.getTime() - a.foundAt.getTime())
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
export function checkInGuest(reservationId: string, options: { by: string; roomId?: string; note?: string }): Promise<HotelReservationView> {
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
    const note = options.note?.trim()
    reservation.history.push({ status: 'in-house', at: now, by: options.by, note: note ? `Room ${room.number}. ${note}` : `Room ${room.number}` })
    room.status = 'occupied'
    return toReservationView(hotel, reservation, balanceOf(hotel, reservation.id))
  })
}

/** Confirms a booked reservation, cancels it, or marks a guest who never came as a no-show. The room is released. */
export function setHotelReservationStatus(reservationId: string, status: 'confirmed' | 'cancelled' | 'no-show', options: { by: string; note?: string }): Promise<HotelReservationView> {
  return write((world, { now }) => {
    const { hotel, reservation } = reservationOf(world, reservationId)
    if (!isExpected(reservation)) throw new ActionError(`This reservation is ${reservation.status.replace('-', ' ')} and cannot be changed.`)
    if (reservation.status === status) throw new ActionError(`This reservation is already ${status}.`)
    if (status === 'no-show' && reservation.arrival > world.today) throw new ActionError('A guest can be marked as a no-show from the day of arrival.')
    reservation.status = status
    reservation.history.push({ status, at: now, by: options.by, note: options.note?.trim() || undefined })
    return toReservationView(hotel, reservation, balanceOf(hotel, reservation.id))
  })
}

/** A departure clean for a room, for today. */
function departureClean(world: DemoWorld, hotel: HotelData, room: Room, assigneeId: string | undefined, reservationId?: string): HousekeepingTask {
  const task: HousekeepingTask = {
    id: nextId(world, 'hk'),
    unitId: hotel.unitId,
    roomId: room.id,
    date: world.today,
    type: 'checkout',
    status: 'pending',
    assigneeId,
    // Someone else is due into this room today.
    priority: hotel.reservations.some((entry) => entry.roomId === room.id && isExpected(entry) && sameDay(entry.arrival, world.today)),
    reservationId,
  }
  hotel.housekeeping.push(task)
  return task
}

/** The demo housekeeper gets the room, so the next step of the walkthrough always has an owner. */
function demoAttendant(world: DemoWorld, hotel: HotelData) {
  const housekeeping = world.employees.filter((employee) => employee.unitId === hotel.unitId && employee.department === 'Housekeeping')
  return housekeeping.find((employee) => employee.userId) ?? housekeeping.find((employee) => employee.jobTitle === 'Room attendant')
}

/**
 * Moves a reservation to another room of its type. A guest who is already in
 * the house leaves a room to clean behind.
 */
export function changeReservationRoom(reservationId: string, roomId: string, options: { by: string }): Promise<HotelReservationView> {
  return write((world, { now }) => {
    const { hotel, reservation } = reservationOf(world, reservationId)
    if (!holdsRoom(reservation)) throw new ActionError(`This reservation is ${reservation.status.replace('-', ' ')}: its room cannot be changed.`)
    const room = found(hotel.rooms.find((entry) => entry.id === roomId), 'The room')
    if (room.id === reservation.roomId) throw new ActionError(`The reservation already holds room ${room.number}.`)
    if (room.status === 'out-of-order') throw new ActionError(`Room ${room.number} is out of order.`)
    const inHouse = reservation.status === 'in-house'
    if (!isRoomFree(hotel, room.id, inHouse ? world.today : reservation.arrival, reservation.departure, reservation.id)) throw new ActionError(`Room ${room.number} is held for another guest on these nights.`)
    if (inHouse && !isReady(room)) throw new ActionError(`Room ${room.number} is not ready: it is ${room.status.replace(/-/g, ' ')}.`)

    const previous = reservation.roomId ? hotel.rooms.find((entry) => entry.id === reservation.roomId) : undefined
    reservation.roomId = room.id
    reservation.roomTypeId = room.typeId
    if (inHouse) {
      room.status = 'occupied'
      if (previous) {
        previous.status = 'dirty'
        departureClean(world, hotel, previous, demoAttendant(world, hotel)?.id, reservation.id)
      }
    }
    reservation.history.push({ status: reservation.status, at: now, by: options.by, note: previous ? `Moved from room ${previous.number} to room ${room.number}` : `Room ${room.number} assigned` })
    return toReservationView(hotel, reservation, balanceOf(hotel, reservation.id))
  })
}

/** Adds a charge to the guest bill. */
export function addBillCharge(reservationId: string, charge: { department: FolioDepartment; description: string; amount: number; by: string; bill?: BillNumber }): Promise<GuestBillView> {
  return write((world, { now }) => {
    const { hotel, reservation } = reservationOf(world, reservationId)
    if (reservation.status !== 'in-house') throw new ActionError('Charges can be added only while the guest is in the house.')
    if (!(charge.amount > 0)) throw new ActionError('Enter an amount above zero.')
    if (!charge.description.trim()) throw new ActionError('Describe the charge.')
    hotel.folioLines.push({ id: nextId(world, 'fl'), reservationId, date: now, department: charge.department, description: charge.description.trim(), amount: round2(charge.amount), bill: charge.bill === 2 ? 2 : undefined })
    return billOf(world, reservationId)
  })
}

/** Splits a bill: moves charges to the second bill of the stay, or back to the first. */
export function moveBillLines(reservationId: string, lineIds: string[], bill: BillNumber): Promise<GuestBillView> {
  return write((world) => {
    const { hotel, reservation } = reservationOf(world, reservationId)
    if (reservation.status === 'cancelled' || reservation.status === 'no-show') throw new ActionError('This reservation is closed.')
    const wanted = new Set(lineIds)
    const lines = hotel.folioLines.filter((line) => line.reservationId === reservationId && wanted.has(line.id))
    if (lines.length === 0) throw new ActionError('Choose at least one charge to move.')
    for (const line of lines) line.bill = bill === 2 ? 2 : undefined
    return billOf(world, reservationId)
  })
}

/**
 * Records a payment on the guest bill. A plain entry on sample data: nothing is
 * charged to a card and no receipt is issued (spec 1).
 */
export function recordBillPayment(reservationId: string, payment: { method: PaymentMethod; amount: number; by: string; bill?: BillNumber }): Promise<GuestBillView> {
  return write((world, { now }) => {
    const { hotel, reservation } = reservationOf(world, reservationId)
    if (reservation.status === 'cancelled' || reservation.status === 'no-show') throw new ActionError('This reservation is closed.')
    if (!(payment.amount > 0)) throw new ActionError('Enter an amount above zero.')
    hotel.payments.push({
      id: nextId(world, 'pay'),
      reservationId,
      at: now,
      method: payment.method,
      amount: round2(payment.amount),
      kind: reservation.status === 'in-house' || reservation.status === 'checked-out' ? 'payment' : 'deposit',
      bill: payment.bill === 2 ? 2 : undefined,
    })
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

    const task = departureClean(world, hotel, room, demoAttendant(world, hotel)?.id, reservation.id)
    return { reservation: toReservationView(hotel, reservation, balance), housekeepingTaskId: task.id }
  })
}

function taskOf(world: DemoWorld, taskId: string): { hotel: HotelData; task: HousekeepingTask } {
  for (const hotel of Object.values(world.hotels)) {
    const task = hotel.housekeeping.find((entry) => entry.id === taskId)
    if (task) return { hotel, task }
  }
  throw new NotFoundError('The housekeeping task')
}

function roomOf(world: DemoWorld, roomId: string): { hotel: HotelData; room: Room } {
  for (const hotel of Object.values(world.hotels)) {
    const room = hotel.rooms.find((entry) => entry.id === roomId)
    if (room) return { hotel, room }
  }
  throw new NotFoundError('The room')
}

/** The supervisor gives a room to an attendant. */
export function assignHousekeepingTask(taskId: string, employeeId: string): Promise<HousekeepingTaskView> {
  return write((world) => {
    const { hotel, task } = taskOf(world, taskId)
    if (task.status === 'done' || task.status === 'inspected') throw new ActionError('This room has already been cleaned.')
    const employee = found(world.employees.find((entry) => entry.id === employeeId && entry.unitId === hotel.unitId), 'The employee')
    task.assigneeId = employee.id
    return toTaskView(world, hotel, task)
  })
}

/** The attendant starts on a room. */
export function startHousekeepingTask(taskId: string): Promise<HousekeepingTaskView> {
  return write((world, { now }) => {
    const { hotel, task } = taskOf(world, taskId)
    if (task.status !== 'pending') throw new ActionError('This room has already been started.')
    task.status = 'in-progress'
    task.startedAt = now
    return toTaskView(world, hotel, task)
  })
}

/** The supervisor inspects a cleaned room: it can be given to a guest. */
export function inspectHousekeepingTask(taskId: string): Promise<HousekeepingTaskView> {
  return write((world, { now }) => {
    const { hotel, task } = taskOf(world, taskId)
    if (task.status !== 'done') throw new ActionError(task.status === 'inspected' ? 'This room has already been inspected.' : 'The room has not been cleaned yet.')
    const room = found(hotel.rooms.find((entry) => entry.id === task.roomId), 'The room')
    task.status = 'inspected'
    task.inspectedAt = now
    if (room.status === 'dirty' || room.status === 'clean') room.status = 'inspected'
    return toTaskView(world, hotel, task)
  })
}

/** Takes a room out of order. Reservations that held it move to another room of the type where one is free. */
export function setRoomOutOfOrder(roomId: string, options: { reason: string; by: string }): Promise<RoomView> {
  return write((world, { now }) => {
    const { hotel, room } = roomOf(world, roomId)
    const reason = options.reason.trim()
    if (!reason) throw new ActionError('Say why the room is out of order.')
    if (room.status === 'out-of-order') throw new ActionError(`Room ${room.number} is already out of order.`)
    if (room.status === 'occupied') throw new ActionError(`Room ${room.number} is occupied. Move the guest to another room first.`)
    room.status = 'out-of-order'
    room.outOfOrder = { since: now, reason }
    for (const reservation of hotel.reservations) {
      if (reservation.roomId !== room.id || !isExpected(reservation)) continue
      const other = hotel.rooms.find((entry) => entry.typeId === room.typeId && entry.status !== 'out-of-order' && isRoomFree(hotel, entry.id, reservation.arrival, reservation.departure, reservation.id))
      reservation.roomId = other?.id
      reservation.history.push({ status: reservation.status, at: now, by: options.by, note: other ? `Moved to room ${other.number}: room ${room.number} is out of order` : `Room ${room.number} is out of order: no room assigned` })
    }
    // Today's clean of the room is no longer needed.
    hotel.housekeeping = hotel.housekeeping.filter((task) => !(task.roomId === room.id && sameDay(task.date, world.today) && task.status === 'pending'))
    return toRoomView(world, hotel, room)
  })
}

/** Puts a room back in service: it needs a clean before a guest can have it. */
export function returnRoomToService(roomId: string): Promise<RoomView> {
  return write((world) => {
    const { hotel, room } = roomOf(world, roomId)
    if (room.status !== 'out-of-order') throw new ActionError(`Room ${room.number} is in service.`)
    room.status = 'dirty'
    room.outOfOrder = undefined
    departureClean(world, hotel, room, undefined)
    return toRoomView(world, hotel, room)
  })
}

/** Registers something a guest left behind. */
export function registerLostItem(input: { unitId: string; description: string; roomId?: string; storage?: string; by: string }): Promise<LostFoundView> {
  return write((world, { now }) => {
    const hotel = hotelOf(world, input.unitId)
    const description = input.description.trim()
    if (!description) throw new ActionError('Describe what was found.')
    const room = input.roomId ? found(hotel.rooms.find((entry) => entry.id === input.roomId), 'The room') : undefined
    const item = { id: nextId(world, 'lost'), description, foundAt: now, roomId: room?.id, finder: input.by, storage: input.storage?.trim() || 'Housekeeping office', status: 'stored' as const }
    hotel.lostFound.push(item)
    return { id: item.id, description, foundAt: now, roomNumber: room?.number, finder: item.finder, storage: item.storage, status: item.status }
  })
}

/** A lost item goes back to its owner, or is disposed of. */
export function setLostItemStatus(unitId: string, itemId: string, status: 'returned' | 'disposed'): Promise<void> {
  return write((world) => {
    const item = found(hotelOf(world, unitId).lostFound.find((entry) => entry.id === itemId), 'The lost item')
    if (item.status !== 'stored') throw new ActionError(`This item has already been ${item.status}.`)
    item.status = status
  })
}

/**
 * The housekeeper finishes a room: the checklist is done and the consumables
 * are recorded. The room becomes clean and inspected, and what was used counts
 * against the room standard.
 */
export function completeHousekeepingTask(taskId: string, record: { by: string; consumables: Record<string, number>; checked?: string[]; issue?: string }): Promise<HousekeepingTaskView> {
  return write((world, { now }) => {
    const { hotel, task } = taskOf(world, taskId)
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
