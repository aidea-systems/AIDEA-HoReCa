import { addDays, getDaysInMonth, startOfMonth } from 'date-fns'

import { failedSince } from '../domain/analysis'
import { costOfGoodsOnDay, productCost, productIndex, recipeIndex } from '../domain/costing'
import { hotelNights, nightKey, type NightFigures } from '../domain/hotel'
import { mainImport } from '../domain/measures'
import { dayIndexOf, dayOfIndex, dayProductQty, dayTotals, hourTotals, type SalesTotals } from '../domain/sales'
import type { SeedUnit } from '../types/organization'
import type { SalesCube } from '../types/shared'
import type { DemoWorld } from '../types/world'
import { read, round2, unitOf } from './runtime'

/**
 * Imported sales, as the analytics module and the home screens read them. Every
 * period ends on the last completed business day: a day that is still trading
 * never counts as a full one.
 */

/* ---------- Views ---------- */

export interface SalesImportView {
  /** "POS import" */
  source: string
  /** The last import that worked. */
  updatedAt: Date
  failed: boolean
  failedSince?: Date
  /** Share of imported lines mapped to a product, 0 to 1. */
  mapped: number
}

export interface SalesFiguresView {
  revenue: number
  transactions: number
  items: number
  covers: number
  /** Theoretical cost of what was sold, from recipes and supplier prices. */
  cost: number
  /** The revenue targets of the months, counted by day. */
  target: number
}

export interface SalesDayView {
  date: Date
  revenue: number
  transactions: number
  /** The same weekday one period earlier. */
  previousRevenue: number
  target: number
}

export interface SalesOverviewView {
  /** Both ends included. */
  period: { days: number; from: Date; to: Date; previousFrom: Date; previousTo: Date }
  current: SalesFiguresView
  previous: SalesFiguresView
  days: SalesDayView[]
  /** Share of sold products that have a recipe or a purchase cost: how much of the margin is known. */
  costedShare: number
  import?: SalesImportView
  calculatedAt: Date
}

/** What sales can be broken down by. 'room-type' answers where rooms are sold, 'event' where nights are sold as events. */
export type SalesBreakdownBy =
  | { kind: 'category' }
  | { kind: 'service-period'; periods: { id: string; label: string; fromHour: number; toHour: number }[] }
  | { kind: 'event' }
  | { kind: 'room-type' }

export interface SalesBreakdownRowView {
  id: string
  label: string
  revenue: number
  qty: number
  /** Share of the period's revenue, 0 to 1. */
  share: number
  previousRevenue: number
}

export interface SalesHeatmapView {
  /** Clock hours with any sales, in the order of the trading day. */
  hours: number[]
  /** Monday first. Average revenue of that weekday in each hour. */
  weekdays: { label: string; values: number[] }[]
  peak: { weekday: string; hour: number; revenue: number } | null
  /** How many weeks the averages rest on. */
  weeks: number
}

export interface ProductView {
  id: string
  name: string
  category: string
  /** EUR, net of VAT. Imported from the POS. */
  price: number
  allergens: string[]
  recipe?: { id: string; name: string }
  /** Sold as bought: the stock item it draws down. */
  resaleItem?: { id: string; name: string }
  /** Sold in the period. */
  qty: number
  revenue: number
  /** In the period before. */
  previousQty: number
  /** Estimated cost of one, from the recipe or the purchase price. 0 when neither is known. */
  unitCost: number
  /** Price less estimated cost. */
  unitMargin: number
  /** Margin as a share of the price, 0 to 1. null when the cost is not known. */
  marginShare: number | null
  /** Estimated margin earned in the period. */
  contribution: number
  costed: boolean
}

export interface ProductListView {
  period: { days: number; from: Date; to: Date }
  products: ProductView[]
  import?: SalesImportView
  calculatedAt: Date
}

export interface TradingHourView {
  hour: number
  revenue: number
  transactions: number
  /** The same hour of the comparable day. */
  comparable: number
  /** false for hours the import has not delivered yet. */
  imported: boolean
}

export interface TradingDayView {
  businessDate: Date
  /** The same weekday a week earlier. */
  comparableDate: Date
  /** Sales exist up to this moment. */
  importedThrough: Date
  today: { revenue: number; transactions: number; items: number }
  /** The comparable day up to the same hour. */
  comparableSoFar: { revenue: number; transactions: number; items: number }
  comparableFullDay: number
  hours: TradingHourView[]
  /** The month's revenue target, counted by day. */
  target: number
  import?: SalesImportView
  calculatedAt: Date
}

/* ---------- Helpers ---------- */

const WEEKDAYS = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday']

export function salesImportOf(world: DemoWorld, unit: SeedUnit): SalesImportView | undefined {
  const cube = world.sales[unit.id]
  const integration = mainImport(world, unit)
  // A unit that sells room nights has no till: its figures come from the property management system.
  if (!cube && !(world.hotels[unit.id] && integration)) return undefined
  if (!integration) return cube ? { source: cube.source, updatedAt: cube.importedThrough, failed: false, mapped: 1 } : undefined
  return {
    source: cube?.source ?? 'PMS import',
    updatedAt: integration.lastSuccessAt,
    failed: integration.status === 'failed',
    failedSince: failedSince(integration),
    mapped: integration.mapping,
  }
}

/** The revenue target of one day: the month's budget, spread evenly. */
function targetReader(world: DemoWorld, unitId: string): (date: Date) => number {
  const months = new Map(world.finance.filter((month) => month.unitId === unitId).map((month) => [month.month.getTime(), month.budgetRevenue]))
  return (date) => (months.get(startOfMonth(date).getTime()) ?? 0) / getDaysInMonth(date)
}

/** Day indexes of a period of `days` completed business days, and of the period before it. */
function periodOf(cube: SalesCube, days: number) {
  const to = cube.days - 2
  const from = to - days + 1
  return { from, to, previousFrom: from - days, previousTo: from - 1 }
}

function figuresOf(world: DemoWorld, unitId: string, cube: SalesCube, fromDay: number, toDay: number, targetOn: (date: Date) => number): SalesFiguresView {
  const figures: SalesFiguresView = { revenue: 0, transactions: 0, items: 0, covers: 0, cost: 0, target: 0 }
  for (let day = Math.max(0, fromDay); day <= toDay; day++) {
    const totals = dayTotals(cube, day)
    const date = dayOfIndex(cube, day)
    figures.revenue += totals.revenue
    figures.transactions += totals.transactions
    figures.items += totals.items
    figures.covers += totals.covers
    figures.cost += costOfGoodsOnDay(world, unitId, day, date)
    figures.target += targetOn(date)
  }
  return { ...figures, revenue: round2(figures.revenue), cost: round2(figures.cost), target: round2(figures.target) }
}

function qtyBetween(cube: SalesCube, fromDay: number, toDay: number): number[] {
  const qty = new Array<number>(cube.productIds.length).fill(0)
  for (let day = Math.max(0, fromDay); day <= toDay; day++) {
    dayProductQty(cube, day).forEach((sold, index) => {
      qty[index] += sold
    })
  }
  return qty
}

/* ---------- A unit that sells room nights ---------- */

/**
 * The same views for a unit without a till: revenue is what was posted to guest
 * bills, a "transaction" is a room night sold and a "cover" a guest night.
 * Nothing is costed, because rooms have no recipe.
 */
function roomNightFigures(nights: Map<number, NightFigures>, from: Date, days: number, targetOn: (date: Date) => number): SalesFiguresView {
  const figures: SalesFiguresView = { revenue: 0, transactions: 0, items: 0, covers: 0, cost: 0, target: 0 }
  for (let index = 0; index < days; index++) {
    const date = addDays(from, index)
    const night = nights.get(nightKey(date))
    figures.revenue += night?.revenue ?? 0
    figures.transactions += night?.roomsSold ?? 0
    figures.items += night?.roomsSold ?? 0
    figures.covers += night?.guests ?? 0
    figures.target += targetOn(date)
  }
  return { ...figures, revenue: round2(figures.revenue), target: round2(figures.target) }
}

function roomNightOverview(world: DemoWorld, unit: SeedUnit, days: number, asOf: Date): SalesOverviewView {
  const nights = hotelNights(world, unit.id)
  const to = addDays(world.today, -1)
  const from = addDays(to, -days + 1)
  const previousFrom = addDays(from, -days)
  const targetOn = targetReader(world, unit.id)
  return {
    period: { days, from, to, previousFrom, previousTo: addDays(from, -1) },
    current: roomNightFigures(nights, from, days, targetOn),
    previous: roomNightFigures(nights, previousFrom, days, targetOn),
    days: Array.from({ length: days }, (_, index) => {
      const date = addDays(from, index)
      const night = nights.get(nightKey(date))
      return { date, revenue: round2(night?.revenue ?? 0), transactions: night?.roomsSold ?? 0, previousRevenue: round2(nights.get(nightKey(addDays(date, -days)))?.revenue ?? 0), target: round2(targetOn(date)) }
    }),
    costedShare: 0,
    import: salesImportOf(world, unit),
    calculatedAt: asOf,
  }
}

function roomNightBreakdown(world: DemoWorld, unit: SeedUnit, days: number, by: SalesBreakdownBy): SalesBreakdownRowView[] {
  if (by.kind !== 'category' && by.kind !== 'room-type') return []
  const hotel = world.hotels[unit.id]
  const nights = hotelNights(world, unit.id)
  const from = addDays(world.today, -days)
  const labels = new Map(hotel.roomTypes.map((type) => [type.id, type.name]))
  const rows = new Map<string, SalesBreakdownRowView>()
  const add = (target: 'revenue' | 'previousRevenue', start: Date) => {
    for (let index = 0; index < days; index++) {
      const night = nights.get(nightKey(addDays(start, index)))
      if (!night) continue
      const parts = by.kind === 'category' ? night.byDepartment : night.byRoomType
      for (const [id, amount] of Object.entries(parts)) {
        const row = rows.get(id) ?? { id, label: by.kind === 'category' ? id : (labels.get(id) ?? 'Other'), revenue: 0, qty: 0, share: 0, previousRevenue: 0 }
        row[target] += amount ?? 0
        // Room nights are the only quantity the guest bills count.
        if (target === 'revenue' && by.kind === 'category' && id === 'Room') row.qty += night.roomsSold
        rows.set(id, row)
      }
    }
  }
  add('revenue', from)
  add('previousRevenue', addDays(from, -days))
  const list = [...rows.values()]
  const total = list.reduce((sum, row) => sum + row.revenue, 0)
  for (const row of list) {
    row.share = total > 0 ? row.revenue / total : 0
    row.revenue = round2(row.revenue)
    row.previousRevenue = round2(row.previousRevenue)
  }
  return list.sort((a, b) => b.revenue - a.revenue)
}

/* ---------- Reads ---------- */

/** The sales import a unit's figures rest on, for a freshness chip. null for a unit without imported sales. */
export function getSalesImport(unitId: string): Promise<SalesImportView | null> {
  return read((world) => salesImportOf(world, unitOf(world, unitId)) ?? null)
}

/** Sales of the last `days` completed business days against the period before. null for a unit without imported sales. */
export function getSalesOverview(unitId: string, days: number): Promise<SalesOverviewView | null> {
  return read((world, { asOf }) => {
    const unit = unitOf(world, unitId)
    const cube = world.sales[unit.id]
    if (!cube) return world.hotels[unit.id] ? roomNightOverview(world, unit, days, asOf) : null
    const period = periodOf(cube, days)
    const targetOn = targetReader(world, unit.id)
    const list: SalesDayView[] = []
    for (let day = period.from; day <= period.to; day++) {
      const totals = dayTotals(cube, day)
      const date = dayOfIndex(cube, day)
      list.push({ date, revenue: round2(totals.revenue), transactions: totals.transactions, previousRevenue: round2(dayTotals(cube, day - days).revenue), target: round2(targetOn(date)) })
    }
    const products = productIndex(world.products)
    const qty = qtyBetween(cube, period.from, period.to)
    let sold = 0
    let costed = 0
    cube.productIds.forEach((productId, index) => {
      const product = products.get(productId)
      sold += qty[index]
      if (product && (product.recipeId || product.resaleItemId)) costed += qty[index]
    })
    return {
      period: {
        days,
        from: dayOfIndex(cube, period.from),
        to: dayOfIndex(cube, period.to),
        previousFrom: dayOfIndex(cube, period.previousFrom),
        previousTo: dayOfIndex(cube, period.previousTo),
      },
      current: figuresOf(world, unit.id, cube, period.from, period.to, targetOn),
      previous: figuresOf(world, unit.id, cube, period.previousFrom, period.previousTo, targetOn),
      days: list,
      costedShare: sold > 0 ? costed / sold : 0,
      import: salesImportOf(world, unit),
      calculatedAt: asOf,
    }
  })
}

/** Revenue of the period by category, by part of the trading day or by event series. Categories and events come largest first. */
export function getSalesBreakdown(unitId: string, days: number, by: SalesBreakdownBy): Promise<SalesBreakdownRowView[]> {
  return read((world) => {
    const unit = unitOf(world, unitId)
    const cube = world.sales[unit.id]
    if (!cube) return world.hotels[unit.id] ? roomNightBreakdown(world, unit, days, by) : []
    const period = periodOf(cube, days)
    const rows = new Map<string, SalesBreakdownRowView>()
    const row = (id: string, label: string) => {
      let entry = rows.get(id)
      if (!entry) {
        entry = { id, label, revenue: 0, qty: 0, share: 0, previousRevenue: 0 }
        rows.set(id, entry)
      }
      return entry
    }

    if (by.kind === 'category') {
      const products = productIndex(world.products)
      const current = qtyBetween(cube, period.from, period.to)
      const previous = qtyBetween(cube, period.previousFrom, period.previousTo)
      cube.productIds.forEach((productId, index) => {
        const category = products.get(productId)?.category ?? 'Not mapped'
        const entry = row(category, category)
        entry.revenue += current[index] * cube.prices[index]
        entry.qty += current[index]
        entry.previousRevenue += previous[index] * cube.prices[index]
      })
    } else if (by.kind === 'service-period') {
      const add = (target: 'revenue' | 'previousRevenue', fromDay: number, toDay: number) => {
        for (let day = Math.max(0, fromDay); day <= toDay; day++) {
          for (const slot of by.periods) {
            const entry = row(slot.id, slot.label)
            for (let hour = slot.fromHour; hour < slot.toHour; hour++) {
              const totals: SalesTotals = hourTotals(cube, day, hour % 24)
              entry[target] += totals.revenue
              if (target === 'revenue') entry.qty += totals.items
            }
          }
        }
      }
      add('revenue', period.from, period.to)
      add('previousRevenue', period.previousFrom, period.previousTo)
    } else if (by.kind === 'event') {
      // A night belongs to its event by business date; nights of one series ("Saturday Main Room") add up.
      const events = new Map<number, string>()
      for (const event of world.nightclubs[unit.id]?.events ?? []) events.set(dayIndexOf(cube, event.businessDate), event.name)
      const add = (target: 'revenue' | 'previousRevenue', fromDay: number, toDay: number) => {
        for (let day = Math.max(0, fromDay); day <= toDay; day++) {
          const totals = dayTotals(cube, day)
          const name = events.get(day)
          const entry = name ? row(name, name) : row('no-event', 'No event')
          entry[target] += totals.revenue
          if (target === 'revenue') entry.qty += totals.items
        }
      }
      add('revenue', period.from, period.to)
      add('previousRevenue', period.previousFrom, period.previousTo)
    }
    // 'room-type' answers from the room nights above, where rooms are sold.

    const list = [...rows.values()]
    const total = list.reduce((sum, entry) => sum + entry.revenue, 0)
    for (const entry of list) {
      entry.share = total > 0 ? entry.revenue / total : 0
      entry.revenue = round2(entry.revenue)
      entry.previousRevenue = round2(entry.previousRevenue)
    }
    // A part of the day the unit does not trade in (breakfast, where none is served) is not listed, nor an event without sales in either period.
    if (by.kind === 'category') return list.sort((a, b) => b.revenue - a.revenue)
    const traded = list.filter((entry) => entry.revenue > 0 || entry.previousRevenue > 0)
    return by.kind === 'event' ? traded.sort((a, b) => b.revenue - a.revenue) : traded
  })
}

/** Average revenue by weekday and hour over the last four completed weeks. */
export function getSalesHeatmap(unitId: string): Promise<SalesHeatmapView | null> {
  return read((world) => {
    const unit = unitOf(world, unitId)
    const cube = world.sales[unit.id]
    if (!cube) return null
    const weeks = 4
    const period = periodOf(cube, weeks * 7)
    const totals = WEEKDAYS.map(() => new Array<number>(24).fill(0))
    for (let day = Math.max(0, period.from); day <= period.to; day++) {
      const weekday = (dayOfIndex(cube, day).getDay() + 6) % 7
      for (let hour = 0; hour < 24; hour++) totals[weekday][hour] += hourTotals(cube, day, hour).revenue
    }
    // Clock hours in the order of the trading day: a night venue starts in the evening.
    const order = Array.from({ length: 24 }, (_, index) => (unit.businessDay.startHour + index) % 24)
    const hours = order.filter((hour) => totals.some((row) => row[hour] > 0))
    const weekdays = WEEKDAYS.map((label, weekday) => ({ label, values: hours.map((hour) => round2(totals[weekday][hour] / weeks)) }))
    const cells = weekdays.flatMap((row) => row.values.map((revenue, index) => ({ weekday: row.label, hour: hours[index], revenue })))
    const peak = cells.length > 0 ? cells.reduce((best, cell) => (cell.revenue > best.revenue ? cell : best)) : null
    return { hours, weekdays, peak, weeks }
  })
}

/** The product catalogue with what each product sold and is estimated to earn over the last `days` completed days. */
export function listProducts(unitId: string, days = 28): Promise<ProductListView> {
  return read((world, { asOf }) => {
    const unit = unitOf(world, unitId)
    const cube = world.sales[unit.id]
    const period = cube ? periodOf(cube, days) : null
    const current = cube && period ? qtyBetween(cube, period.from, period.to) : []
    const previous = cube && period ? qtyBetween(cube, period.previousFrom, period.previousTo) : []
    const indexOf = new Map((cube?.productIds ?? []).map((productId, index) => [productId, index]))
    const recipes = recipeIndex(world.recipes)
    const items = new Map(world.stockItems.filter((item) => item.unitId === unit.id).map((item) => [item.id, item]))

    const products = world.products
      .filter((product) => product.unitId === unit.id)
      .map((product): ProductView => {
        const index = indexOf.get(product.id)
        const qty = index === undefined ? 0 : current[index]
        const recipe = product.recipeId ? recipes.get(product.recipeId) : undefined
        const resale = product.resaleItemId ? items.get(product.resaleItemId) : undefined
        const costed = Boolean(recipe || resale)
        const unitCost = round2(productCost(world, product))
        const unitMargin = round2(product.price - unitCost)
        return {
          id: product.id,
          name: product.name,
          category: product.category,
          price: product.price,
          allergens: [...product.allergens],
          recipe: recipe ? { id: recipe.id, name: recipe.name } : undefined,
          resaleItem: resale ? { id: resale.id, name: resale.name } : undefined,
          qty,
          revenue: round2(qty * product.price),
          previousQty: index === undefined ? 0 : previous[index],
          unitCost,
          unitMargin,
          marginShare: costed && product.price > 0 ? unitMargin / product.price : null,
          contribution: round2(qty * unitMargin),
          costed,
        }
      })
      .sort((a, b) => a.category.localeCompare(b.category) || a.name.localeCompare(b.name))

    const today = cube ? dayOfIndex(cube, cube.days - 1) : world.today
    return {
      period: { days, from: cube && period ? dayOfIndex(cube, period.from) : addDays(today, -days), to: cube && period ? dayOfIndex(cube, period.to) : addDays(today, -1) },
      products,
      import: salesImportOf(world, unit),
      calculatedAt: asOf,
    }
  })
}

/** The business date that is trading now, hour by hour, against the same weekday a week earlier. null without imported sales. */
export function getTradingDay(unitId: string): Promise<TradingDayView | null> {
  return read((world, { asOf }) => {
    const unit = unitOf(world, unitId)
    const cube = world.sales[unit.id]
    if (!cube) return null
    const day = cube.days - 1
    const comparable = day - 7
    const businessDate = dayOfIndex(cube, day)
    const through = cube.importedThrough
    // An hour counts as imported once the import has reached its end.
    const importedHour = (hour: number) => {
      const end = new Date(businessDate)
      end.setHours(hour + 1, 0, 0, 0)
      return end <= through
    }
    const hours: TradingHourView[] = []
    const today = { revenue: 0, transactions: 0, items: 0 }
    const soFar = { revenue: 0, transactions: 0, items: 0 }
    for (let hour = Math.floor(unit.opens); hour < Math.ceil(Math.min(unit.closes, 24)); hour++) {
      const now = hourTotals(cube, day, hour)
      const then = hourTotals(cube, comparable, hour)
      const imported = importedHour(hour) || now.revenue > 0
      hours.push({ hour, revenue: round2(now.revenue), transactions: now.transactions, comparable: round2(then.revenue), imported })
      today.revenue += now.revenue
      today.transactions += now.transactions
      today.items += now.items
      if (imported) {
        soFar.revenue += then.revenue
        soFar.transactions += then.transactions
        soFar.items += then.items
      }
    }
    return {
      businessDate,
      comparableDate: dayOfIndex(cube, comparable),
      importedThrough: through,
      today: { ...today, revenue: round2(today.revenue) },
      comparableSoFar: { ...soFar, revenue: round2(soFar.revenue) },
      comparableFullDay: round2(dayTotals(cube, comparable).revenue),
      hours,
      target: round2(targetReader(world, unit.id)(businessDate)),
      import: salesImportOf(world, unit),
      calculatedAt: asOf,
    }
  })
}
