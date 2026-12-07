import { countVariances, onHandOf, roomConsumption } from '../domain/analysis'
import { productCost, productIndex, recipePortionCost } from '../domain/costing'
import { hotelNights, nightKey, roomsAvailable } from '../domain/hotel'
import { dayOfIndex, dayProductQty, dayTotals } from '../domain/sales'
import type { DemoWorld } from '../types/world'
import { read, round2, unitOf } from './runtime'
import { salesImportOf, type SalesImportView } from './sales'

const DAY = 86_400_000

/* ---------- Views ---------- */

/** The data sets a report can be rendered from (spec 8.3: the report catalogue comes from the pack). */
export type ReportDatasetView = 'daily-sales' | 'product-performance' | 'inventory-valuation' | 'stock-variance' | 'waste' | 'recipe-cost' | 'room-revenue' | 'amenity-consumption'

export type ReportCellView = string | number | Date | null

export interface ReportColumnView {
  id: string
  label: string
  /** How the screen writes the value. */
  kind: 'text' | 'date' | 'money' | 'number' | 'percent'
  align?: 'right'
}

export interface ReportTableView {
  dataset: ReportDatasetView
  columns: ReportColumnView[]
  rows: { id: string; cells: Record<string, ReportCellView> }[]
  /** Totals of the columns that add up. */
  totals?: Record<string, ReportCellView>
  /** The column the report can be narrowed by, with the values it holds. */
  filter?: { columnId: string; label: string; options: string[] }
  /** Set when the report covers a period, both ends included. Absent for a report of the state now. */
  period?: { days: number; from: Date; to: Date }
  /** Where the figures come from, and what to keep in mind when reading them. */
  source: string
  note: string
  import?: SalesImportView
  generatedAt: Date
}

/* ---------- Data sets ---------- */

type Built = Pick<ReportTableView, 'columns' | 'rows' | 'totals' | 'filter' | 'period' | 'source' | 'note'>

const optionsOf = (rows: Built['rows'], columnId: string) => [...new Set(rows.map((row) => String(row.cells[columnId] ?? '')))].filter(Boolean).sort()
const quantity = (qty: number, unit: string) => `${Math.round(qty * 100) / 100} ${unit}`.trim()

function dailySales(world: DemoWorld, unitId: string, days: number): Built {
  const cube = world.sales[unitId]
  const rows: Built['rows'] = []
  const totals = { revenue: 0, transactions: 0, items: 0 }
  const to = cube ? cube.days - 2 : -1
  const from = to - days + 1
  if (cube) {
    for (let day = to; day >= Math.max(0, from); day--) {
      const one = dayTotals(cube, day)
      totals.revenue += one.revenue
      totals.transactions += one.transactions
      totals.items += one.items
      rows.push({ id: String(day), cells: { date: dayOfIndex(cube, day), revenue: round2(one.revenue), transactions: one.transactions, average: one.transactions > 0 ? round2(one.revenue / one.transactions) : null, items: one.items } })
    }
  }
  return {
    columns: [
      { id: 'date', label: 'Business date', kind: 'date' },
      { id: 'revenue', label: 'Sales', kind: 'money', align: 'right' },
      { id: 'transactions', label: 'Transactions', kind: 'number', align: 'right' },
      { id: 'average', label: 'Average transaction', kind: 'money', align: 'right' },
      { id: 'items', label: 'Items sold', kind: 'number', align: 'right' },
    ],
    rows,
    totals: { date: 'Total', revenue: round2(totals.revenue), transactions: totals.transactions, average: totals.transactions > 0 ? round2(totals.revenue / totals.transactions) : null, items: totals.items },
    period: cube ? { days, from: dayOfIndex(cube, Math.max(0, from)), to: dayOfIndex(cube, to) } : undefined,
    source: 'POS import',
    note: 'Sales are net of VAT, as imported. The day that is still trading is left out.',
  }
}

function productPerformance(world: DemoWorld, unitId: string, days: number): Built {
  const cube = world.sales[unitId]
  const rows: Built['rows'] = []
  const to = cube ? cube.days - 2 : -1
  const from = to - days + 1
  let revenue = 0
  let cost = 0
  let sold = 0
  if (cube) {
    const qty = new Array<number>(cube.productIds.length).fill(0)
    for (let day = Math.max(0, from); day <= to; day++) dayProductQty(cube, day).forEach((one, index) => (qty[index] += one))
    const products = productIndex(world.products)
    const total = qty.reduce((sum, one, index) => sum + one * cube.prices[index], 0)
    cube.productIds.forEach((productId, index) => {
      const product = products.get(productId)
      if (!product || qty[index] === 0) return
      const unitCost = productCost(world, product)
      const sales = qty[index] * cube.prices[index]
      revenue += sales
      cost += qty[index] * unitCost
      sold += qty[index]
      rows.push({
        id: product.id,
        cells: { product: product.name, category: product.category, qty: qty[index], revenue: round2(sales), share: total > 0 ? sales / total : 0, cost: round2(unitCost), margin: unitCost > 0 && product.price > 0 ? (product.price - unitCost) / product.price : null },
      })
    })
    rows.sort((a, b) => Number(b.cells.revenue) - Number(a.cells.revenue))
  }
  return {
    columns: [
      { id: 'product', label: 'Product', kind: 'text' },
      { id: 'category', label: 'Category', kind: 'text' },
      { id: 'qty', label: 'Quantity sold', kind: 'number', align: 'right' },
      { id: 'revenue', label: 'Sales', kind: 'money', align: 'right' },
      { id: 'share', label: 'Share of sales', kind: 'percent', align: 'right' },
      { id: 'cost', label: 'Est. cost each', kind: 'money', align: 'right' },
      { id: 'margin', label: 'Est. margin', kind: 'percent', align: 'right' },
    ],
    rows,
    totals: { product: 'Total', qty: sold, revenue: round2(revenue), share: 1, margin: revenue > 0 ? (revenue - cost) / revenue : null },
    filter: { columnId: 'category', label: 'Category', options: optionsOf(rows, 'category') },
    period: cube ? { days, from: dayOfIndex(cube, Math.max(0, from)), to: dayOfIndex(cube, to) } : undefined,
    source: 'POS import; recipes and supplier prices for the cost',
    note: 'Margins are estimates: price less the cost of the recipe or of the item as bought, at today\'s supplier prices.',
  }
}

function inventoryValuation(world: DemoWorld, unitId: string): Built {
  const rows: Built['rows'] = world.stockItems
    .filter((item) => item.unitId === unitId)
    .map((item) => {
      const onHand = round2(onHandOf(item))
      return { id: item.id, cells: { item: item.name, category: item.category, onHand: quantity(onHand, item.unit), cost: item.cost, value: round2(onHand * item.cost) } }
    })
    .sort((a, b) => Number(b.cells.value) - Number(a.cells.value))
  return {
    columns: [
      { id: 'item', label: 'Item', kind: 'text' },
      { id: 'category', label: 'Category', kind: 'text' },
      { id: 'onHand', label: 'On hand', kind: 'text', align: 'right' },
      { id: 'cost', label: 'Cost per unit', kind: 'money', align: 'right' },
      { id: 'value', label: 'Value', kind: 'money', align: 'right' },
    ],
    rows,
    totals: { item: 'Total', value: round2(rows.reduce((total, row) => total + Number(row.cells.value), 0)) },
    filter: { columnId: 'category', label: 'Category', options: optionsOf(rows, 'category') },
    source: 'Stock records',
    note: 'Stock on hand now, at the current supplier price of each item.',
  }
}

function stockVariance(world: DemoWorld, unitId: string): Built {
  const rows: Built['rows'] = countVariances(world, unitId).map((row) => ({
    id: `${row.count.id}:${row.item.id}`,
    cells: {
      item: row.item.name,
      category: row.item.category,
      counted: row.count.countedAt,
      expected: quantity(row.line.expected, row.item.unit),
      found: quantity(row.line.counted, row.item.unit),
      value: round2(-row.value),
      ofUsage: row.line.usage > 0 ? row.ofUsage : null,
    },
  }))
  return {
    columns: [
      { id: 'item', label: 'Item', kind: 'text' },
      { id: 'category', label: 'Category', kind: 'text' },
      { id: 'counted', label: 'Counted on', kind: 'date' },
      { id: 'expected', label: 'Expected', kind: 'text', align: 'right' },
      { id: 'found', label: 'Counted', kind: 'text', align: 'right' },
      { id: 'value', label: 'Variance value', kind: 'money', align: 'right' },
      { id: 'ofUsage', label: 'Missing, of use', kind: 'percent', align: 'right' },
    ],
    rows,
    totals: { item: 'Total', value: round2(rows.reduce((total, row) => total + Number(row.cells.value), 0)) },
    filter: { columnId: 'category', label: 'Category', options: optionsOf(rows, 'category') },
    source: 'Stock counts; recipes and POS import for the expected use',
    note: 'The latest count of every item, where the count and the books disagree. A negative value is stock that could not be found.',
  }
}

function waste(world: DemoWorld, unitId: string, days: number, asOf: Date): Built {
  const items = new Map(world.stockItems.filter((item) => item.unitId === unitId).map((item) => [item.id, item]))
  const since = new Date(asOf.getTime() - days * DAY)
  const rows: Built['rows'] = world.stockMovements
    .filter((movement) => movement.unitId === unitId && movement.type === 'waste' && movement.at >= since)
    .sort((a, b) => b.at.getTime() - a.at.getTime())
    .map((movement) => {
      const item = items.get(movement.itemId)
      return { id: movement.id, cells: { date: movement.at, item: item?.name ?? 'Item', category: item?.category ?? '', qty: quantity(-movement.qty, item?.unit ?? ''), value: round2(-movement.qty * (item?.cost ?? 0)), reason: movement.note ?? '', by: movement.by ?? '' } }
    })
  return {
    columns: [
      { id: 'date', label: 'Date', kind: 'date' },
      { id: 'item', label: 'Item', kind: 'text' },
      { id: 'category', label: 'Category', kind: 'text' },
      { id: 'qty', label: 'Quantity', kind: 'text', align: 'right' },
      { id: 'value', label: 'Value', kind: 'money', align: 'right' },
      { id: 'reason', label: 'Reason', kind: 'text' },
      { id: 'by', label: 'Recorded by', kind: 'text' },
    ],
    rows,
    totals: { date: 'Total', value: round2(rows.reduce((total, row) => total + Number(row.cells.value), 0)) },
    filter: { columnId: 'category', label: 'Category', options: optionsOf(rows, 'category') },
    period: { days, from: since, to: asOf },
    source: 'Stock movements recorded as waste',
    note: 'Waste is valued at the current supplier price of each item.',
  }
}

function recipeCost(world: DemoWorld, unitId: string): Built {
  const products = productIndex(world.products)
  const rows: Built['rows'] = world.recipes
    .filter((recipe) => recipe.unitId === unitId)
    .map((recipe) => {
      const product = recipe.productId ? products.get(recipe.productId) : undefined
      const cost = recipePortionCost(world, recipe)
      return {
        id: recipe.id,
        cells: {
          recipe: recipe.name,
          category: product?.category ?? 'Sub-recipe',
          price: product?.price ?? null,
          cost: round2(cost),
          share: product && product.price > 0 ? cost / product.price : null,
          margin: product ? round2(product.price - cost) : null,
          version: `v${recipe.version}`,
        },
      }
    })
    .sort((a, b) => Number(b.cells.share ?? 0) - Number(a.cells.share ?? 0))
  return {
    columns: [
      { id: 'recipe', label: 'Recipe', kind: 'text' },
      { id: 'category', label: 'Category', kind: 'text' },
      { id: 'price', label: 'Price', kind: 'money', align: 'right' },
      { id: 'cost', label: 'Cost per portion', kind: 'money', align: 'right' },
      { id: 'share', label: 'Cost share', kind: 'percent', align: 'right' },
      { id: 'margin', label: 'Est. margin', kind: 'money', align: 'right' },
      { id: 'version', label: 'Version', kind: 'text' },
    ],
    rows,
    filter: { columnId: 'category', label: 'Category', options: optionsOf(rows, 'category') },
    source: 'Recipes and supplier prices; prices from the POS import',
    note: 'Costs are estimates from the ingredients of each recipe at the current supplier prices.',
  }
}

function roomRevenue(world: DemoWorld, unitId: string, days: number): Built {
  const hotel = world.hotels[unitId]
  const nights = hotelNights(world, unitId)
  const rows: Built['rows'] = []
  const totals = { sold: 0, available: 0, roomRevenue: 0, revenue: 0 }
  const to = new Date(world.today.getTime() - DAY)
  if (hotel) {
    for (let back = 1; back <= days; back++) {
      const date = new Date(world.today.getFullYear(), world.today.getMonth(), world.today.getDate() - back)
      const night = nights.get(nightKey(date))
      const sold = night?.roomsSold ?? 0
      const rooms = night?.roomRevenue ?? 0
      const available = roomsAvailable(hotel, date)
      totals.sold += sold
      totals.available += available
      totals.roomRevenue += rooms
      totals.revenue += night?.revenue ?? 0
      rows.push({ id: String(nightKey(date)), cells: { date, sold, occupancy: available > 0 ? sold / available : null, adr: sold > 0 ? round2(rooms / sold) : null, revpar: available > 0 ? round2(rooms / available) : null, roomRevenue: round2(rooms), revenue: round2(night?.revenue ?? 0) } })
    }
  }
  return {
    columns: [
      { id: 'date', label: 'Night', kind: 'date' },
      { id: 'sold', label: 'Rooms sold', kind: 'number', align: 'right' },
      { id: 'occupancy', label: 'Occupancy', kind: 'percent', align: 'right' },
      { id: 'adr', label: 'ADR', kind: 'money', align: 'right' },
      { id: 'revpar', label: 'RevPAR', kind: 'money', align: 'right' },
      { id: 'roomRevenue', label: 'Room revenue', kind: 'money', align: 'right' },
      { id: 'revenue', label: 'Total revenue', kind: 'money', align: 'right' },
    ],
    rows,
    totals: {
      date: 'Total',
      sold: totals.sold,
      occupancy: totals.available > 0 ? totals.sold / totals.available : null,
      adr: totals.sold > 0 ? round2(totals.roomRevenue / totals.sold) : null,
      revpar: totals.available > 0 ? round2(totals.roomRevenue / totals.available) : null,
      roomRevenue: round2(totals.roomRevenue),
      revenue: round2(totals.revenue),
    },
    period: hotel ? { days, from: new Date(world.today.getFullYear(), world.today.getMonth(), world.today.getDate() - days), to } : undefined,
    source: 'PMS import: reservations and guest bills',
    note: 'Revenue is net of VAT and without tourist tax. Tonight is left out: it has not been posted yet.',
  }
}

function amenityConsumption(world: DemoWorld, unitId: string): Built {
  const items = new Map(world.stockItems.filter((item) => item.unitId === unitId).map((item) => [item.key, item]))
  const rows: Built['rows'] = roomConsumption(world, unitId).map((row) => {
    const item = items.get(row.itemKey)
    return {
      id: `${row.floor}:${row.itemKey}`,
      cells: { floor: `Floor ${row.floor}`, item: item?.name ?? row.itemKey, expected: row.expected, actual: row.actual, variance: row.expected > 0 ? row.variance : null, value: round2((row.actual - row.expected) * (item?.cost ?? 0)) },
    }
  })
  return {
    columns: [
      { id: 'floor', label: 'Floor', kind: 'text' },
      { id: 'item', label: 'Item', kind: 'text' },
      { id: 'expected', label: 'Standard', kind: 'number', align: 'right' },
      { id: 'actual', label: 'Used', kind: 'number', align: 'right' },
      { id: 'variance', label: 'Variance', kind: 'percent', align: 'right' },
      { id: 'value', label: 'Variance value', kind: 'money', align: 'right' },
    ],
    rows,
    totals: { floor: 'Total', value: round2(rows.reduce((total, row) => total + Number(row.cells.value), 0)) },
    filter: { columnId: 'floor', label: 'Floor', options: optionsOf(rows, 'floor') },
    source: 'Housekeeping records against the room standards',
    note: 'What housekeeping recorded for every clean, against what the standard of the room type allows. A positive value is use above the standard.',
  }
}

/* ---------- Reads ---------- */

/** One report, rendered as a table. `days` applies to the reports that cover a period. */
export function getReport(unitId: string, dataset: ReportDatasetView, options: { days: number }): Promise<ReportTableView> {
  return read((world, { asOf }) => {
    const unit = unitOf(world, unitId)
    const built: Built =
      dataset === 'daily-sales'
        ? dailySales(world, unit.id, options.days)
        : dataset === 'product-performance'
          ? productPerformance(world, unit.id, options.days)
          : dataset === 'inventory-valuation'
            ? inventoryValuation(world, unit.id)
            : dataset === 'stock-variance'
              ? stockVariance(world, unit.id)
              : dataset === 'waste'
                ? waste(world, unit.id, options.days, asOf)
                : dataset === 'room-revenue'
                  ? roomRevenue(world, unit.id, options.days)
                  : dataset === 'amenity-consumption'
                    ? amenityConsumption(world, unit.id)
                    : recipeCost(world, unit.id)
    const fromSales = dataset === 'daily-sales' || dataset === 'product-performance' || dataset === 'room-revenue'
    return { dataset, ...built, import: fromSales ? salesImportOf(world, unit) : undefined, generatedAt: asOf }
  })
}
