import { formatDayMonth, formatTime } from '@/core/format/dates'

import { eventAttendance, eventStockCover, isPromoterFlagged, promoterStats } from '../domain/analysis'
import { eventFigures, perAttendee, type EventFigures, type PerAttendee } from '../domain/events'
import { eventStockForecast } from '../domain/forecast'
import { dayIndexOf, dayTotals } from '../domain/sales'
import { businessToday } from '../generators/gen'
import { nextId } from '../store'
import type {
  ClubEvent,
  ClubEventStatus,
  GuestList,
  GuestListEntry,
  GuestListEntryStatus,
  NightclubData,
  StatusEvent,
  VipPackage,
  VipReservation,
  VipReservationStatus,
} from '../types/industry'
import type { DemoWorld } from '../types/world'
import { ActionError, found, NotFoundError, read, round2, sameDay, sumOf, unitOf, write } from './runtime'
import { salesImportOf, type SalesImportView } from './sales'

const HOUR = 3_600_000

/** When a promoter's no-show rate raises a flag: the rate, over at least so many names on finished nights. */
export { PROMOTER_NO_SHOW_ALERT } from '../domain/analysis'

/* ---------- Views ---------- */

export interface ClubEventView {
  id: string
  name: string
  type: string
  status: ClubEventStatus
  /** The business date: a night that ends on Sunday morning belongs to Saturday. */
  businessDate: Date
  doorsAt: Date
  endsAt: Date
  capacity: number
  expectedAttendance: number
  performers: string[]
  /** Put on outside the weekly rhythm. */
  special: boolean
}

/** One night in the calendar and the list of events. */
export interface EventListItemView extends ClubEventView {
  promoters: { id: string; name: string }[]
  attendance: number
  /** Imported from the ticketing provider. Sales and scans are separate figures. */
  tickets: { sold: number; scanned: number; importedAt?: Date }
  guestList: { registered: number; arrived: number }
  vip: { reserved: number; arrived: number }
  /** Bar sales and ticket revenue of the night, as imported. */
  revenue: number
}

export interface EventFiguresView extends EventFigures, PerAttendee {
  started: boolean
  finished: boolean
}

export interface EventPromoterView {
  id: string
  name: string
  capacity: number
  registered: number
  arrived: number
  noShows: number
  guests: number
  /** Guests through the door times the promoter's rate. An estimate, never a payable amount. */
  estimatedCommission: number
}

export interface EventDetailView {
  /** The venue the event belongs to. */
  unitId: string
  event: ClubEventView
  figures: EventFiguresView
  lists: GuestListView[]
  vip: VipReservationView[]
  promoters: EventPromoterView[]
  /** The stock handed to the bars for the night. null when none was allocated. */
  stock: { status: 'allocated' | 'reconciled' | 'not reconciled'; reconciledAt?: Date; lines: number } | null
  staffing: { shifts: number; people: number; hours: number }
  /** The same kind of night on the other finished dates kept. null when there is none to compare with. */
  similar: { events: number; attendance: number; revenuePerAttendee: number | null; contribution: number } | null
  ticketsImportedAt?: Date
  barImport?: SalesImportView
  calculatedAt: Date
}

export interface GuestListView {
  id: string
  eventId: string
  eventName: string
  businessDate: Date
  name: string
  type: GuestList['type']
  promoterId?: string
  promoterName?: string
  capacity: number
  /** Names on the list, cancellations left out. */
  registered: number
  checkedIn: number
  noShows: number
  /** Checked-in names with their plus-ones. */
  guests: number
  closesAt: Date
  /** Names can still be added: the list has not closed and the night is not over. */
  open: boolean
}

export interface GuestListProgressView {
  id: string
  name: string
  type: GuestList['type']
  promoterName?: string
  /** Names on the list, cancellations left out. */
  registered: number
  checkedIn: number
}

export interface StockCoverView {
  itemId: string
  name: string
  unit: string
  onHand: number
  /** Forecast use up to and including the next Saturday. An estimate. */
  need: number
  /** On hand as a share of the forecast. Below 1 means it runs out. */
  cover: number
}

export interface TonightView {
  /** null when nothing is on during the current business day. */
  event: ClubEventView | null
  /** Guests through the door so far: ticket scans, guest-list arrivals with their plus-ones, and VIP parties. */
  attendance: number
  capacity: number
  guestList: {
    registered: number
    checkedIn: number
    /** Checked-in names with their plus-ones. */
    guests: number
    /** Checked-in names as a share of the names registered. */
    progress: number
  }
  tickets: { sold: number; scanned: number; importedAt?: Date }
  vip: { tables: number; reserved: number; arrived: number }
  lists: GuestListProgressView[]
  /** Guests through the door by hour of the night, from the doors hour. */
  byHour: { hour: number; tickets: number; lists: number }[]
  /** Bar stock against what the events up to the next Saturday are forecast to pour. */
  stock: { tonight: boolean; until: Date; horizon: string; rows: StockCoverView[] } | null
  /** What the bars have sold tonight, as the POS import has delivered it. */
  bar: { revenue: number; transactions: number; import?: SalesImportView } | null
  calculatedAt: Date
}

export interface GuestListEntryView {
  id: string
  eventId: string
  listId: string
  listName: string
  listType: GuestList['type']
  name: string
  plusOnes: number
  promoterName?: string
  status: GuestListEntryStatus
  addedAt: Date
  checkedInAt?: Date
  checkedInBy?: string
}

export interface DoorCheckInView {
  /** 'duplicate' means the guest was already in: nothing changed and the door sees a warning. */
  outcome: 'checked-in' | 'duplicate'
  warning?: string
  entry: GuestListEntryView
}

export interface PromoterView {
  id: string
  name: string
  email: string
  phone: string
  since: Date
  /** EUR per guest who arrives. Metadata of the agreement, used for estimates only. */
  commissionPerArrival: number
  /** Finished nights the promoter worked. */
  events: number
  upcoming: number
  /** Names on their lists on finished nights, cancellations left out. */
  registrations: number
  arrivals: number
  guests: number
  noShows: number
  noShowRate: number | null
  conversion: number | null
  /** An estimate, never a payable amount: payouts belong to accounting. */
  estimatedCommission: number
  /** Their no-show rate is at or above the alert threshold. */
  flagged: boolean
}

export interface PromoterNightView {
  eventId: string
  eventName: string
  businessDate: Date
  status: ClubEventStatus
  listId?: string
  capacity: number
  registered: number
  arrived: number
  noShows: number
  guests: number
}

export interface PromoterDetailView extends PromoterView {
  /** Assigned nights, the coming ones first. */
  nights: PromoterNightView[]
}

/** What a promoter sees of the venue: their own events, lists and figures, nothing of anyone else's (nightclub PRD 8.3). */
export interface PromoterPortalView {
  promoter: { id: string; name: string; commissionPerArrival: number }
  performance: { registrations: number; arrivals: number; guests: number; noShowRate: number | null; conversion: number | null; estimatedCommission: number }
  /** Assigned events, the coming ones first, each with the promoter's own list. */
  events: { event: ClubEventView; list: GuestListView | null }[]
  lists: GuestListView[]
}

export type VipTableStatusView = 'free' | 'held' | 'confirmed' | 'arrived' | 'completed' | 'no-show'

export interface VipPackageView {
  id: string
  name: string
  /** A reference figure only: nothing is charged or collected here. */
  minimumSpend: number
  includes: string
  guests: number
}

export interface VipTableView {
  id: string
  areaId: string
  areaName: string
  label: string
  seats: number
  shape: 'round' | 'square' | 'rect'
  x: number
  y: number
  status: VipTableStatusView
  reservationId?: string
  guestName?: string
  /** Packages the table seats enough guests for. */
  packages: string[]
}

export interface VipReservationView {
  id: string
  code: string
  eventId: string
  eventName: string
  businessDate: Date
  tableId: string
  tableLabel: string
  areaName: string
  hostName: string
  phone: string
  partySize: number
  package: VipPackageView
  status: VipReservationStatus
  promoterName?: string
  notes?: string
  createdAt: Date
  arrivedAt?: Date
  history: StatusEvent[]
}

export interface VipFloorView {
  event: ClubEventView
  areas: { id: string; name: string }[]
  tables: VipTableView[]
  reservations: VipReservationView[]
  packages: VipPackageView[]
}

export interface TicketTierView {
  id: string
  name: string
  price: number
  allocation: number
  sold: number
  revenue: number
  scanned: number
}

/** Ticket sales and entry scans of one event, imported from the ticketing provider. Always separate figures. */
export interface EventTicketingView {
  event: ClubEventView
  tiers: TicketTierView[]
  channels: { channel: string; sold: number; revenue: number }[]
  /** Tickets sold by sale date, oldest first. */
  velocity: { day: Date; sold: number }[]
  /** Entry scans by hour of the night, from the doors hour. */
  scansByHour: { hour: number; scans: number }[]
  sold: number
  revenue: number
  scanned: number
  allocation: number
  /** Scans as a share of tickets sold. null before anything is sold. */
  scanThrough: number | null
  /** Tickets sold and never scanned, as a share of tickets sold. Only once the night is over. */
  noShowRate: number | null
  importedAt: Date
}

export interface TicketedEventView {
  event: ClubEventView
  sold: number
  revenue: number
  scanned: number
  allocation: number
  importedAt: Date
}

/* ---------- Helpers ---------- */

const clubOf = (world: DemoWorld, unitId: string): NightclubData => found(world.nightclubs[unitId], 'The venue')

function eventOf(world: DemoWorld, eventId: string): { club: NightclubData; event: ClubEvent } {
  for (const club of Object.values(world.nightclubs)) {
    const event = club.events.find((entry) => entry.id === eventId)
    if (event) return { club, event }
  }
  throw new NotFoundError('The event')
}

function listOf(world: DemoWorld, listId: string): { club: NightclubData; list: GuestList; event: ClubEvent } {
  for (const club of Object.values(world.nightclubs)) {
    const list = club.guestLists.find((entry) => entry.id === listId)
    if (list) return { club, list, event: found(club.events.find((entry) => entry.id === list.eventId), 'The event') }
  }
  throw new NotFoundError('The guest list')
}

/** The promoter record a signed-in user acts as. A user who is not one has no lists. */
const promoterOfUser = (club: NightclubData, userId: string) => club.promoters.find((promoter) => promoter.userId === userId)

const toEventView = (event: ClubEvent): ClubEventView => ({
  id: event.id,
  name: event.name,
  type: event.type,
  status: event.status,
  businessDate: event.businessDate,
  doorsAt: event.doorsAt,
  endsAt: event.endsAt,
  capacity: event.capacity,
  expectedAttendance: event.expectedAttendance,
  performers: [...event.performers],
  special: event.special,
})

const promoterName = (club: NightclubData, promoterId?: string) => (promoterId ? club.promoters.find((promoter) => promoter.id === promoterId)?.name : undefined)

function toEntryView(club: NightclubData, entry: GuestListEntry): GuestListEntryView {
  const list = club.guestLists.find((candidate) => candidate.id === entry.listId)
  return {
    id: entry.id,
    eventId: entry.eventId,
    listId: entry.listId,
    listName: list?.name ?? 'Guest list',
    listType: list?.type ?? 'general',
    name: entry.name,
    plusOnes: entry.plusOnes,
    promoterName: promoterName(club, entry.promoterId),
    status: entry.status,
    addedAt: entry.addedAt,
    checkedInAt: entry.checkedInAt,
    checkedInBy: entry.checkedInBy,
  }
}

function toListView(club: NightclubData, list: GuestList, event: ClubEvent, asOf: Date): GuestListView {
  const names = club.entries.filter((entry) => entry.listId === list.id && entry.status !== 'cancelled')
  const arrived = names.filter((entry) => entry.status === 'checked-in')
  return {
    id: list.id,
    eventId: event.id,
    eventName: event.name,
    businessDate: event.businessDate,
    name: list.name,
    type: list.type,
    promoterId: list.promoterId,
    promoterName: promoterName(club, list.promoterId),
    capacity: list.capacity,
    registered: names.length,
    checkedIn: arrived.length,
    noShows: names.filter((entry) => entry.status === 'no-show').length,
    guests: sumOf(arrived, (entry) => 1 + entry.plusOnes),
    closesAt: list.closesAt,
    open: list.closesAt > asOf && event.endsAt > asOf,
  }
}

/** Commission rate times the guests a list brought in. */
const commissionOf = (rate: number, guests: number) => round2(rate * guests)

function eventFiguresView(world: DemoWorld, club: NightclubData, event: ClubEvent, asOf: Date): EventFiguresView {
  const figures = eventFigures(world, club, event)
  return { ...figures, ...perAttendee(figures), started: event.doorsAt <= asOf, finished: event.endsAt <= asOf }
}

function toReservationView(club: NightclubData, reservation: VipReservation): VipReservationView {
  const table = club.vipTables.find((entry) => entry.id === reservation.tableId)
  const pack = club.vipPackages.find((entry) => entry.id === reservation.packageId) ?? club.vipPackages[0]
  const event = club.events.find((entry) => entry.id === reservation.eventId)
  return {
    id: reservation.id,
    code: reservation.code,
    eventId: reservation.eventId,
    eventName: event?.name ?? 'Event',
    businessDate: event?.businessDate ?? reservation.createdAt,
    tableId: reservation.tableId,
    tableLabel: table?.label ?? 'Table',
    areaName: club.vipAreas.find((area) => area.id === table?.areaId)?.name ?? 'VIP area',
    hostName: reservation.hostName,
    phone: reservation.phone,
    partySize: reservation.partySize,
    package: toPackageView(pack),
    status: reservation.status,
    promoterName: promoterName(club, reservation.promoterId),
    notes: reservation.notes,
    createdAt: reservation.createdAt,
    arrivedAt: reservation.arrivedAt,
    history: reservation.history.map((entry) => ({ ...entry })),
  }
}

const toPackageView = (pack: VipPackage): VipPackageView => ({ id: pack.id, name: pack.name, minimumSpend: pack.minimumSpend, includes: pack.includes, guests: pack.guests })

const TABLE_STATUS: Record<VipReservationStatus, VipTableStatusView> = {
  requested: 'held',
  confirmed: 'confirmed',
  arrived: 'arrived',
  completed: 'completed',
  'no-show': 'no-show',
  cancelled: 'free',
}

function promoterView(world: DemoWorld, club: NightclubData, asOf: Date, stats = promoterStats(world, club.unitId, asOf)) {
  return (promoter: NightclubData['promoters'][number]): PromoterView => {
    const own = stats.find((entry) => entry.promoterId === promoter.id)
    const registrations = own?.registrations ?? 0
    const arrivals = own?.arrivals ?? 0
    const guests = own?.guests ?? 0
    return {
      id: promoter.id,
      name: promoter.name,
      email: promoter.email,
      phone: promoter.phone,
      since: promoter.since,
      commissionPerArrival: promoter.commissionPerArrival,
      events: own?.events ?? 0,
      upcoming: club.events.filter((event) => event.endsAt > asOf && event.promoterIds.includes(promoter.id)).length,
      registrations,
      arrivals,
      guests,
      noShows: own?.noShows ?? 0,
      noShowRate: registrations > 0 ? (own?.noShowRate ?? 0) : null,
      conversion: registrations > 0 ? arrivals / registrations : null,
      estimatedCommission: commissionOf(promoter.commissionPerArrival, guests),
      flagged: own ? isPromoterFlagged(own) : false,
    }
  }
}

/* ---------- Reads: tonight and the door ---------- */

function tonightOf(world: DemoWorld, unitId: string, asOf: Date): TonightView {
  const club = clubOf(world, unitId)
  const unit = unitOf(world, unitId)
  const businessDate = businessToday(unit, asOf)
  const event = club.events.find((entry) => sameDay(entry.businessDate, businessDate))
  const cube = world.sales[unitId]
  const day = cube ? dayIndexOf(cube, businessDate) : -1
  const bar = cube ? { ...(day >= 0 && day < cube.days ? { revenue: round2(dayTotals(cube, day).revenue), transactions: dayTotals(cube, day).transactions } : { revenue: 0, transactions: 0 }), import: salesImportOf(world, unit) } : null

  const cover = eventStockCover(world, unitId, asOf)
  const forecast = eventStockForecast(world, unitId, asOf)
  const saturday = forecast?.horizon[forecast.horizon.length - 1]
  const stock =
    cover && forecast && saturday
      ? {
          tonight: cover.tonight,
          until: saturday.businessDate,
          horizon: forecast.horizon.map((entry) => `${entry.name} (${formatDayMonth(entry.businessDate)})`).join(', '),
          rows: cover.rows
            .filter((row) => row.cover < 1.2)
            .slice(0, 5)
            .map((row) => ({ itemId: row.item.id, name: row.item.name, unit: row.item.unit, onHand: round2(row.onHand), need: round2(row.need), cover: row.cover })),
        }
      : null

  if (!event) {
    return { event: null, attendance: 0, capacity: club.capacity, guestList: { registered: 0, checkedIn: 0, guests: 0, progress: 0 }, tickets: { sold: 0, scanned: 0 }, vip: { tables: club.vipTables.length, reserved: 0, arrived: 0 }, lists: [], byHour: [], stock, bar, calculatedAt: asOf }
  }

  const entries = club.entries.filter((entry) => entry.eventId === event.id && entry.status !== 'cancelled')
  const arrived = entries.filter((entry) => entry.status === 'checked-in')
  const guests = sumOf(arrived, (entry) => 1 + entry.plusOnes)
  const ticketing = club.ticketing.find((entry) => entry.eventId === event.id)
  const scanned = sumOf(Object.values(ticketing?.scanned ?? {}), (qty) => qty)
  const vip = club.vipReservations.filter((entry) => entry.eventId === event.id && entry.status !== 'cancelled')
  const vipArrived = vip.filter((entry) => entry.status === 'arrived' || entry.status === 'completed')
  const doorsHour = event.doorsAt.getHours()
  const hours = Math.max(1, Math.ceil((event.endsAt.getTime() - event.doorsAt.getTime()) / HOUR))
  const byHour = Array.from({ length: hours }, (_, index) => ({ hour: (doorsHour + index) % 24, tickets: ticketing?.scansByHour[index] ?? 0, lists: 0 }))
  for (const entry of arrived) {
    if (!entry.checkedInAt) continue
    const index = Math.min(hours - 1, Math.max(0, Math.floor((entry.checkedInAt.getTime() - event.doorsAt.getTime()) / HOUR)))
    byHour[index].lists += 1 + entry.plusOnes
  }
  return {
    event: toEventView(event),
    attendance: eventAttendance(club, event.id),
    capacity: event.capacity,
    guestList: { registered: entries.length, checkedIn: arrived.length, guests, progress: entries.length > 0 ? arrived.length / entries.length : 0 },
    tickets: { sold: sumOf(ticketing?.sales ?? [], (sale) => sale.qty), scanned, importedAt: ticketing?.importedAt },
    vip: { tables: club.vipTables.length, reserved: vip.length, arrived: vipArrived.length },
    lists: club.guestLists
      .filter((list) => list.eventId === event.id)
      .map((list) => {
        const names = entries.filter((entry) => entry.listId === list.id)
        return { id: list.id, name: list.name, type: list.type, promoterName: promoterName(club, list.promoterId), registered: names.length, checkedIn: names.filter((entry) => entry.status === 'checked-in').length }
      }),
    byHour,
    stock,
    bar,
    calculatedAt: asOf,
  }
}

/** Tonight: the event of the current business day, attendance, the lists at the door, VIP arrivals and the bar stock forecast. */
export function getTonight(unitId: string): Promise<TonightView> {
  return read((world, { asOf }) => tonightOf(world, unitId, asOf))
}

/** The door's search over one event's guest lists, by name. */
export function findGuestListEntries(eventId: string, query = '', limit = 40): Promise<GuestListEntryView[]> {
  return read((world) => {
    const { club } = eventOf(world, eventId)
    const needle = query.trim().toLowerCase()
    return club.entries
      .filter((entry) => entry.eventId === eventId && entry.status !== 'cancelled' && (!needle || entry.name.toLowerCase().includes(needle)))
      .sort((a, b) => a.name.localeCompare(b.name))
      .slice(0, limit)
      .map((entry) => toEntryView(club, entry))
  })
}

/* ---------- Reads: events ---------- */

/** Every event kept, from eight weeks back to four weeks ahead, in date order. */
export function listEvents(unitId: string): Promise<EventListItemView[]> {
  return read((world) => {
    const club = clubOf(world, unitId)
    const cube = world.sales[unitId]
    return [...club.events]
      .sort((a, b) => a.doorsAt.getTime() - b.doorsAt.getTime())
      .map((event) => {
        const entries = club.entries.filter((entry) => entry.eventId === event.id && entry.status !== 'cancelled')
        const vip = club.vipReservations.filter((entry) => entry.eventId === event.id && entry.status !== 'cancelled')
        const ticketing = club.ticketing.find((entry) => entry.eventId === event.id)
        const price = new Map((ticketing?.tiers ?? []).map((tier) => [tier.id, tier.price]))
        const day = cube ? dayIndexOf(cube, event.businessDate) : -1
        const bar = cube && day >= 0 && day < cube.days ? dayTotals(cube, day).revenue : 0
        return {
          ...toEventView(event),
          promoters: event.promoterIds.map((id) => ({ id, name: promoterName(club, id) ?? 'Promoter' })),
          attendance: eventAttendance(club, event.id),
          tickets: { sold: sumOf(ticketing?.sales ?? [], (sale) => sale.qty), scanned: sumOf(Object.values(ticketing?.scanned ?? {}), (qty) => qty), importedAt: ticketing?.importedAt },
          guestList: { registered: entries.length, arrived: entries.filter((entry) => entry.status === 'checked-in').length },
          vip: { reserved: vip.length, arrived: vip.filter((entry) => entry.status === 'arrived' || entry.status === 'completed').length },
          revenue: round2(bar + sumOf(ticketing?.sales ?? [], (sale) => sale.qty * (price.get(sale.tierId) ?? 0))),
        }
      })
  })
}

/** One event with everything its page shows: the figures, the lists, VIP, promoters, the budget and what is needed for the review. */
export function getEvent(eventId: string): Promise<EventDetailView> {
  return read((world, { asOf }) => {
    const { club, event } = eventOf(world, eventId)
    const unit = unitOf(world, club.unitId)
    const figures = eventFiguresView(world, club, event, asOf)
    const lists = club.guestLists.filter((list) => list.eventId === event.id).map((list) => toListView(club, list, event, asOf))
    const promoters = event.promoterIds.map((id): EventPromoterView => {
      const own = lists.filter((list) => list.promoterId === id)
      const rate = club.promoters.find((promoter) => promoter.id === id)?.commissionPerArrival ?? 0
      const guests = sumOf(own, (list) => list.guests)
      return {
        id,
        name: promoterName(club, id) ?? 'Promoter',
        capacity: sumOf(own, (list) => list.capacity),
        registered: sumOf(own, (list) => list.registered),
        arrived: sumOf(own, (list) => list.checkedIn),
        noShows: sumOf(own, (list) => list.noShows),
        guests,
        estimatedCommission: commissionOf(rate, guests),
      }
    })
    const stock = club.eventStock.find((entry) => entry.eventId === event.id)
    const shifts = world.shifts.filter((shift) => shift.eventId === event.id)
    const similar = club.events.filter((other) => other.id !== event.id && other.name === event.name && other.endsAt <= asOf).map((other) => eventFiguresView(world, club, other, asOf))
    const perGuest = similar.filter((entry) => entry.revenuePerAttendee !== null)
    return {
      unitId: club.unitId,
      event: toEventView(event),
      figures,
      lists,
      vip: club.vipReservations.filter((entry) => entry.eventId === event.id).map((entry) => toReservationView(club, entry)),
      promoters,
      stock: stock ? { status: stock.status, reconciledAt: stock.reconciledAt, lines: stock.lines.length } : null,
      staffing: { shifts: shifts.length, people: new Set(shifts.map((shift) => shift.employeeId)).size, hours: round2(sumOf(shifts, (shift) => (shift.end.getTime() - shift.start.getTime()) / HOUR)) },
      similar:
        similar.length > 0
          ? {
              events: similar.length,
              attendance: Math.round(sumOf(similar, (entry) => entry.attendance) / similar.length),
              revenuePerAttendee: perGuest.length > 0 ? round2(sumOf(perGuest, (entry) => entry.revenuePerAttendee ?? 0) / perGuest.length) : null,
              contribution: round2(sumOf(similar, (entry) => entry.contribution) / similar.length),
            }
          : null,
      ticketsImportedAt: club.ticketing.find((entry) => entry.eventId === event.id)?.importedAt,
      barImport: salesImportOf(world, unit),
      calculatedAt: asOf,
    }
  })
}

/* ---------- Reads: guest lists ---------- */

/** The guest lists of one event, with how far each has filled and arrived. */
export function listGuestLists(unitId: string, options: { eventId: string }): Promise<GuestListView[]> {
  return read((world, { asOf }) => {
    const club = clubOf(world, unitId)
    const event = found(club.events.find((entry) => entry.id === options.eventId), 'The event')
    return club.guestLists.filter((list) => list.eventId === event.id).map((list) => toListView(club, list, event, asOf))
  })
}

/** The names on one guest list, in alphabetical order. */
export function listGuestListEntries(listId: string): Promise<GuestListEntryView[]> {
  return read((world) => {
    const { club, list } = listOf(world, listId)
    return club.entries
      .filter((entry) => entry.listId === list.id)
      .sort((a, b) => a.name.localeCompare(b.name))
      .map((entry) => toEntryView(club, entry))
  })
}

/* ---------- Reads: promoters ---------- */

/** Every promoter of the venue with their figures over the finished nights kept. For those who manage promoters. */
export function listPromoters(unitId: string): Promise<PromoterView[]> {
  return read((world, { asOf }) => {
    const club = clubOf(world, unitId)
    return club.promoters.map(promoterView(world, club, asOf)).sort((a, b) => b.registrations - a.registrations || a.name.localeCompare(b.name))
  })
}

/** A promoter's assigned nights: the coming ones first, soonest first, then the past ones, latest first. */
function nightsOf(club: NightclubData, promoterId: string, asOf: Date): PromoterNightView[] {
  const assigned = club.events.filter((event) => event.promoterIds.includes(promoterId))
  const coming = assigned.filter((event) => event.endsAt > asOf).sort((a, b) => a.doorsAt.getTime() - b.doorsAt.getTime())
  const past = assigned.filter((event) => event.endsAt <= asOf).sort((a, b) => b.doorsAt.getTime() - a.doorsAt.getTime())
  return [...coming, ...past].map((event) => {
      const lists = club.guestLists.filter((list) => list.eventId === event.id && list.promoterId === promoterId).map((list) => toListView(club, list, event, asOf))
      return {
        eventId: event.id,
        eventName: event.name,
        businessDate: event.businessDate,
        status: event.status,
        listId: lists[0]?.id,
        capacity: sumOf(lists, (list) => list.capacity),
        registered: sumOf(lists, (list) => list.registered),
        arrived: sumOf(lists, (list) => list.checkedIn),
        noShows: sumOf(lists, (list) => list.noShows),
        guests: sumOf(lists, (list) => list.guests),
      }
    })
}

/** One promoter with every night they were assigned. For those who manage promoters. */
export function getPromoter(promoterId: string): Promise<PromoterDetailView> {
  return read((world, { asOf }) => {
    const club = found(Object.values(world.nightclubs).find((entry) => entry.promoters.some((promoter) => promoter.id === promoterId)), 'The promoter')
    const promoter = found(club.promoters.find((entry) => entry.id === promoterId), 'The promoter')
    return { ...promoterView(world, club, asOf)(promoter), nights: nightsOf(club, promoter.id, asOf) }
  })
}

/**
 * The promoter portal of a signed-in user: their assigned events, their own
 * lists and their own figures. Another promoter's lists and the guest database
 * are never part of it.
 */
export function getPromoterPortal(unitId: string, userId: string): Promise<PromoterPortalView> {
  return read((world, { asOf }) => {
    const club = clubOf(world, unitId)
    const promoter = found(promoterOfUser(club, userId), 'Your promoter profile')
    const view = promoterView(world, club, asOf)(promoter)
    const assigned = club.events.filter((event) => event.promoterIds.includes(promoter.id))
    const coming = assigned.filter((event) => event.endsAt > asOf).sort((a, b) => a.doorsAt.getTime() - b.doorsAt.getTime())
    const past = assigned.filter((event) => event.endsAt <= asOf).sort((a, b) => b.doorsAt.getTime() - a.doorsAt.getTime())
    const events = [...coming, ...past].map((event) => {
      const list = club.guestLists.find((entry) => entry.eventId === event.id && entry.promoterId === promoter.id)
      return { event: toEventView(event), list: list ? toListView(club, list, event, asOf) : null }
    })
    return {
      promoter: { id: promoter.id, name: promoter.name, commissionPerArrival: promoter.commissionPerArrival },
      performance: { registrations: view.registrations, arrivals: view.arrivals, guests: view.guests, noShowRate: view.noShowRate, conversion: view.conversion, estimatedCommission: view.estimatedCommission },
      events,
      lists: events.flatMap((entry) => (entry.list ? [entry.list] : [])),
    }
  })
}

/**
 * One of the signed-in promoter's own lists with its names. A list of anyone
 * else is answered as not found, the same as a list that does not exist, so an
 * address typed by hand reveals nothing.
 */
export function getPromoterList(listId: string, options: { userId: string }): Promise<{ list: GuestListView; entries: GuestListEntryView[] }> {
  return read((world, { asOf }) => {
    let match: ReturnType<typeof listOf> | null = null
    try {
      match = listOf(world, listId)
    } catch {
      match = null
    }
    const owner = match?.list.promoterId ? match.club.promoters.find((promoter) => promoter.id === match?.list.promoterId) : undefined
    if (!match || !owner || owner.userId !== options.userId) throw new NotFoundError('The guest list')
    const { club, list, event } = match
    return {
      list: toListView(club, list, event, asOf),
      entries: club.entries
        .filter((entry) => entry.listId === list.id)
        .sort((a, b) => a.name.localeCompare(b.name))
        .map((entry) => toEntryView(club, entry)),
    }
  })
}

/* ---------- Reads: VIP ---------- */

/** The VIP floor of one event: every table with its status that night, the reservations and the package catalogue. */
export function getVipFloor(unitId: string, eventId: string): Promise<VipFloorView> {
  return read((world) => {
    const club = clubOf(world, unitId)
    const event = found(club.events.find((entry) => entry.id === eventId), 'The event')
    const reservations = club.vipReservations.filter((entry) => entry.eventId === event.id)
    const packages = club.vipPackages.map(toPackageView)
    return {
      event: toEventView(event),
      areas: club.vipAreas.map((area) => ({ id: area.id, name: area.name })),
      tables: club.vipTables.map((table) => {
        // A cancelled reservation frees the table; the latest one that holds it counts.
        const holding = reservations.filter((entry) => entry.tableId === table.id && entry.status !== 'cancelled').sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime())[0]
        return {
          id: table.id,
          areaId: table.areaId,
          areaName: club.vipAreas.find((area) => area.id === table.areaId)?.name ?? 'VIP area',
          label: table.label,
          seats: table.seats,
          shape: table.shape,
          x: table.x,
          y: table.y,
          status: holding ? TABLE_STATUS[holding.status] : 'free',
          reservationId: holding?.id,
          guestName: holding?.hostName,
          packages: packages.filter((pack) => pack.guests <= table.seats).map((pack) => pack.name),
        }
      }),
      reservations: reservations.sort((a, b) => a.code.localeCompare(b.code)).map((entry) => toReservationView(club, entry)),
      packages,
    }
  })
}

/* ---------- Reads: ticketing ---------- */

const ticketingTotals = (club: NightclubData, eventId: string) => {
  const ticketing = club.ticketing.find((entry) => entry.eventId === eventId)
  const price = new Map((ticketing?.tiers ?? []).map((tier) => [tier.id, tier.price]))
  return {
    ticketing,
    sold: sumOf(ticketing?.sales ?? [], (sale) => sale.qty),
    revenue: round2(sumOf(ticketing?.sales ?? [], (sale) => sale.qty * (price.get(sale.tierId) ?? 0))),
    scanned: sumOf(Object.values(ticketing?.scanned ?? {}), (qty) => qty),
    allocation: sumOf(ticketing?.tiers ?? [], (tier) => tier.allocation),
  }
}

/** Events with ticket data from the provider: sold, revenue and scans, the latest first among the past and the soonest among the coming. */
export function listTicketedEvents(unitId: string): Promise<TicketedEventView[]> {
  return read((world) => {
    const club = clubOf(world, unitId)
    return club.events
      .filter((event) => club.ticketing.some((entry) => entry.eventId === event.id))
      .sort((a, b) => a.doorsAt.getTime() - b.doorsAt.getTime())
      .map((event) => {
        const totals = ticketingTotals(club, event.id)
        return { event: toEventView(event), sold: totals.sold, revenue: totals.revenue, scanned: totals.scanned, allocation: totals.allocation, importedAt: totals.ticketing?.importedAt ?? event.doorsAt }
      })
  })
}

/** Ticket sales and entry scans of one event, by tier, channel, sale date and hour of the night. */
export function getEventTicketing(eventId: string): Promise<EventTicketingView> {
  return read((world, { asOf }) => {
    const { club, event } = eventOf(world, eventId)
    const { ticketing, sold, revenue, scanned, allocation } = ticketingTotals(club, event.id)
    if (!ticketing) throw new NotFoundError('The ticket data of this event')
    const price = new Map(ticketing.tiers.map((tier) => [tier.id, tier.price]))
    const channels = new Map<string, { sold: number; revenue: number }>()
    const days = new Map<number, number>()
    for (const sale of ticketing.sales) {
      const channel = channels.get(sale.channel) ?? { sold: 0, revenue: 0 }
      channel.sold += sale.qty
      channel.revenue += sale.qty * (price.get(sale.tierId) ?? 0)
      channels.set(sale.channel, channel)
      days.set(sale.day.getTime(), (days.get(sale.day.getTime()) ?? 0) + sale.qty)
    }
    const doorsHour = event.doorsAt.getHours()
    return {
      event: toEventView(event),
      tiers: ticketing.tiers.map((tier) => {
        const tierSold = sumOf(ticketing.sales.filter((sale) => sale.tierId === tier.id), (sale) => sale.qty)
        return { id: tier.id, name: tier.name, price: tier.price, allocation: tier.allocation, sold: tierSold, revenue: round2(tierSold * tier.price), scanned: ticketing.scanned[tier.id] ?? 0 }
      }),
      channels: [...channels].map(([channel, entry]) => ({ channel, sold: entry.sold, revenue: round2(entry.revenue) })).sort((a, b) => b.sold - a.sold),
      velocity: [...days].sort((a, b) => a[0] - b[0]).map(([time, qty]) => ({ day: new Date(time), sold: qty })),
      scansByHour: ticketing.scansByHour.map((scans, index) => ({ hour: (doorsHour + index) % 24, scans })),
      sold,
      revenue,
      scanned,
      allocation,
      scanThrough: sold > 0 ? scanned / sold : null,
      noShowRate: event.endsAt <= asOf && sold > 0 ? Math.max(0, sold - scanned) / sold : null,
      importedAt: ticketing.importedAt,
    }
  })
}

/* ---------- Demo actions (spec 7.5) ---------- */

/**
 * Checks a guest-list entry in at the door. Attendance and guest-list progress
 * go up. A second check-in of the same entry changes nothing and comes back as
 * a duplicate, with a warning for the door.
 */
export function checkInGuestListEntry(entryId: string, options: { by: string }): Promise<DoorCheckInView> {
  return write((world, { asOf, now }) => {
    for (const club of Object.values(world.nightclubs)) {
      const entry = club.entries.find((candidate) => candidate.id === entryId)
      if (!entry) continue
      const event = found(club.events.find((candidate) => candidate.id === entry.eventId), 'The event')
      if (entry.status === 'checked-in') {
        const when = entry.checkedInAt ? ` at ${formatTime(entry.checkedInAt)}` : ''
        return { outcome: 'duplicate', warning: `${entry.name} was already checked in${when}${entry.checkedInBy ? ` by ${entry.checkedInBy}` : ''}.`, entry: toEntryView(club, entry) }
      }
      if (entry.status === 'cancelled') throw new ActionError(`${entry.name} was taken off the list.`)
      if (event.endsAt <= asOf) throw new ActionError(`${event.name} has ended.`)
      entry.status = 'checked-in'
      entry.checkedInAt = now
      entry.checkedInBy = options.by
      return { outcome: 'checked-in', entry: toEntryView(club, entry) }
    }
    throw new NotFoundError('The guest-list entry')
  })
}

export interface NewGuestListEntry {
  listId: string
  name: string
  plusOnes: number
  /** Who adds the name. */
  by: string
  /** Set when a promoter registers the guest: the list must be one of theirs. */
  promoterUserId?: string
}

/** Puts a name on a guest list. A list that has closed, is full or already holds the name refuses it. */
export function addGuestListEntry(input: NewGuestListEntry): Promise<GuestListEntryView> {
  return write((world, { asOf, now }) => {
    const { club, list, event } = listOf(world, input.listId)
    if (input.promoterUserId !== undefined) {
      const owner = promoterOfUser(club, input.promoterUserId)
      if (!owner || owner.id !== list.promoterId) throw new NotFoundError('The guest list')
    }
    const name = input.name.trim().replace(/\s+/g, ' ')
    if (name.length < 2) throw new ActionError('Enter the name of the guest.')
    if (!Number.isInteger(input.plusOnes) || input.plusOnes < 0 || input.plusOnes > 5) throw new ActionError('A guest may bring up to five people.')
    if (event.endsAt <= asOf) throw new ActionError(`${event.name} is over. Its lists are closed.`)
    if (list.closesAt <= asOf) throw new ActionError(`${list.name} closed at ${formatTime(list.closesAt)}.`)
    const names = club.entries.filter((entry) => entry.listId === list.id && entry.status !== 'cancelled')
    if (names.length >= list.capacity) throw new ActionError(`${list.name} is full: ${list.capacity} names.`)
    if (names.some((entry) => entry.name.toLowerCase() === name.toLowerCase())) throw new ActionError(`${name} is already on ${list.name}.`)
    const unit = unitOf(world, club.unitId)
    const entry: GuestListEntry = {
      id: nextId(world, `gle-${unit.code}`),
      eventId: event.id,
      listId: list.id,
      name,
      plusOnes: input.plusOnes,
      promoterId: list.promoterId,
      status: 'registered',
      addedAt: now,
    }
    club.entries.push(entry)
    return toEntryView(club, entry)
  })
}

/** The steps a VIP reservation may take (nightclub PRD 7.3). Nothing is charged at any of them. */
const VIP_NEXT: Record<VipReservationStatus, VipReservationStatus[]> = {
  requested: ['confirmed', 'cancelled'],
  confirmed: ['arrived', 'no-show', 'cancelled'],
  arrived: ['completed'],
  completed: [],
  'no-show': [],
  cancelled: [],
}

/** Moves a VIP reservation on: confirmed, arrived, completed, no-show or cancelled. An arrival adds the party to attendance. */
export function setVipReservationStatus(reservationId: string, status: VipReservationStatus, options: { by: string }): Promise<VipReservationView> {
  return write((world, { asOf, now }) => {
    for (const club of Object.values(world.nightclubs)) {
      const reservation = club.vipReservations.find((entry) => entry.id === reservationId)
      if (!reservation) continue
      const event = found(club.events.find((entry) => entry.id === reservation.eventId), 'The event')
      if (!VIP_NEXT[reservation.status].includes(status)) throw new ActionError(`A reservation that is ${reservation.status.replace('-', ' ')} cannot be moved to ${status.replace('-', ' ')}.`)
      if ((status === 'arrived' || status === 'no-show') && event.doorsAt > asOf) throw new ActionError(`The doors open at ${formatTime(event.doorsAt)}.`)
      if (status !== 'completed' && event.endsAt <= asOf) throw new ActionError(`${event.name} has ended.`)
      reservation.status = status
      if (status === 'arrived') reservation.arrivedAt = now
      reservation.history.push({ status, at: now, by: options.by })
      return toReservationView(club, reservation)
    }
    throw new NotFoundError('The VIP reservation')
  })
}
