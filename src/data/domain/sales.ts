import { addDays, differenceInCalendarDays } from 'date-fns'

import type { SeedUnit } from '../types/organization'
import type { SalesCube } from '../types/shared'

/** Reading the imported sales cube. Pure functions: no store, no clock. */

export const dayIndexOf = (cube: SalesCube, businessDate: Date) => differenceInCalendarDays(businessDate, cube.firstDay)
export const dayOfIndex = (cube: SalesCube, day: number) => addDays(cube.firstDay, day)

/** Does a business day run past midnight? Then hours before its end belong to the previous date. */
const crossesMidnight = (unit: SeedUnit) => unit.businessDay.endHour <= unit.businessDay.startHour

/** The moment an hour slot of a business date starts. */
export function slotStart(cube: SalesCube, unit: SeedUnit, day: number, hour: number): Date {
  const date = dayOfIndex(cube, day)
  const moment = new Date(date)
  moment.setHours(crossesMidnight(unit) && hour < unit.businessDay.endHour ? hour + 24 : hour, 0, 0, 0)
  return moment
}

/** Hours of a business date in the order they happen: 18, 19 ... 23, 0 ... 5 for a night venue. */
export function businessHours(unit: SeedUnit): number[] {
  if (!crossesMidnight(unit)) return Array.from({ length: 24 }, (_, hour) => hour)
  const hours: number[] = []
  for (let hour = unit.businessDay.startHour; hour < 24; hour++) hours.push(hour)
  for (let hour = 0; hour < unit.businessDay.endHour; hour++) hours.push(hour)
  return hours
}

export interface SalesTotals {
  revenue: number
  items: number
  transactions: number
  covers: number
}

export function hourTotals(cube: SalesCube, day: number, hour: number): SalesTotals {
  const products = cube.productIds.length
  const offset = (day * 24 + hour) * products
  let revenue = 0
  let items = 0
  for (let product = 0; product < products; product++) {
    const qty = cube.qty[offset + product]
    if (qty === 0) continue
    items += qty
    revenue += qty * cube.prices[product]
  }
  return { revenue, items, transactions: cube.transactions[day * 24 + hour], covers: cube.covers[day * 24 + hour] }
}

export function dayTotals(cube: SalesCube, day: number): SalesTotals {
  const total: SalesTotals = { revenue: 0, items: 0, transactions: 0, covers: 0 }
  if (day < 0 || day >= cube.days) return total
  for (let hour = 0; hour < 24; hour++) {
    const slot = hourTotals(cube, day, hour)
    total.revenue += slot.revenue
    total.items += slot.items
    total.transactions += slot.transactions
    total.covers += slot.covers
  }
  return total
}

/** Totals over a range of day indexes, both ends included. */
export function rangeTotals(cube: SalesCube, fromDay: number, toDay: number): SalesTotals {
  const total: SalesTotals = { revenue: 0, items: 0, transactions: 0, covers: 0 }
  for (let day = Math.max(0, fromDay); day <= Math.min(cube.days - 1, toDay); day++) {
    const one = dayTotals(cube, day)
    total.revenue += one.revenue
    total.items += one.items
    total.transactions += one.transactions
    total.covers += one.covers
  }
  return total
}

/** Quantity sold per product (by index in cube.productIds) on one business date. */
export function dayProductQty(cube: SalesCube, day: number): number[] {
  const products = cube.productIds.length
  const qty = new Array<number>(products).fill(0)
  if (day < 0 || day >= cube.days) return qty
  for (let hour = 0; hour < 24; hour++) {
    const offset = (day * 24 + hour) * products
    for (let product = 0; product < products; product++) qty[product] += cube.qty[offset + product]
  }
  return qty
}

/** Quantity sold per product between two moments, counting whole hour slots that start inside the window. */
export function productQtyBetween(cube: SalesCube, unit: SeedUnit, from: Date, to: Date): number[] {
  const products = cube.productIds.length
  const qty = new Array<number>(products).fill(0)
  // A business date can start the calendar day before a moment; look one day either side.
  const firstDay = Math.max(0, dayIndexOf(cube, from) - 1)
  const lastDay = Math.min(cube.days - 1, dayIndexOf(cube, to) + 1)
  for (let day = firstDay; day <= lastDay; day++) {
    for (let hour = 0; hour < 24; hour++) {
      const start = slotStart(cube, unit, day, hour)
      if (start < from || start >= to) continue
      const offset = (day * 24 + hour) * products
      for (let product = 0; product < products; product++) qty[product] += cube.qty[offset + product]
    }
  }
  return qty
}
