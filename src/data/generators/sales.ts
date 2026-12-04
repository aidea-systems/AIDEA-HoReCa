import { addDays } from 'date-fns'

import { dayOfIndex, slotStart } from '../domain/sales'
import type { SeedUnit } from '../types/organization'
import type { Product, SalesCube } from '../types/shared'
import type { DemoWorld } from '../types/world'
import { businessToday, clamp, dayKey, minutesBefore, seasonOf, type Gen } from './gen'
import { PLANTED } from './planted'

export const SALES_DAYS = 90

const bell = (x: number, centre: number, spread: number) => Math.exp(-((x - centre) ** 2) / (2 * spread ** 2))

/** How busy each weekday is against the average. Index 0 is Sunday. */
const WEEKDAY: Record<string, number[]> = {
  cafe: [0.72, 1.0, 1.02, 1.04, 1.06, 1.14, 0.98],
  restaurant: [1.05, 0.72, 0.8, 0.9, 1.0, 1.3, 1.4],
  // Hotel outlets follow the house, not the high street.
  outlet: [1.05, 0.9, 0.9, 0.95, 1.0, 1.15, 1.2],
}

/**
 * How busy a unit is on a business date against its average day. Shared with
 * the reservation generators so bookings and sales tell the same story.
 */
export function tradeFactor(world: DemoWorld, unit: SeedUnit, date: Date): number {
  if (unit.industry === 'nightclub') {
    const event = world.nightclubs[unit.id]?.events.find((entry) => dayKey(entry.businessDate) === dayKey(date))
    return event ? event.fill / 0.92 : 0
  }
  const weekday = (unit.parentUnitId ? WEEKDAY.outlet : WEEKDAY[unit.industry])[date.getDay()]
  return weekday * seasonOf(unit, date)
}

/** Which service period a clock hour falls in, for a restaurant. */
export function serviceAt(unit: SeedUnit, hour: number): string | undefined {
  return unit.restaurant?.services.find((service) => hour >= Math.floor(service.from) && hour < Math.ceil(service.to))?.id
}

const SERVICE_WEIGHT: Record<string, number> = { breakfast: 1.1, lunch: 1, dinner: 1.8 }
const ITEMS_PER_COVER: Record<string, number> = { breakfast: 1.3, lunch: 3.6, dinner: 4.4 }

/** Share of a day's sales by clock hour. Sums to 1. */
function hourProfile(unit: SeedUnit): number[] {
  const weights = new Array<number>(24).fill(0)
  for (let hour = 0; hour < 24; hour++) {
    const mid = hour + 0.5
    if (unit.industry === 'cafe') {
      if (hour < Math.floor(unit.opens) || hour >= Math.ceil(unit.closes)) continue
      weights[hour] = bell(mid, 8.6, 1.3) + 0.55 * bell(mid, 12.6, 1.5) + 0.4 * bell(mid, 16.2, 1.6) + (unit.barMenu ? 0.55 * bell(mid, 20.5, 1.5) : 0) + 0.04
    } else if (unit.industry === 'restaurant') {
      for (const service of unit.restaurant?.services ?? []) {
        if (hour < Math.floor(service.from) || hour >= Math.ceil(service.to)) continue
        weights[hour] += (SERVICE_WEIGHT[service.id] ?? 1) * bell(mid, (service.from + service.to) / 2 + 0.2, (service.to - service.from) / 3.2)
      }
    } else if (unit.industry === 'nightclub') {
      // Counted from midnight of the business date: 25 is 01:00 the next morning.
      const business = hour < unit.businessDay.endHour ? hour + 24 : hour
      if (business < unit.opens || business >= unit.closes) continue
      weights[hour] = bell(business + 0.5, 25.2, 1.7)
    }
  }
  const total = weights.reduce((sum, weight) => sum + weight, 0)
  return weights.map((weight) => (total > 0 ? weight / total : 0))
}

/** How much a category sells at an hour against its own average. */
function affinity(unit: SeedUnit, product: Product, hour: number): number {
  if (unit.industry === 'cafe') {
    switch (product.category) {
      case 'Coffee': return hour < 11 ? 1.3 : hour < 15 ? 1 : 0.8
      case 'Bakery': return hour < 11 ? 1.5 : 0.7
      case 'Food': return hour >= 11 && hour < 15 ? 2.2 : hour < 11 ? 0.8 : 0.5
      case 'Cold drinks': return hour >= 12 ? 1.4 : 0.6
      case 'Tea and hot drinks': return hour >= 15 ? 1.4 : 0.9
      case 'Bar': return hour >= 17 ? 4 : hour >= 12 ? 0.7 : 0.04
      default: return 1
    }
  }
  if (unit.industry === 'restaurant') {
    const service = serviceAt(unit, hour)
    if (!service || (product.services.length > 0 && !product.services.includes(service))) return 0
    if (service === 'dinner') return product.category === 'Wine' || product.category === 'Desserts' ? 1.3 : product.category === 'Soups' ? 0.7 : 1
    if (service === 'lunch') return product.category === 'Soups' ? 1.6 : product.category === 'Wine' ? 0.6 : 1
    return 1
  }
  if (unit.industry === 'nightclub') {
    const late = hour < unit.businessDay.endHour
    if (product.category === 'Bottle service') return late ? 1.5 : hour >= 22 ? 0.9 : 0.25
    if (product.category === 'Cocktails') return late ? 0.85 : 1.25
    return 1
  }
  return 1
}

/** Imported sales: 90 days per food-and-beverage unit, by hour and product (spec 7.3). */
export function generateSales(gen: Gen): void {
  for (const unit of gen.world.units) {
    if (!unit.itemsPerDay) continue
    const rng = gen.rng.fork(`sales/${unit.id}`)
    const products = gen.world.products.filter((product) => product.unitId === unit.id)
    const count = products.length
    const firstDay = addDays(businessToday(unit, gen.anchor), -(SALES_DAYS - 1))

    // Mlin Maksimir's import stopped when its POS connection failed (spec 7.4).
    const importedThrough =
      unit.id === PLANTED.posFailure.unitId ? minutesBefore(gen.anchor, PLANTED.posFailure.hoursAgo * 60 + 15) : minutesBefore(gen.anchor, rng.int(4, 14))

    const cube: SalesCube = {
      unitId: unit.id,
      firstDay,
      days: SALES_DAYS,
      productIds: products.map((product) => product.id),
      prices: products.map((product) => product.price),
      qty: new Uint16Array(SALES_DAYS * 24 * count),
      transactions: new Uint16Array(SALES_DAYS * 24),
      covers: new Uint16Array(SALES_DAYS * 24),
      source: 'POS import',
      importedThrough,
    }

    const profile = hourProfile(unit)
    // Product mix per hour, normalised so each hour's shares sum to 1.
    const mix = profile.map((_, hour) => {
      const weights = products.map((product) => product.weight * affinity(unit, product, hour))
      const total = weights.reduce((sum, weight) => sum + weight, 0)
      return weights.map((weight) => (total > 0 ? weight / total : 0))
    })
    const itemsPerTransaction = unit.industry === 'cafe' ? 1.9 : unit.industry === 'nightclub' ? 1.7 : 9.5

    for (let day = 0; day < SALES_DAYS; day++) {
      const date = dayOfIndex(cube, day)
      const factor = tradeFactor(gen.world, unit, date)
      if (factor <= 0) continue
      // A slow upward trend and a little weather.
      const dayItems = unit.itemsPerDay * factor * (0.94 + 0.0012 * day) * clamp(rng.normal(1, 0.06), 0.8, 1.2)

      for (let hour = 0; hour < 24; hour++) {
        if (profile[hour] === 0) continue
        // Only what was imported exists: nothing after the last successful import.
        const start = slotStart(cube, unit, day, hour)
        const elapsed = clamp((importedThrough.getTime() - start.getTime()) / 3_600_000, 0, 1)
        if (elapsed === 0) continue

        const expected = dayItems * profile[hour] * elapsed
        const offset = (day * 24 + hour) * count
        let items = 0
        for (let product = 0; product < count; product++) {
          const lambda = expected * mix[hour][product]
          if (lambda <= 0) continue
          const qty = lambda < 0.03 ? (rng.next() < lambda ? 1 : 0) : rng.poisson(lambda)
          if (qty === 0) continue
          cube.qty[offset + product] = qty
          items += qty
        }
        if (items === 0) continue
        cube.transactions[day * 24 + hour] = Math.max(1, Math.round((items / itemsPerTransaction) * rng.float(0.92, 1.08)))
        const service = serviceAt(unit, hour)
        if (service) cube.covers[day * 24 + hour] = Math.max(1, Math.round((items / (ITEMS_PER_COVER[service] ?? 4)) * rng.float(0.95, 1.05)))
      }
    }
    gen.world.sales[unit.id] = cube
  }
}
