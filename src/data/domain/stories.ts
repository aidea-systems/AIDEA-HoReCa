import type { DataCategory } from '../types/shared'
import type { DemoWorld } from '../types/world'
import {
  costShift,
  countVariances,
  eventStockCover,
  noShowByWeekday,
  overdueWorkOrders,
  promoterStats,
  recentPriceChanges,
  roomConsumption,
  temperatureWatch,
} from './analysis'

/**
 * The exceptions feed (spec 7.4). Nothing here is stored: each exception is
 * found in the records every time the feed is read, so a demo action that
 * changes a record changes the feed. The generators plant the records.
 */

export type ExceptionKind =
  | 'maintenance-overdue'
  | 'room-out-of-order'
  | 'consumption-above-standard'
  | 'stock-variance'
  | 'import-failed'
  | 'supplier-price-rise'
  | 'no-show-rate'
  | 'temperature-overdue'
  | 'event-stock-unreconciled'
  | 'promoter-no-show'
  | 'stock-out-forecast'

export type ExceptionTarget = { kind: 'unit'; path: string } | { kind: 'admin'; screen: 'organization' | 'users' | 'modules' | 'integrations' }

export interface Exception {
  id: string
  kind: ExceptionKind
  severity: 'critical' | 'warning' | 'info'
  unitId: string
  /** One sentence. */
  sentence: string
  /** When it started. */
  at: Date
  /** Where it leads, and where to go instead when the reader may not open that. */
  target: ExceptionTarget
  fallback?: ExceptionTarget
  category: DataCategory
  /** The figure the sentence quotes, for the screens and the tests: a count or a percentage. */
  value?: number
  /** The record behind it, when there is one. */
  recordId?: string
  /** Set when only people who may do this are told, whatever else they may open. */
  requires?: { action: 'approve' | 'manage'; module: string }
}

/** Thresholds. Below them a finding stays on its own screen and out of the feed. */
const LIMITS = {
  overdueWorkOrders: 3,
  consumptionAbove: 0.1,
  varianceOfUsage: 0.05,
  varianceValue: 5,
  priceRise: 0.08,
  noShowRate: 0.1,
  promoterNoShow: 0.35,
  stockCover: 0.9,
}

const WEEKDAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday']
const DAY = 86_400_000

/** "Shampoo 30 ml" is "shampoo"; "Vodka 0.7 L" is "vodka". */
const plainName = (name: string) => name.replace(/\s+\d.*$/, '').toLowerCase()
const capital = (text: string) => text.charAt(0).toUpperCase() + text.slice(1)
const percent = (ratio: number) => Math.round(ratio * 100)

/** The word every one of these names shares: "beef" for four cuts of beef. */
function commonWord(names: string[]): string | undefined {
  const [first, ...rest] = names.map((name) => name.toLowerCase().split(/\s+/))
  return first?.find((word) => word.length > 2 && rest.every((words) => words.includes(word)))
}

export function listExceptions(world: DemoWorld): Exception[] {
  // The world is a picture of one moment; the stories are read as of that moment.
  const asOf = world.anchor
  const exceptions: Exception[] = []

  for (const unit of world.units) {
    const add = (exception: Omit<Exception, 'id' | 'unitId'> & { key?: string }) => {
      const { key, ...rest } = exception
      exceptions.push({ id: `${rest.kind}:${unit.id}${key ? `:${key}` : ''}`, unitId: unit.id, ...rest })
    }

    /* Maintenance work past its due date. */
    const overdue = overdueWorkOrders(world, unit.id, asOf)
    if (overdue.length >= LIMITS.overdueWorkOrders) {
      add({
        kind: 'maintenance-overdue',
        severity: overdue.length >= 5 ? 'critical' : 'warning',
        sentence: `${overdue.length} maintenance work orders overdue`,
        at: new Date(Math.max(...overdue.map((order) => order.dueAt.getTime()))),
        target: { kind: 'unit', path: 'maintenance' },
        category: 'operational',
        value: overdue.length,
      })
    }

    const hotel = world.hotels[unit.id]
    if (hotel) {
      /* Rooms that cannot be sold. */
      for (const room of hotel.rooms) {
        if (room.status !== 'out-of-order') continue
        add({
          key: room.number,
          kind: 'room-out-of-order',
          severity: 'warning',
          sentence: `Room ${room.number} is out of order`,
          at: room.outOfOrder?.since ?? asOf,
          target: { kind: 'unit', path: 'rooms' },
          category: 'operational',
          recordId: room.id,
        })
      }
      /* Amenities used against the room standard. */
      for (const row of roomConsumption(world, unit.id)) {
        if (row.expected < 50 || row.variance < LIMITS.consumptionAbove) continue
        const item = world.stockItems.find((entry) => entry.unitId === unit.id && entry.key === row.itemKey)
        add({
          key: `${row.floor}:${row.itemKey}`,
          kind: 'consumption-above-standard',
          severity: 'info',
          sentence: `${capital(plainName(item?.name ?? row.itemKey))} consumption on floor ${row.floor} is ${percent(row.variance)}% above standard`,
          at: world.today,
          target: { kind: 'unit', path: 'room-standards' },
          category: 'operational',
          value: percent(row.variance),
          recordId: item?.id,
        })
      }
    }

    /* Stock that the last count cannot account for: the worst item of the unit. */
    const variance = countVariances(world, unit.id).find((row) => row.ofUsage >= LIMITS.varianceOfUsage && row.value >= LIMITS.varianceValue)
    if (variance) {
      add({
        kind: 'stock-variance',
        severity: 'warning',
        sentence: `Unexplained ${plainName(variance.item.name)} variance of ${percent(variance.ofUsage)}% this week`,
        at: variance.count.countedAt,
        target: { kind: 'unit', path: 'inventory' },
        category: 'operational',
        value: percent(variance.ofUsage),
        recordId: variance.item.id,
      })
    }

    /* A failed import: the figures of the unit are going stale. */
    for (const integration of world.integrations) {
      if (integration.unitId !== unit.id || integration.status !== 'failed') continue
      const failures = integration.runs.filter((run) => run.status === 'failed' && run.at > integration.lastSuccessAt)
      add({
        key: integration.kind,
        kind: 'import-failed',
        severity: 'critical',
        sentence: `${integration.kind === 'pos' ? 'POS' : capital(integration.kind)} import failed`,
        at: failures.length > 0 ? new Date(Math.min(...failures.map((run) => run.at.getTime()))) : integration.lastSuccessAt,
        target: { kind: 'admin', screen: 'integrations' },
        fallback: { kind: 'unit', path: '' },
        category: 'operational',
        recordId: integration.id,
      })
    }

    /* A supplier that raised its prices, and what that does to the cost of goods. */
    const rises = recentPriceChanges(world, unit.id, asOf).filter((change) => change.change >= LIMITS.priceRise)
    for (const supplier of new Set(rises.map((change) => change.supplier))) {
      const affected = rises.filter((change) => change.supplier === supplier)
      const average = affected.reduce((total, change) => total + change.change, 0) / affected.length
      const since = new Date(Math.min(...affected.map((change) => change.from.getTime())))
      const shift = costShift(world, unit.id, since)
      const subject = commonWord(affected.map((change) => change.item.name))
      const rising = shift.after > shift.before
      add({
        key: supplier.id,
        kind: 'supplier-price-rise',
        severity: 'warning',
        sentence: `${subject ? `${capital(subject)} supplier` : supplier.name} raised prices ${percent(average)}%${rising ? `; ${unit.industry === 'restaurant' ? 'food cost' : 'cost of goods'} is rising` : ''}`,
        at: since,
        target: { kind: 'unit', path: 'recipes' },
        fallback: { kind: 'unit', path: 'procurement' },
        category: 'operational',
        value: percent(average),
        recordId: supplier.id,
      })
    }

    if (world.restaurants[unit.id]) {
      /* A weekday that loses too many tables to no-shows. */
      for (const row of noShowByWeekday(world, unit.id, asOf)) {
        if (row.reservations < 40 || row.rate < LIMITS.noShowRate) continue
        add({
          key: String(row.weekday),
          kind: 'no-show-rate',
          severity: 'info',
          sentence: `${WEEKDAYS[row.weekday]} no-show rate is ${percent(row.rate)}%`,
          at: world.today,
          target: { kind: 'unit', path: 'reservations' },
          category: 'operational',
          value: percent(row.rate),
        })
      }
      /* Cold storage that has not been checked in time. */
      for (const watch of temperatureWatch(world, unit.id, asOf)) {
        if (!watch.overdue || !watch.dueAt) continue
        add({
          key: watch.equipment.id,
          kind: 'temperature-overdue',
          severity: 'critical',
          sentence: `Temperature check overdue on the ${watch.equipment.name.toLowerCase()}`,
          at: watch.dueAt,
          target: { kind: 'unit', path: 'food-safety' },
          category: 'operational',
          recordId: watch.equipment.id,
        })
      }
    }

    const club = world.nightclubs[unit.id]
    if (club) {
      /* Event stock that was handed out and never counted back. */
      for (const stock of club.eventStock) {
        if (stock.status !== 'not reconciled') continue
        const event = club.events.find((entry) => entry.id === stock.eventId)
        if (!event) continue
        const recent = asOf.getTime() - event.endsAt.getTime() < 8 * DAY
        add({
          key: event.id,
          kind: 'event-stock-unreconciled',
          severity: 'warning',
          sentence: recent ? `Last ${WEEKDAYS[event.businessDate.getDay()]}'s event stock is not reconciled` : `Event stock for ${event.name} is not reconciled`,
          at: event.endsAt,
          target: { kind: 'unit', path: 'inventory' },
          category: 'operational',
          recordId: event.id,
        })
      }
      /* A promoter whose guests do not turn up. */
      for (const stats of promoterStats(world, unit.id, asOf)) {
        if (stats.registrations < 50 || stats.noShowRate < LIMITS.promoterNoShow) continue
        const promoter = club.promoters.find((entry) => entry.id === stats.promoterId)
        add({
          key: stats.promoterId,
          kind: 'promoter-no-show',
          severity: 'info',
          sentence: `Guest-list no-show rate of promoter ${promoter?.name ?? 'unknown'} is ${percent(stats.noShowRate)}%`,
          at: world.today,
          target: { kind: 'unit', path: 'promoters' },
          category: 'operational',
          value: percent(stats.noShowRate),
          recordId: stats.promoterId,
          // A promoter's figures are for the people who manage promoters, never for another promoter.
          requires: { action: 'manage', module: 'promoters' },
        })
      }
      /* Bar stock that will not last until the end of Saturday: the shortest one. */
      const cover = eventStockCover(world, unit.id, asOf)
      const short = cover?.rows.find((row) => row.cover < LIMITS.stockCover)
      if (cover && short) {
        add({
          kind: 'stock-out-forecast',
          severity: cover.tonight ? 'critical' : 'warning',
          sentence: `${capital(plainName(short.item.name))} predicted to run out ${cover.tonight ? 'tonight' : 'before Saturday'}`,
          at: world.sales[unit.id]?.importedThrough ?? asOf,
          target: { kind: 'unit', path: 'inventory' },
          category: 'operational',
          value: percent(short.cover),
          recordId: short.item.id,
        })
      }
    }
  }

  const rank = { critical: 0, warning: 1, info: 2 }
  return exceptions.sort((a, b) => rank[a.severity] - rank[b.severity] || b.at.getTime() - a.at.getTime())
}
