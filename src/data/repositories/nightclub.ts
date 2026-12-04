import { formatTime } from '@/core/format/dates'

import { businessToday } from '../generators/gen'
import type { ClubEvent, ClubEventStatus, GuestListEntry, GuestListEntryStatus, NightclubData } from '../types/industry'
import type { DemoWorld } from '../types/world'
import { ActionError, found, NotFoundError, read, sameDay, sumOf, unitOf, write } from './runtime'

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
}

export interface GuestListProgressView {
  id: string
  name: string
  type: 'general' | 'promoter' | 'birthday' | 'staff'
  promoterName?: string
  /** Names on the list, cancellations left out. */
  registered: number
  checkedIn: number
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
  vip: { reserved: number; arrived: number }
  lists: GuestListProgressView[]
}

export interface GuestListEntryView {
  id: string
  eventId: string
  listId: string
  listName: string
  name: string
  plusOnes: number
  promoterName?: string
  status: GuestListEntryStatus
  checkedInAt?: Date
  checkedInBy?: string
}

export interface DoorCheckInView {
  /** 'duplicate' means the guest was already in: nothing changed and the door sees a warning. */
  outcome: 'checked-in' | 'duplicate'
  warning?: string
  entry: GuestListEntryView
}

/* ---------- Helpers ---------- */

const clubOf = (world: DemoWorld, unitId: string): NightclubData => found(world.nightclubs[unitId], 'The venue')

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
})

function toEntryView(club: NightclubData, entry: GuestListEntry): GuestListEntryView {
  return {
    id: entry.id,
    eventId: entry.eventId,
    listId: entry.listId,
    listName: club.guestLists.find((list) => list.id === entry.listId)?.name ?? 'Guest list',
    name: entry.name,
    plusOnes: entry.plusOnes,
    promoterName: club.promoters.find((promoter) => promoter.id === entry.promoterId)?.name,
    status: entry.status,
    checkedInAt: entry.checkedInAt,
    checkedInBy: entry.checkedInBy,
  }
}

function tonightOf(world: DemoWorld, unitId: string, asOf: Date): TonightView {
  const club = clubOf(world, unitId)
  const businessDate = businessToday(unitOf(world, unitId), asOf)
  const event = club.events.find((entry) => sameDay(entry.businessDate, businessDate))
  if (!event) return { event: null, attendance: 0, capacity: club.capacity, guestList: { registered: 0, checkedIn: 0, guests: 0, progress: 0 }, tickets: { sold: 0, scanned: 0 }, vip: { reserved: 0, arrived: 0 }, lists: [] }

  const entries = club.entries.filter((entry) => entry.eventId === event.id && entry.status !== 'cancelled')
  const arrived = entries.filter((entry) => entry.status === 'checked-in')
  const guests = sumOf(arrived, (entry) => 1 + entry.plusOnes)
  const ticketing = club.ticketing.find((entry) => entry.eventId === event.id)
  const scanned = sumOf(Object.values(ticketing?.scanned ?? {}), (qty) => qty)
  const vip = club.vipReservations.filter((entry) => entry.eventId === event.id && entry.status !== 'cancelled')
  const vipArrived = vip.filter((entry) => entry.status === 'arrived' || entry.status === 'completed')
  return {
    event: toEventView(event),
    attendance: scanned + guests + sumOf(vipArrived, (entry) => entry.partySize),
    capacity: event.capacity,
    guestList: { registered: entries.length, checkedIn: arrived.length, guests, progress: entries.length > 0 ? arrived.length / entries.length : 0 },
    tickets: { sold: sumOf(ticketing?.sales ?? [], (sale) => sale.qty), scanned, importedAt: ticketing?.importedAt },
    vip: { reserved: vip.length, arrived: vipArrived.length },
    lists: club.guestLists
      .filter((list) => list.eventId === event.id)
      .map((list) => {
        const names = entries.filter((entry) => entry.listId === list.id)
        return {
          id: list.id,
          name: list.name,
          type: list.type,
          promoterName: club.promoters.find((promoter) => promoter.id === list.promoterId)?.name,
          registered: names.length,
          checkedIn: names.filter((entry) => entry.status === 'checked-in').length,
        }
      }),
  }
}

/* ---------- Reads ---------- */

/** Tonight: the event of the current business day, attendance and guest-list progress. */
export function getTonight(unitId: string): Promise<TonightView> {
  return read((world, { asOf }) => tonightOf(world, unitId, asOf))
}

/** The door's search over one event's guest lists, by name. */
export function findGuestListEntries(eventId: string, query = '', limit = 40): Promise<GuestListEntryView[]> {
  return read((world) => {
    const club = found(Object.values(world.nightclubs).find((entry) => entry.events.some((event) => event.id === eventId)), 'The event')
    const needle = query.trim().toLowerCase()
    return club.entries
      .filter((entry) => entry.eventId === eventId && entry.status !== 'cancelled' && (!needle || entry.name.toLowerCase().includes(needle)))
      .sort((a, b) => a.name.localeCompare(b.name))
      .slice(0, limit)
      .map((entry) => toEntryView(club, entry))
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
