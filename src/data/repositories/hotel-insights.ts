import { addDays, differenceInCalendarDays, getDaysInMonth, startOfDay, startOfMonth, startOfWeek, subMonths } from 'date-fns'

import { CONSUMPTION_ALERT, failedSince, isAboveStandard, roomConsumption } from '../domain/analysis'
import { hotelNights, nightKey, onTheBooks, roomsAvailable, type NightFigures } from '../domain/hotel'
import type { HotelData, HotelReservation, RoomStatus } from '../types/industry'
import { COST_CATEGORIES } from '../types/shared'
import type { DemoWorld } from '../types/world'
import { found, read, round2, sameDay, sumOf, unitOf } from './runtime'

/**
 * What the hotel's own screens read beyond the day-to-day records: the house
 * tonight, consumption against the room standards, linen in circulation and
 * the revenue figures. All of it is worked out from the reservations, the guest
 * bills and the housekeeping records. Nothing is typed in twice.
 */

const hotelOf = (world: DemoWorld, unitId: string): HotelData => found(world.hotels[unitId], 'The hotel')

const share = (part: number, whole: number) => (whole > 0 ? part / whole : 0)

/* ---------- The house tonight ---------- */

export interface HotelNightView {
  roomsSold: number
  /** Rooms that could be sold: all rooms less those out of order. */
  available: number
  /** Rooms sold as a share of rooms available, 0 to 1. */
  occupancy: number
  /** Average daily rate: room revenue per room sold. */
  adr: number
  /** Room revenue per available room. */
  revpar: number
  roomRevenue: number
}

export interface HotelTodayView {
  date: Date
  /** Tonight, from what is on the books: guests in the house who stay and arrivals still expected. */
  tonight: HotelNightView
  /** Last night, as posted to the guest bills. */
  lastNight: HotelNightView
  arrivals: { expected: number; arrived: number }
  departures: { due: number; departed: number }
  inHouse: { rooms: number; guests: number }
  roomsByStatus: { status: RoomStatus; count: number }[]
  housekeeping: { total: number; pending: number; inProgress: number; done: number; inspected: number; priority: number; unassigned: number }
  /** The reservations come from the property management system import. */
  source: { name: string; importedAt: Date; failed: boolean }
  calculatedAt: Date
}

const nightView = (roomsSold: number, roomRevenue: number, available: number): HotelNightView => ({
  roomsSold,
  available,
  occupancy: share(roomsSold, available),
  adr: round2(share(roomRevenue, roomsSold)),
  revpar: round2(share(roomRevenue, available)),
  roomRevenue: round2(roomRevenue),
})

const ROOM_STATUSES: RoomStatus[] = ['occupied', 'inspected', 'clean', 'dirty', 'out-of-order']

/** Hotel Today: the house tonight against last night, movements, rooms and housekeeping. */
export function getHotelToday(unitId: string): Promise<HotelTodayView> {
  return read((world, { asOf }) => {
    const hotel = hotelOf(world, unitId)
    const today = world.today
    const yesterday = addDays(today, -1)
    const books = onTheBooks(hotel, today)
    const posted = hotelNights(world, unitId).get(nightKey(yesterday))
    const arriving = hotel.reservations.filter((entry) => sameDay(entry.arrival, today))
    const leaving = hotel.reservations.filter((entry) => sameDay(entry.departure, today))
    const inHouse = hotel.reservations.filter((entry) => entry.status === 'in-house')
    const tasks = hotel.housekeeping.filter((task) => sameDay(task.date, today))
    const count = (status: string) => tasks.filter((task) => task.status === status).length
    const pms = world.integrations.find((integration) => integration.kind === 'pms' && integration.unitId === unitId)
    return {
      date: today,
      tonight: nightView(books.roomsSold, books.roomRevenue, roomsAvailable(hotel, today)),
      lastNight: nightView(posted?.roomsSold ?? 0, posted?.roomRevenue ?? 0, roomsAvailable(hotel, yesterday)),
      arrivals: {
        expected: arriving.filter((entry) => entry.status === 'booked' || entry.status === 'confirmed').length,
        arrived: arriving.filter((entry) => entry.status === 'in-house' || entry.status === 'checked-out').length,
      },
      departures: {
        due: leaving.filter((entry) => entry.status === 'in-house').length,
        departed: leaving.filter((entry) => entry.status === 'checked-out').length,
      },
      inHouse: { rooms: inHouse.length, guests: sumOf(inHouse, (entry) => entry.adults + entry.children) },
      roomsByStatus: ROOM_STATUSES.map((status) => ({ status, count: hotel.rooms.filter((room) => room.status === status).length })),
      housekeeping: {
        total: tasks.length,
        pending: count('pending'),
        inProgress: count('in-progress'),
        done: count('done'),
        inspected: count('inspected'),
        priority: tasks.filter((task) => task.priority && (task.status === 'pending' || task.status === 'in-progress')).length,
        unassigned: tasks.filter((task) => !task.assigneeId && (task.status === 'pending' || task.status === 'in-progress')).length,
      },
      source: { name: pms?.name ?? 'Property management system', importedAt: pms?.lastSuccessAt ?? asOf, failed: pms?.status === 'failed' },
      calculatedAt: asOf,
    }
  })
}

/* ---------- Room standards ---------- */

export interface RoomStandardsView {
  roomTypes: { id: string; name: string; rooms: number; departureCost: number; stayoverCost: number }[]
  /** One row per amenity: what a clean may use, by room type. */
  items: { itemKey: string; name: string; unit: string; cost: number; byType: Record<string, { departure: number; stayover: number }> }[]
  /** What was recorded against what the standards allow, by floor and item. */
  consumption: { id: string; floor: number; itemKey: string; itemName: string; unit: string; expected: number; actual: number; variance: number; alert: boolean; overCost: number }[]
  floors: number[]
  /** The cleans the comparison rests on. */
  period: { from: Date; to: Date; cleans: number }
  /** Amenities used, at cost. */
  cost: { actual: number; expected: number; roomNights: number; perOccupiedRoom: number }
  /** The latest cleans with what each used against its standard, newest first. */
  recent: { id: string; roomNumber: string; floor: number; roomTypeName: string; type: 'checkout' | 'stayover'; completedAt: Date; attendant?: string; used: number; standard: number; over: { name: string; used: number; standard: number }[] }[]
  alertFrom: number
  calculatedAt: Date
}

/** Room standards: the standard by room type, and what housekeeping recorded against it. */
export function getRoomStandards(unitId: string): Promise<RoomStandardsView> {
  return read((world, { asOf }) => {
    const hotel = hotelOf(world, unitId)
    const stock = new Map(world.stockItems.filter((item) => item.unitId === unitId).map((item) => [item.key, item]))
    const rooms = new Map(hotel.rooms.map((room) => [room.id, room]))
    const typeName = new Map(hotel.roomTypes.map((type) => [type.id, type.name]))
    const standardOf = new Map(hotel.standards.map((entry) => [`${entry.roomTypeId}|${entry.taskType}`, entry.items]))
    const costOf = (items: Record<string, number>) => round2(sumOf(Object.entries(items), ([itemKey, qty]) => qty * (stock.get(itemKey)?.cost ?? 0)))

    const keys = [...new Set(hotel.standards.flatMap((entry) => Object.keys(entry.items)))]
    const items = keys
      .map((itemKey) => {
        const item = stock.get(itemKey)
        const byType: Record<string, { departure: number; stayover: number }> = {}
        for (const type of hotel.roomTypes) {
          byType[type.id] = { departure: standardOf.get(`${type.id}|checkout`)?.[itemKey] ?? 0, stayover: standardOf.get(`${type.id}|stayover`)?.[itemKey] ?? 0 }
        }
        return { itemKey, name: item?.name ?? itemKey, unit: item?.unit ?? 'pcs', cost: item?.cost ?? 0, byType }
      })
      .sort((a, b) => a.name.localeCompare(b.name))

    const recorded = hotel.housekeeping.filter((task) => task.consumables && rooms.has(task.roomId))
    const consumption = roomConsumption(world, unitId).map((row) => {
      const item = stock.get(row.itemKey)
      return {
        id: `${row.floor}:${row.itemKey}`,
        ...row,
        itemName: item?.name ?? row.itemKey,
        unit: item?.unit ?? 'pcs',
        alert: isAboveStandard(row),
        overCost: round2((row.actual - row.expected) * (item?.cost ?? 0)),
      }
    })

    let from = world.today
    let to = world.today
    let nights = 0
    if (recorded.length > 0) {
      from = recorded.reduce((first, task) => (task.date < first ? task.date : first), recorded[0].date)
      to = recorded.reduce((last, task) => (task.date > last ? task.date : last), recorded[0].date)
      const figures = hotelNights(world, unitId)
      for (let date = startOfDay(from); date <= to; date = addDays(date, 1)) nights += figures.get(nightKey(date))?.roomsSold ?? 0
    }
    const actual = round2(sumOf(consumption, (row) => row.actual * (stock.get(row.itemKey)?.cost ?? 0)))
    const expected = round2(sumOf(consumption, (row) => row.expected * (stock.get(row.itemKey)?.cost ?? 0)))

    const recent = recorded
      .filter((task) => task.completedAt)
      .sort((a, b) => (b.completedAt?.getTime() ?? 0) - (a.completedAt?.getTime() ?? 0))
      .slice(0, 12)
      .map((task) => {
        const room = found(rooms.get(task.roomId), 'The room')
        const allowed = standardOf.get(`${room.typeId}|${task.type}`) ?? {}
        const used = task.consumables ?? {}
        const lines = [...new Set([...Object.keys(allowed), ...Object.keys(used)])].map((itemKey) => ({ name: stock.get(itemKey)?.name ?? itemKey, used: used[itemKey] ?? 0, standard: allowed[itemKey] ?? 0 }))
        return {
          id: task.id,
          roomNumber: room.number,
          floor: room.floor,
          roomTypeName: typeName.get(room.typeId) ?? 'Room',
          type: task.type,
          completedAt: task.completedAt ?? task.date,
          attendant: task.assigneeId ? world.employees.find((employee) => employee.id === task.assigneeId)?.name : undefined,
          used: sumOf(lines, (line) => line.used),
          standard: sumOf(lines, (line) => line.standard),
          over: lines.filter((line) => line.used > line.standard),
        }
      })

    return {
      roomTypes: hotel.roomTypes.map((type) => ({
        id: type.id,
        name: type.name,
        rooms: hotel.rooms.filter((room) => room.typeId === type.id).length,
        departureCost: costOf(standardOf.get(`${type.id}|checkout`) ?? {}),
        stayoverCost: costOf(standardOf.get(`${type.id}|stayover`) ?? {}),
      })),
      items,
      consumption,
      floors: [...new Set(hotel.rooms.map((room) => room.floor))].sort((a, b) => a - b),
      period: { from, to, cleans: recorded.length },
      cost: { actual, expected, roomNights: nights, perOccupiedRoom: round2(share(actual, nights)) },
      recent,
      alertFrom: CONSUMPTION_ALERT.above,
      calculatedAt: asOf,
    }
  })
}

/* ---------- Linen ---------- */

export interface LinenLineView {
  itemKey: string
  name: string
  department: string
  clean: number
  inUse: number
  atLaundry: number
  damaged: number
  /** What the hotel should hold to turn every room three times. */
  par: number
  /** Usable pieces (clean, in use, at the laundry) as a share of par, 0 to 1 and above. */
  cover: number
}

export interface LinenView {
  lines: LinenLineView[]
  totals: { clean: number; inUse: number; atLaundry: number; damaged: number; par: number }
  departments: { department: string; clean: number; inUse: number; atLaundry: number; damaged: number }[]
  /** Newest first. */
  laundry: { id: string; sentAt: Date; returnedAt?: Date; pieces: number; cost: number }[]
  /** Laundry cost of the last seven completed days against the seven before. */
  cost: { days: number; total: number; pieces: number; roomNights: number; perOccupiedRoom: number; previousPerOccupiedRoom: number }
  calculatedAt: Date
}

/** Where a kind of linen is used. The sample data keeps linen by item, so the department follows from the item. */
const linenDepartment = (name: string) => (/pool/i.test(name) ? 'Pool' : /towel|bath|robe/i.test(name) ? 'Rooms: bathroom' : 'Rooms: bedroom')

/** Linen: where every piece is, laundry batches and the laundry cost per occupied room. */
export function getLinen(unitId: string): Promise<LinenView> {
  return read((world, { asOf }) => {
    const hotel = hotelOf(world, unitId)
    const lines: LinenLineView[] = hotel.linen
      .map((line) => ({ ...line, department: linenDepartment(line.name), cover: share(line.clean + line.inUse + line.atLaundry, line.par) }))
      .sort((a, b) => a.department.localeCompare(b.department) || a.name.localeCompare(b.name))
    const total = (list: typeof lines) => ({
      clean: sumOf(list, (line) => line.clean),
      inUse: sumOf(list, (line) => line.inUse),
      atLaundry: sumOf(list, (line) => line.atLaundry),
      damaged: sumOf(list, (line) => line.damaged),
    })
    const departments = [...new Set(lines.map((line) => line.department))].map((department) => ({ department, ...total(lines.filter((line) => line.department === department)) }))

    const nights = hotelNights(world, unitId)
    const week = (fromOffset: number) => {
      const from = addDays(world.today, fromOffset)
      const to = addDays(from, 7)
      const batches = hotel.laundry.filter((batch) => batch.sentAt >= from && batch.sentAt < to)
      let roomNights = 0
      for (let date = from; date < to; date = addDays(date, 1)) roomNights += nights.get(nightKey(date))?.roomsSold ?? 0
      const cost = sumOf(batches, (batch) => batch.cost)
      return { total: round2(cost), pieces: sumOf(batches, (batch) => batch.pieces), roomNights, perOccupiedRoom: round2(share(cost, roomNights)) }
    }
    const current = week(-7)
    return {
      lines,
      totals: { ...total(lines), par: sumOf(lines, (line) => line.par) },
      departments,
      laundry: hotel.laundry.map((batch) => ({ ...batch })).sort((a, b) => b.sentAt.getTime() - a.sentAt.getTime()),
      cost: { days: 7, ...current, previousPerOccupiedRoom: week(-14).perOccupiedRoom },
      calculatedAt: asOf,
    }
  })
}

/* ---------- Revenue ---------- */

export interface RevenueTotalsView extends HotelNightView {
  /** Everything posted to guest bills, without tourist tax. */
  revenue: number
}

export interface HotelRevenueView {
  /** Both ends included. Completed nights only. */
  period: { days: number; from: Date; to: Date; previousFrom: Date; previousTo: Date }
  days: (RevenueTotalsView & { date: Date })[]
  current: RevenueTotalsView
  previous: RevenueTotalsView
  /** Gross operating profit per available room, by month. Oldest first. */
  months: { month: Date; revenue: number; costs: number; profit: number; availableRooms: number; goppar: number; closed: boolean }[]
  /** The coming weeks: what is on the books, and what was booked in the last seven days. */
  pace: { weekStart: Date; capacity: number; onBooks: number; occupancy: number; pickup: number; revenue: number }[]
  /** Reservations that arrived in the period, by booking channel. */
  channels: { channel: string; reservations: number; roomNights: number; revenue: number; adr: number; share: number; lost: number }[]
  ratePlans: { id: string; name: string; includes: string; adjustPct: number; roomNights: number; adr: number; share: number }[]
  import: { source: string; updatedAt: Date; failed: boolean; failedSince?: Date; mapped: number } | undefined
  calculatedAt: Date
}

const nightsOf = (reservation: HotelReservation) => Math.max(0, differenceInCalendarDays(reservation.departure, reservation.arrival))

function totalsOf(hotel: HotelData, nights: Map<number, NightFigures>, from: Date, days: number): RevenueTotalsView {
  let sold = 0
  let roomRevenue = 0
  let revenue = 0
  let available = 0
  for (let index = 0; index < days; index++) {
    const date = addDays(from, index)
    const night = nights.get(nightKey(date))
    sold += night?.roomsSold ?? 0
    roomRevenue += night?.roomRevenue ?? 0
    revenue += night?.revenue ?? 0
    available += roomsAvailable(hotel, date)
  }
  return { ...nightView(sold, roomRevenue, available), revenue: round2(revenue) }
}

/** Revenue: occupancy, rate and revenue per room over the last `days` nights, the months' profit per room, pace and channels. */
export function getHotelRevenue(unitId: string, days: number): Promise<HotelRevenueView> {
  return read((world, { asOf }) => {
    const unit = unitOf(world, unitId)
    const hotel = hotelOf(world, unitId)
    const nights = hotelNights(world, unitId)
    const to = addDays(world.today, -1)
    const from = addDays(to, -days + 1)
    const previousFrom = addDays(from, -days)

    const list = Array.from({ length: days }, (_, index) => {
      const date = addDays(from, index)
      return { date, ...totalsOf(hotel, nights, date, 1) }
    })

    /* Months: management figures, as Finance holds them. */
    const months = world.finance
      .filter((month) => month.unitId === unitId && month.month >= subMonths(startOfMonth(world.today), 5))
      .sort((a, b) => a.month.getTime() - b.month.getTime())
      .map((month) => {
        const costs = sumOf(COST_CATEGORIES, (category) => month.costs[category] ?? 0)
        // The running month counts the nights that have passed.
        const elapsed = month.closed ? getDaysInMonth(month.month) : Math.max(1, differenceInCalendarDays(world.today, month.month))
        const availableRooms = hotel.rooms.length * elapsed
        return { month: month.month, revenue: round2(month.revenue), costs: round2(costs), profit: round2(month.revenue - costs), availableRooms, goppar: round2(share(month.revenue - costs, availableRooms)), closed: month.closed }
      })

    /* Pace: the coming eight weeks, Monday to Sunday. */
    const thisWeek = startOfWeek(world.today, { weekStartsOn: 1 })
    const since = asOf.getTime() - 7 * 86_400_000
    const pace = Array.from({ length: 8 }, (_, index) => {
      const weekStart = addDays(thisWeek, index * 7)
      let onBooks = 0
      let pickup = 0
      let revenue = 0
      for (let day = 0; day < 7; day++) {
        const date = addDays(weekStart, day)
        if (date < world.today) {
          const night = nights.get(nightKey(date))
          onBooks += night?.roomsSold ?? 0
          revenue += night?.roomRevenue ?? 0
          continue
        }
        for (const reservation of hotel.reservations) {
          if (!(reservation.status === 'in-house' || reservation.status === 'booked' || reservation.status === 'confirmed')) continue
          if (reservation.arrival > date || reservation.departure <= date) continue
          onBooks += 1
          revenue += reservation.rate
          if (reservation.createdAt.getTime() >= since) pickup += 1
        }
      }
      const capacity = hotel.rooms.length * 7
      return { weekStart, capacity, onBooks, occupancy: share(onBooks, capacity), pickup, revenue: round2(revenue) }
    })

    /* Channels and rate plans: reservations that arrived in the period. */
    const arrived = hotel.reservations.filter((entry) => entry.arrival >= from && entry.arrival <= to)
    const stayed = arrived.filter((entry) => entry.status === 'in-house' || entry.status === 'checked-out')
    const stayedRevenue = sumOf(stayed, (entry) => entry.rate * nightsOf(entry))
    const stayedNights = sumOf(stayed, nightsOf)
    const channels = hotel.channels
      .map((channel) => {
        const all = arrived.filter((entry) => entry.channel === channel)
        const kept = stayed.filter((entry) => entry.channel === channel)
        const roomNights = sumOf(kept, nightsOf)
        const revenue = sumOf(kept, (entry) => entry.rate * nightsOf(entry))
        return {
          channel,
          reservations: kept.length,
          roomNights,
          revenue: round2(revenue),
          adr: round2(share(revenue, roomNights)),
          share: share(revenue, stayedRevenue),
          lost: share(all.filter((entry) => entry.status === 'cancelled' || entry.status === 'no-show').length, all.length),
        }
      })
      .sort((a, b) => b.revenue - a.revenue)
    const ratePlans = hotel.ratePlans.map((plan) => {
      const kept = stayed.filter((entry) => entry.ratePlanId === plan.id)
      const roomNights = sumOf(kept, nightsOf)
      return { ...plan, roomNights, adr: round2(share(sumOf(kept, (entry) => entry.rate * nightsOf(entry)), roomNights)), share: share(roomNights, stayedNights) }
    })

    const pms = world.integrations.find((integration) => integration.kind === 'pms' && integration.unitId === unit.id)
    return {
      period: { days, from, to, previousFrom, previousTo: addDays(from, -1) },
      days: list,
      current: totalsOf(hotel, nights, from, days),
      previous: totalsOf(hotel, nights, previousFrom, days),
      months,
      pace,
      channels,
      ratePlans,
      import: pms ? { source: 'PMS import', updatedAt: pms.lastSuccessAt, failed: pms.status === 'failed', failedSince: failedSince(pms), mapped: pms.mapping } : undefined,
      calculatedAt: asOf,
    }
  })
}
