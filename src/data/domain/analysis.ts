import type { ClubEvent, GuestListEntry, NightclubData, TemperatureLog } from '../types/industry'
import type { Equipment, Integration, StockCount, StockItem, StockCountLine, Supplier, WorkOrder } from '../types/shared'
import type { DemoWorld } from '../types/world'
import { costOfGoodsOnDay, itemIndex, priceHistory } from './costing'
import { eventStockForecast } from './forecast'
import { dayOfIndex, dayTotals } from './sales'

/**
 * Figures worked out from the records: the screens show them and the story
 * detectors read them. Pure functions; `asOf` is the moment the question is asked.
 */

const DAY = 86_400_000

/* ---------- Maintenance ---------- */

export const isOverdue = (order: WorkOrder, asOf: Date) => order.status !== 'done' && order.dueAt < asOf

export function overdueWorkOrders(world: DemoWorld, unitId: string, asOf: Date): WorkOrder[] {
  return world.workOrders.filter((order) => order.unitId === unitId && isOverdue(order, asOf))
}

/* ---------- Integrations ---------- */

/** When a connector that is failing now first failed. Undefined while it works. */
export function failedSince(integration: Integration): Date | undefined {
  if (integration.status !== 'failed') return undefined
  const failures = integration.runs.filter((run) => run.status === 'failed' && run.at > integration.lastSuccessAt)
  return failures.length > 0 ? new Date(Math.min(...failures.map((run) => run.at.getTime()))) : integration.lastSuccessAt
}

/* ---------- Hotel: consumption against the room standard ---------- */

export interface ConsumptionRow {
  floor: number
  itemKey: string
  expected: number
  actual: number
  /** (actual - expected) / expected. */
  variance: number
}

/** Consumption counts as above standard from 10% over, once the standard allows enough to judge by. */
export const CONSUMPTION_ALERT = { above: 0.1, minExpected: 50 }

export const isAboveStandard = (row: ConsumptionRow) => row.expected >= CONSUMPTION_ALERT.minExpected && row.variance >= CONSUMPTION_ALERT.above

/** What housekeeping recorded against what the room standards allow, by floor and item. */
export function roomConsumption(world: DemoWorld, unitId: string): ConsumptionRow[] {
  const hotel = world.hotels[unitId]
  if (!hotel) return []
  const rooms = new Map(hotel.rooms.map((room) => [room.id, room]))
  const standard = new Map(hotel.standards.map((entry) => [`${entry.roomTypeId}|${entry.taskType}`, entry.items]))
  const rows = new Map<string, ConsumptionRow>()
  for (const task of hotel.housekeeping) {
    const room = rooms.get(task.roomId)
    if (!task.consumables || !room) continue
    const allowed = standard.get(`${room.typeId}|${task.type}`) ?? {}
    for (const itemKey of new Set([...Object.keys(allowed), ...Object.keys(task.consumables)])) {
      const key = `${room.floor}|${itemKey}`
      const row = rows.get(key) ?? { floor: room.floor, itemKey, expected: 0, actual: 0, variance: 0 }
      row.expected += allowed[itemKey] ?? 0
      row.actual += task.consumables[itemKey] ?? 0
      rows.set(key, row)
    }
  }
  const list = [...rows.values()]
  for (const row of list) row.variance = row.expected > 0 ? (row.actual - row.expected) / row.expected : 0
  return list.sort((a, b) => a.floor - b.floor || a.itemKey.localeCompare(b.itemKey))
}

/* ---------- Inventory: the latest count of each location ---------- */

export function latestCounts(world: DemoWorld, unitId: string): StockCount[] {
  const latest = new Map<string, StockCount>()
  for (const count of world.stockCounts) {
    if (count.unitId !== unitId) continue
    const current = latest.get(count.locationId)
    if (!current || count.countedAt > current.countedAt) latest.set(count.locationId, count)
  }
  return [...latest.values()]
}

export interface CountVariance {
  count: StockCount
  line: StockCountLine
  item: StockItem
  /** Expected less counted: positive when stock is missing. */
  missing: number
  /** Missing as a share of the theoretical use in the period. 0 when the item has no recipe use. */
  ofUsage: number
  value: number
}

/**
 * The most recent count line of every item in every location. A count need not
 * cover a whole location: an item left out of the latest count keeps the line of
 * the count before.
 */
export function latestCountLines(world: DemoWorld, unitId: string): { count: StockCount; line: StockCountLine }[] {
  const latest = new Map<string, { count: StockCount; line: StockCountLine }>()
  for (const count of world.stockCounts) {
    if (count.unitId !== unitId) continue
    for (const line of count.lines) {
      const key = `${count.locationId}|${line.itemId}`
      const current = latest.get(key)
      if (!current || count.countedAt > current.count.countedAt) latest.set(key, { count, line })
    }
  }
  return [...latest.values()]
}

/** The latest count lines where the count and the books disagree. */
export function countVariances(world: DemoWorld, unitId: string): CountVariance[] {
  const items = itemIndex(world.stockItems)
  const rows: CountVariance[] = []
  for (const { count, line } of latestCountLines(world, unitId)) {
    const missing = line.expected - line.counted
    const item = items.get(line.itemId)
    if (missing === 0 || !item) continue
    rows.push({ count, line, item, missing, ofUsage: line.usage > 0 ? missing / line.usage : 0, value: missing * item.cost })
  }
  return rows.sort((a, b) => b.value - a.value)
}

/* ---------- Procurement: price changes and food cost ---------- */

export interface PriceChange {
  item: StockItem
  supplier: Supplier
  from: Date
  before: number
  after: number
  /** (after - before) / before. */
  change: number
}

/** Supplier price changes on a unit's items in the days before `asOf`. */
export function recentPriceChanges(world: DemoWorld, unitId: string, asOf: Date, days = 14): PriceChange[] {
  const suppliers = new Map(world.suppliers.map((supplier) => [supplier.id, supplier]))
  const changes: PriceChange[] = []
  for (const item of world.stockItems) {
    if (item.unitId !== unitId || !item.supplierId) continue
    const history = priceHistory(world, item).filter((price) => price.from <= asOf)
    const latest = history[history.length - 1]
    const previous = history[history.length - 2]
    const supplier = suppliers.get(item.supplierId)
    if (!latest || !previous || !supplier || asOf.getTime() - latest.from.getTime() > days * DAY) continue
    changes.push({ item, supplier, from: latest.from, before: previous.price, after: latest.price, change: (latest.price - previous.price) / previous.price })
  }
  return changes
}

export interface CostPoint {
  date: Date
  revenue: number
  cost: number
  /** Theoretical cost of goods as a share of revenue. */
  share: number
}

/** Theoretical cost of goods against revenue, per business date, at the prices of each day. */
export function costOfGoodsTrend(world: DemoWorld, unitId: string, days: number): CostPoint[] {
  const cube = world.sales[unitId]
  if (!cube) return []
  const points: CostPoint[] = []
  // Today is still trading, so the trend stops at the last full day.
  for (let day = Math.max(0, cube.days - 1 - days); day < cube.days - 1; day++) {
    const revenue = dayTotals(cube, day).revenue
    if (revenue <= 0) continue
    const date = dayOfIndex(cube, day)
    const cost = costOfGoodsOnDay(world, unitId, day, date)
    points.push({ date, revenue, cost, share: cost / revenue })
  }
  return points
}

const shareOf = (points: CostPoint[]) => {
  const revenue = points.reduce((total, point) => total + point.revenue, 0)
  return revenue > 0 ? points.reduce((total, point) => total + point.cost, 0) / revenue : 0
}

/** Cost-of-goods share since a date against the three weeks before it. */
export function costShift(world: DemoWorld, unitId: string, since: Date): { before: number; after: number } {
  const points = costOfGoodsTrend(world, unitId, 35)
  return {
    before: shareOf(points.filter((point) => point.date < since && since.getTime() - point.date.getTime() <= 21 * DAY)),
    after: shareOf(points.filter((point) => point.date >= since)),
  }
}

/* ---------- Restaurant ---------- */

export interface WeekdayNoShow {
  /** 0 is Sunday. */
  weekday: number
  reservations: number
  noShows: number
  rate: number
}

/** No-show rate by weekday, over the reservations of the days before `asOf`. Cancellations are left out. */
export function noShowByWeekday(world: DemoWorld, unitId: string, asOf: Date): WeekdayNoShow[] {
  const today = new Date(asOf.getFullYear(), asOf.getMonth(), asOf.getDate())
  const rows: WeekdayNoShow[] = Array.from({ length: 7 }, (_, weekday) => ({ weekday, reservations: 0, noShows: 0, rate: 0 }))
  for (const reservation of world.restaurants[unitId]?.reservations ?? []) {
    if (reservation.at >= today || reservation.status === 'cancelled') continue
    const row = rows[reservation.at.getDay()]
    row.reservations++
    if (reservation.status === 'no-show') row.noShows++
  }
  for (const row of rows) row.rate = row.reservations > 0 ? row.noShows / row.reservations : 0
  return rows
}

export interface TemperatureWatch {
  equipment: Equipment
  last?: TemperatureLog
  /** When the next check is due. */
  dueAt?: Date
  overdue: boolean
  outOfRange: boolean
}

/** The cold storage of a unit: last reading, when the next is due, and whether it is late. */
export function temperatureWatch(world: DemoWorld, unitId: string, asOf: Date): TemperatureWatch[] {
  const logs = world.restaurants[unitId]?.temperatureLogs ?? []
  const last = new Map<string, TemperatureLog>()
  for (const log of logs) {
    const current = last.get(log.equipmentId)
    if (!current || log.at > current.at) last.set(log.equipmentId, log)
  }
  return world.equipment
    .filter((equipment) => equipment.unitId === unitId && equipment.monitored)
    .map((equipment) => {
      const reading = last.get(equipment.id)
      const watch = equipment.monitored
      const dueAt = reading && watch ? new Date(reading.at.getTime() + watch.checkEveryHours * 3_600_000) : undefined
      return {
        equipment,
        last: reading,
        dueAt,
        overdue: dueAt !== undefined && dueAt < asOf,
        outOfRange: reading !== undefined && watch !== undefined && (reading.valueC < watch.minC || reading.valueC > watch.maxC),
      }
    })
}

/* ---------- Nightclub ---------- */

export interface PromoterStats {
  promoterId: string
  events: number
  /** Entries on finished nights, cancellations left out. */
  registrations: number
  arrivals: number
  noShows: number
  noShowRate: number
  /** Guests through the door, plus-ones included. */
  guests: number
}

/** A promoter's lists are flagged from this no-show rate, once they hold enough names to judge by. */
export const PROMOTER_NO_SHOW_ALERT = { rate: 0.35, minRegistrations: 50 }

export const isPromoterFlagged = (stats: Pick<PromoterStats, 'registrations' | 'noShowRate'>) =>
  stats.registrations >= PROMOTER_NO_SHOW_ALERT.minRegistrations && stats.noShowRate >= PROMOTER_NO_SHOW_ALERT.rate

const finishedEvents = (events: ClubEvent[], asOf: Date) => new Set(events.filter((event) => event.endsAt <= asOf).map((event) => event.id))

/** Each promoter's guest lists on the nights that have finished. */
export function promoterStats(world: DemoWorld, unitId: string, asOf: Date): PromoterStats[] {
  const club = world.nightclubs[unitId]
  if (!club) return []
  const finished = finishedEvents(club.events, asOf)
  const byPromoter = new Map<string, GuestListEntry[]>()
  for (const entry of club.entries) {
    if (!entry.promoterId || !finished.has(entry.eventId) || entry.status === 'cancelled') continue
    byPromoter.set(entry.promoterId, [...(byPromoter.get(entry.promoterId) ?? []), entry])
  }
  return club.promoters.map((promoter) => {
    const entries = byPromoter.get(promoter.id) ?? []
    const arrived = entries.filter((entry) => entry.status === 'checked-in')
    const noShows = entries.filter((entry) => entry.status === 'no-show').length
    return {
      promoterId: promoter.id,
      events: club.events.filter((event) => finished.has(event.id) && event.promoterIds.includes(promoter.id)).length,
      registrations: entries.length,
      arrivals: arrived.length,
      noShows,
      noShowRate: entries.length > 0 ? noShows / entries.length : 0,
      guests: arrived.reduce((total, entry) => total + 1 + entry.plusOnes, 0),
    }
  })
}

/** People through the door of one event: tickets scanned, guest-list arrivals with their plus-ones, and VIP parties that arrived. */
export function eventAttendance(club: NightclubData, eventId: string): number {
  let attendance = 0
  for (const qty of Object.values(club.ticketing.find((entry) => entry.eventId === eventId)?.scanned ?? {})) attendance += qty
  for (const entry of club.entries) if (entry.eventId === eventId && entry.status === 'checked-in') attendance += 1 + entry.plusOnes
  for (const table of club.vipReservations) if (table.eventId === eventId && (table.status === 'arrived' || table.status === 'completed')) attendance += table.partySize
  return attendance
}

export interface StockCover {
  item: StockItem
  onHand: number
  need: number
  /** On hand as a share of the forecast need. Below 1 means it runs out. */
  cover: number
}

export const onHandOf = (item: StockItem) => Object.values(item.balances).reduce((total, qty) => total + qty, 0)

/** Bar stock against what the events up to the next Saturday are forecast to pour. */
export function eventStockCover(world: DemoWorld, unitId: string, asOf: Date): { tonight: boolean; rows: StockCover[] } | null {
  const forecast = eventStockForecast(world, unitId, asOf)
  if (!forecast) return null
  const rows: StockCover[] = []
  for (const item of world.stockItems) {
    if (item.unitId !== unitId) continue
    const need = forecast.need.get(item.id) ?? 0
    if (need <= 0) continue
    const onHand = onHandOf(item)
    rows.push({ item, onHand, need, cover: onHand / need })
  }
  return { tonight: forecast.tonight, rows: rows.sort((a, b) => a.cover - b.cover) }
}
