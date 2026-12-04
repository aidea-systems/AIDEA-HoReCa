import { onHandOf } from '../domain/analysis'
import { theoreticalUsageBetween } from '../domain/costing'
import type { StockCount, StockItem, StockLocationKind } from '../types/shared'
import type { DemoWorld } from '../types/world'
import { nextId } from '../store'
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

/* ---------- Reads ---------- */

/** The stock list of a unit: what is on hand, where, and what is running low. */
export function listStockItems(unitId: string): Promise<StockItemView[]> {
  return read((world) => {
    unitOf(world, unitId)
    const locations = new Map(locationsOf(world, unitId).map((location) => [location.id, location.name]))
    const suppliers = new Map(world.suppliers.map((supplier) => [supplier.id, supplier.name]))
    return world.stockItems
      .filter((item) => item.unitId === unitId)
      .map((item: StockItem) => {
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
        }
      })
      .sort((a, b) => a.category.localeCompare(b.category) || a.name.localeCompare(b.name))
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
