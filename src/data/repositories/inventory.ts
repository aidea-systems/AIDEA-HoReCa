import { formatDayMonth } from '@/core/format/dates'

import { countVariances, eventStockCover, onHandOf } from '../domain/analysis'
import { priceHistory, theoreticalUsageBetween } from '../domain/costing'
import type { StockCount, StockItem, StockLocationKind, StockMovement } from '../types/shared'
import type { DemoWorld } from '../types/world'
import { nextId } from '../store'
import type { SeverityView } from './links'
import { ActionError, found, read, round2, sumOf, unitOf, write } from './runtime'

const DAY = 86_400_000

/* ---------- Views ---------- */

export interface StockItemView {
  id: string
  key: string
  name: string
  category: string
  unit: string
  /** Current cost per unit, EUR. */
  cost: number
  onHand: number
  value: number
  par: number
  reorderPoint: number
  /** At or below the reorder point. */
  low: boolean
  supplierName?: string
  byLocation: { locationId: string; locationName: string; qty: number }[]
  perishable: boolean
  /** Theoretical or typical use per trading day. */
  dailyUsage: number
  /** How many trading days the stock on hand lasts. null when nothing is used. */
  daysOfCover: number | null
  /** What the latest count could not account for. Absent when the count agreed with the books. */
  variance?: StockVarianceView
  /** Pack-specific extras, shown as extra columns where a pack asks for them. */
  vintage?: number
  linenState?: string
}

/** A count line that disagreed with the books. */
export interface StockVarianceView {
  countedAt: Date
  /** Expected less counted: positive when stock is missing. */
  missing: number
  /** The missing stock at cost, EUR. */
  value: number
  /** Missing as a share of the theoretical use in the period. null when no recipe draws on the item. */
  ofUsage: number | null
}

export interface StockMovementView {
  id: string
  at: Date
  type: 'receipt' | 'usage' | 'waste' | 'transfer-in' | 'transfer-out' | 'count-adjustment' | 'issue'
  itemId: string
  itemName: string
  unit: string
  /** Signed: receipts are positive, use and waste negative. */
  qty: number
  /** The movement at cost, EUR. Signed like the quantity. */
  value: number
  locationName: string
  reference?: string
  note?: string
  by?: string
}

export interface StockItemDetailView extends StockItemView {
  /** Newest first. */
  movements: StockMovementView[]
  priceHistory: { from: Date; price: number }[]
}

export interface StockTransferView {
  id: string
  at: Date
  from: string
  to: string
  status: 'requested' | 'in-transit' | 'received'
  by: string
  lines: { itemId: string; name: string; qty: number; unit: string }[]
  eventId?: string
}

export interface StockAlertView {
  id: string
  /** `forecast`: the coming events are forecast to use more than is on hand. `allocation`: stock handed out for an event was never counted back. */
  kind: 'out-of-stock' | 'low-stock' | 'variance' | 'forecast' | 'allocation'
  severity: SeverityView
  /** What it is about: a stock item, or the event whose allocation it is. */
  subject: string
  /** The record it opens on the stock screen: a stock item from `?record=`, an event's allocation from `?allocation=`. */
  record: { param: 'record' | 'allocation'; id: string }
  /** One sentence. */
  sentence: string
  detail: string
  at: Date
}

/** Stock handed out to the outlets of a unit for one event, and what came back (nightclub PRD 21.3). */
export interface EventAllocationView {
  /** The event's id: an allocation is opened by its event. */
  id: string
  eventName: string
  /** The business date of the event: a night that ends at 05:00 belongs to the day it began. */
  date: Date
  status: 'allocated' | 'reconciled' | 'not reconciled'
  reconciledAt?: Date
  outlets: string[]
  items: number
  /** Everything handed out, at cost, EUR. */
  allocatedValue: number
  /** Handed out less returned, at cost. null until the closing count. */
  usedValue: number | null
  lines: EventAllocationLineView[]
}

export interface EventAllocationLineView {
  itemId: string
  name: string
  unit: string
  outlet: string
  allocated: number
  /** null until the closing count. */
  returned: number | null
  used: number | null
  /** What was used, at cost. null until the closing count. */
  usedValue: number | null
}

export interface StockLocationView {
  id: string
  name: string
  kind: StockLocationKind
  items: number
  lastCountedAt?: Date
}

export interface StockCountSheetView {
  unitId: string
  location: { id: string; name: string }
  /** The count this one would close the period from. */
  periodStart: Date
  lines: { itemId: string; name: string; category: string; unit: string; expected: number }[]
}

export interface StockCountLineView {
  itemId: string
  name: string
  unit: string
  expected: number
  counted: number
  /** Counted less expected: negative when stock is missing. */
  variance: number
  /** The variance at cost, EUR. */
  varianceValue: number
  /** Theoretical use in the period, from sales and recipes. */
  usage: number
  /** Missing stock as a share of that use. null when the item is in no recipe. */
  ofUsage: number | null
}

export interface StockCountView {
  id: string
  unitId: string
  location: { id: string; name: string }
  countedAt: Date
  periodStart: Date
  by: string
  lines: StockCountLineView[]
  /** Value of the stock the count could not find, EUR. */
  missingValue: number
  /** Value of the stock found beyond what the books expected, EUR. */
  surplusValue: number
}

/* ---------- Helpers ---------- */

const locationsOf = (world: DemoWorld, unitId: string) => world.stockLocations.filter((location) => location.unitId === unitId)

const itemCount = (count: number) => `${count} ${count === 1 ? 'item' : 'items'}`

const lastCountAt = (world: DemoWorld, locationId: string): StockCount | undefined =>
  world.stockCounts.filter((count) => count.locationId === locationId).sort((a, b) => b.countedAt.getTime() - a.countedAt.getTime())[0]

function toCountView(world: DemoWorld, count: StockCount): StockCountView {
  const items = new Map(world.stockItems.filter((item) => item.unitId === count.unitId).map((item) => [item.id, item]))
  const location = world.stockLocations.find((entry) => entry.id === count.locationId)
  const lines = count.lines.map((line): StockCountLineView => {
    const item = items.get(line.itemId)
    const variance = round2(line.counted - line.expected)
    return {
      itemId: line.itemId,
      name: item?.name ?? 'Item',
      unit: item?.unit ?? '',
      expected: line.expected,
      counted: line.counted,
      variance,
      varianceValue: round2(variance * (item?.cost ?? 0)),
      usage: line.usage,
      ofUsage: line.usage > 0 ? -variance / line.usage : null,
    }
  })
  return {
    id: count.id,
    unitId: count.unitId,
    location: { id: count.locationId, name: location?.name ?? 'Stock location' },
    countedAt: count.countedAt,
    periodStart: count.periodStart,
    by: count.by,
    lines,
    missingValue: round2(-sumOf(lines.filter((line) => line.varianceValue < 0), (line) => line.varianceValue)),
    surplusValue: round2(sumOf(lines.filter((line) => line.varianceValue > 0), (line) => line.varianceValue)),
  }
}

/** Builds stock item views for one unit: the lookups are made once. */
function itemViewer(world: DemoWorld, unitId: string): (item: StockItem) => StockItemView {
  const locations = new Map(locationsOf(world, unitId).map((location) => [location.id, location.name]))
  const suppliers = new Map(world.suppliers.map((supplier) => [supplier.id, supplier.name]))
  const variances = new Map<string, StockVarianceView>()
  for (const row of countVariances(world, unitId)) {
    const known = variances.get(row.item.id)
    // An item kept in several places: its variances add up.
    variances.set(row.item.id, {
      countedAt: row.count.countedAt,
      missing: round2((known?.missing ?? 0) + row.missing),
      value: round2((known?.value ?? 0) + row.value),
      ofUsage: row.line.usage > 0 ? row.missing / row.line.usage : (known?.ofUsage ?? null),
    })
  }
  // Linen in circulation is kept apart from the stock on the shelf: where every piece is right now.
  const linen = new Map((world.hotels[unitId]?.linen ?? []).map((line) => [line.itemKey, `${line.clean} clean · ${line.inUse} in use · ${line.atLaundry} at laundry`]))
  return (item) => {
    const onHand = round2(onHandOf(item))
    return {
      id: item.id,
      key: item.key,
      name: item.name,
      category: item.category,
      unit: item.unit,
      cost: item.cost,
      onHand,
      value: round2(onHand * item.cost),
      par: item.par,
      reorderPoint: item.reorderPoint,
      low: onHand <= item.reorderPoint,
      supplierName: item.supplierId ? suppliers.get(item.supplierId) : undefined,
      byLocation: Object.entries(item.balances).map(([locationId, qty]) => ({ locationId, locationName: locations.get(locationId) ?? 'Stock location', qty })),
      perishable: item.perishable,
      dailyUsage: item.dailyUsage,
      daysOfCover: item.dailyUsage > 0 ? onHand / item.dailyUsage : null,
      variance: variances.get(item.id),
      vintage: item.vintage,
      linenState: linen.get(item.key),
    }
  }
}

function movementViewer(world: DemoWorld, unitId: string): (movement: StockMovement) => StockMovementView {
  const items = new Map(world.stockItems.filter((item) => item.unitId === unitId).map((item) => [item.id, item]))
  const locations = new Map(locationsOf(world, unitId).map((location) => [location.id, location.name]))
  return (movement) => {
    const item = items.get(movement.itemId)
    return {
      id: movement.id,
      at: movement.at,
      type: movement.type,
      itemId: movement.itemId,
      itemName: item?.name ?? 'Item',
      unit: item?.unit ?? '',
      qty: movement.qty,
      value: round2(movement.qty * (item?.cost ?? 0)),
      locationName: locations.get(movement.locationId) ?? 'Stock location',
      reference: movement.reference,
      note: movement.note,
      by: movement.by,
    }
  }
}

/* ---------- Reads ---------- */

/** The stock list of a unit: what is on hand, where, and what is running low. */
export function listStockItems(unitId: string): Promise<StockItemView[]> {
  return read((world) => {
    unitOf(world, unitId)
    return world.stockItems
      .filter((item) => item.unitId === unitId)
      .map(itemViewer(world, unitId))
      .sort((a, b) => a.category.localeCompare(b.category) || a.name.localeCompare(b.name))
  })
}

/** One stock item with its movements, newest first, and its price history. */
export function getStockItem(itemId: string): Promise<StockItemDetailView> {
  return read((world) => {
    const item = found(world.stockItems.find((entry) => entry.id === itemId), 'The stock item')
    const toMovement = movementViewer(world, item.unitId)
    return {
      ...itemViewer(world, item.unitId)(item),
      movements: world.stockMovements
        .filter((movement) => movement.itemId === item.id)
        .sort((a, b) => b.at.getTime() - a.at.getTime())
        .slice(0, 40)
        .map(toMovement),
      priceHistory: priceHistory(world, item).map((price) => ({ from: price.from, price: price.price })),
    }
  })
}

/** Stock movements of a unit over the last `days` days, newest first. */
export function listStockMovements(unitId: string, days = 14): Promise<StockMovementView[]> {
  return read((world, { asOf }) => {
    unitOf(world, unitId)
    const since = asOf.getTime() - days * DAY
    return world.stockMovements
      .filter((movement) => movement.unitId === unitId && movement.at.getTime() >= since)
      .sort((a, b) => b.at.getTime() - a.at.getTime())
      .map(movementViewer(world, unitId))
  })
}

/** Transfers between the stock locations of a unit, newest first. */
export function listStockTransfers(unitId: string): Promise<StockTransferView[]> {
  return read((world) => {
    unitOf(world, unitId)
    const items = new Map(world.stockItems.filter((item) => item.unitId === unitId).map((item) => [item.id, item]))
    const locations = new Map(locationsOf(world, unitId).map((location) => [location.id, location.name]))
    return world.stockTransfers
      .filter((transfer) => transfer.unitId === unitId)
      .sort((a, b) => b.at.getTime() - a.at.getTime())
      .map((transfer) => ({
        id: transfer.id,
        at: transfer.at,
        from: locations.get(transfer.fromLocationId) ?? 'Stock location',
        to: locations.get(transfer.toLocationId) ?? 'Stock location',
        status: transfer.status,
        by: transfer.by,
        lines: transfer.lines.map((line) => ({ itemId: line.itemId, name: items.get(line.itemId)?.name ?? 'Item', qty: line.qty, unit: items.get(line.itemId)?.unit ?? '' })),
        eventId: transfer.eventId,
      }))
  })
}

/**
 * What the stock list wants someone to look at: items that ran out, items at or
 * below their reorder point, and count lines the books cannot explain. A count
 * line is flagged from `varianceShare` of the expected use upward. Where stock
 * is handed out per event, also the items the coming events are forecast to
 * use up, and allocations nobody counted back.
 */
export function listStockAlerts(unitId: string, options: { varianceShare: number }): Promise<StockAlertView[]> {
  return read((world, { asOf }) => {
    unitOf(world, unitId)
    const alerts: StockAlertView[] = []
    const itemRecord = (itemId: string) => ({ param: 'record' as const, id: itemId })
    for (const row of countVariances(world, unitId)) {
      if (row.value < 5 || row.ofUsage < options.varianceShare) continue
      alerts.push({
        id: `variance:${row.item.id}`,
        kind: 'variance',
        severity: 'warning',
        subject: row.item.name,
        record: itemRecord(row.item.id),
        sentence: `${row.item.name}: ${Math.round(row.ofUsage * 100)}% of the period's use is not accounted for`,
        detail: `${round2(row.missing)} ${row.item.unit} missing at the last count, worth ${round2(row.value).toFixed(2)} EUR`,
        at: row.count.countedAt,
      })
    }
    for (const item of world.stockItems) {
      if (item.unitId !== unitId) continue
      const onHand = round2(onHandOf(item))
      if (onHand > item.reorderPoint) continue
      const out = onHand <= 0
      const cover = item.dailyUsage > 0 ? onHand / item.dailyUsage : null
      alerts.push({
        id: `${out ? 'out' : 'low'}:${item.id}`,
        kind: out ? 'out-of-stock' : 'low-stock',
        severity: out ? 'critical' : 'info',
        subject: item.name,
        record: itemRecord(item.id),
        sentence: out ? `${item.name} is out of stock` : `${item.name} is below its reorder point`,
        detail: `${onHand} ${item.unit} on hand, reorder at ${item.reorderPoint} ${item.unit}${cover !== null && !out ? `, about ${cover < 1 ? 'less than a day' : `${Math.round(cover)} ${Math.round(cover) === 1 ? 'day' : 'days'}`} left` : ''}`,
        at: asOf,
      })
    }
    const cover = eventStockCover(world, unitId, asOf)
    for (const row of cover?.rows ?? []) {
      if (row.cover >= 1) break
      alerts.push({
        id: `forecast:${row.item.id}`,
        kind: 'forecast',
        severity: cover?.tonight ? 'critical' : 'warning',
        subject: row.item.name,
        record: itemRecord(row.item.id),
        sentence: `${row.item.name} is predicted to run out ${cover?.tonight ? 'tonight' : 'before Saturday'}`,
        detail: `${round2(row.onHand)} ${row.item.unit} on hand, the coming events are forecast to use about ${Math.ceil(row.need)} ${row.item.unit}`,
        at: world.sales[unitId]?.importedThrough ?? asOf,
      })
    }
    const club = world.nightclubs[unitId]
    for (const stock of club?.eventStock ?? []) {
      if (stock.status !== 'not reconciled') continue
      const event = club?.events.find((entry) => entry.id === stock.eventId)
      if (!event) continue
      alerts.push({
        id: `allocation:${event.id}`,
        kind: 'allocation',
        severity: 'warning',
        subject: event.name,
        record: { param: 'allocation', id: event.id },
        sentence: `Event stock of ${event.name} on ${formatDayMonth(event.businessDate)} is not reconciled`,
        detail: `${itemCount(new Set(stock.lines.map((line) => line.itemId)).size)} handed out to the bars and never counted back`,
        at: event.endsAt,
      })
    }
    const rank = { critical: 0, warning: 1, info: 2 }
    return alerts.sort((a, b) => rank[a.severity] - rank[b.severity] || a.subject.localeCompare(b.subject))
  })
}

/** Stock handed out per event, the coming and the latest first. Empty where a unit does not allocate stock to events. */
export function listEventAllocations(unitId: string): Promise<EventAllocationView[]> {
  return read((world) => {
    unitOf(world, unitId)
    const club = world.nightclubs[unitId]
    if (!club) return []
    const items = new Map(world.stockItems.filter((item) => item.unitId === unitId).map((item) => [item.id, item]))
    const outlets = new Map(club.bars.map((bar) => [bar.id, bar.name]))
    return club.eventStock
      .flatMap((stock): EventAllocationView[] => {
        const event = club.events.find((entry) => entry.id === stock.eventId)
        if (!event) return []
        const lines = stock.lines.map((line): EventAllocationLineView => {
          const item = items.get(line.itemId)
          const used = line.returned === undefined ? null : round2(line.allocated - line.returned)
          return {
            itemId: line.itemId,
            name: item?.name ?? 'Item',
            unit: item?.unit ?? '',
            outlet: outlets.get(line.barId) ?? 'Outlet',
            allocated: line.allocated,
            returned: line.returned ?? null,
            used,
            usedValue: used === null ? null : round2(used * (item?.cost ?? 0)),
          }
        })
        const counted = lines.every((line) => line.usedValue !== null)
        return [
          {
            id: event.id,
            eventName: event.name,
            date: event.businessDate,
            status: stock.status,
            reconciledAt: stock.reconciledAt,
            outlets: [...new Set(lines.map((line) => line.outlet))],
            items: new Set(lines.map((line) => line.itemId)).size,
            allocatedValue: round2(sumOf(stock.lines, (line) => line.allocated * (items.get(line.itemId)?.cost ?? 0))),
            usedValue: counted ? round2(sumOf(lines, (line) => line.usedValue ?? 0)) : null,
            lines: lines.sort((a, b) => a.outlet.localeCompare(b.outlet) || a.name.localeCompare(b.name)),
          },
        ]
      })
      .sort((a, b) => b.date.getTime() - a.date.getTime())
  })
}

/** Where a unit keeps stock, and when each place was last counted. */
export function listStockLocations(unitId: string): Promise<StockLocationView[]> {
  return read((world) => {
    unitOf(world, unitId)
    return locationsOf(world, unitId).map((location) => ({
      id: location.id,
      name: location.name,
      kind: location.kind,
      items: world.stockItems.filter((item) => item.unitId === unitId && item.balances[location.id] !== undefined).length,
      lastCountedAt: lastCountAt(world, location.id)?.countedAt,
    }))
  })
}

/** The sheet for counting one location: every item kept there and what the books expect. */
export function getStockCountSheet(unitId: string, locationId: string): Promise<StockCountSheetView> {
  return read((world, { now }) => {
    const location = found(locationsOf(world, unitId).find((entry) => entry.id === locationId), 'The stock location')
    return {
      unitId,
      location: { id: location.id, name: location.name },
      periodStart: lastCountAt(world, location.id)?.countedAt ?? new Date(now.getTime() - 7 * DAY),
      lines: world.stockItems
        .filter((item) => item.unitId === unitId && item.balances[location.id] !== undefined)
        .map((item) => ({ itemId: item.id, name: item.name, category: item.category, unit: item.unit, expected: round2(item.balances[location.id]) }))
        .sort((a, b) => a.category.localeCompare(b.category) || a.name.localeCompare(b.name)),
    }
  })
}

/** Stock counts of a unit with their variances, newest first. */
export function listStockCounts(unitId: string): Promise<StockCountView[]> {
  return read((world) =>
    world.stockCounts
      .filter((count) => count.unitId === unitId)
      .sort((a, b) => b.countedAt.getTime() - a.countedAt.getTime())
      .map((count) => toCountView(world, count)),
  )
}

/* ---------- Demo actions (spec 7.5) ---------- */

/**
 * Records a stock count of one location. The variance of every line is worked
 * out against what the books expected, the books are set to what was counted,
 * and the count comes back with its variances.
 */
export function recordStockCount(input: { unitId: string; locationId: string; by: string; lines: { itemId: string; counted: number }[] }): Promise<StockCountView> {
  return write((world, { now }) => {
    const unit = unitOf(world, input.unitId)
    const location = found(locationsOf(world, unit.id).find((entry) => entry.id === input.locationId), 'The stock location')
    if (input.lines.length === 0) throw new ActionError('Count at least one item.')
    const periodStart = lastCountAt(world, location.id)?.countedAt ?? new Date(now.getTime() - 7 * DAY)
    const usage = theoreticalUsageBetween(world, unit, periodStart, now)

    const count: StockCount = { id: nextId(world, 'cnt'), unitId: unit.id, locationId: location.id, countedAt: now, periodStart, by: input.by, lines: [] }
    for (const line of input.lines) {
      const item = found(world.stockItems.find((entry) => entry.id === line.itemId && entry.unitId === unit.id), 'The stock item')
      if (!(line.counted >= 0)) throw new ActionError(`Enter the quantity counted for ${item.name}.`)
      const expected = round2(item.balances[location.id] ?? 0)
      const counted = round2(line.counted)
      count.lines.push({ itemId: item.id, expected, counted, usage: round2(usage.get(item.id) ?? 0) })
      if (counted !== expected) {
        world.stockMovements.push({ id: nextId(world, 'mov'), unitId: unit.id, itemId: item.id, locationId: location.id, at: now, type: 'count-adjustment', qty: round2(counted - expected), reference: count.id, note: 'Stock count', by: input.by })
      }
      item.balances[location.id] = counted
    }
    world.stockCounts.push(count)
    return toCountView(world, count)
  })
}
