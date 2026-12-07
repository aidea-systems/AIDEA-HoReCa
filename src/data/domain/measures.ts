import { addDays, getDaysInMonth, startOfDay, startOfMonth, subMonths } from 'date-fns'

import type { SeedUnit } from '../types/organization'
import type { FinanceMonth, Integration } from '../types/shared'
import type { DemoWorld } from '../types/world'
import { eventAttendance } from './analysis'
import { hotelNights, type NightFigures } from './hotel'
import { dayIndexOf, dayOfIndex, dayTotals } from './sales'

/**
 * The common measures of the group layer (spec 8.2): the few figures every
 * business unit has, whatever its industry. They are a proposal. The group
 * layer has no PRD, so labels and formulas are placeholders for stakeholder
 * feedback.
 *
 * Every figure covers the last 28 completed business days and is compared with
 * the 28 before them. Four whole weeks each: both periods hold the same
 * weekdays, and a day that is still trading never counts as a full one.
 */
export const PERIOD_DAYS = 28

/** Guest ratings are few; the average looks back further than the money does. */
export const RATING_DAYS = 90

/**
 * Nobody records who sits down in a cafe. Seat use is estimated from the
 * imported transactions with these assumptions, and labelled as an estimate.
 */
export const CAFE_SEATING = { guestsPerTransaction: 1.3, seatedShare: 0.6, hoursSeated: 0.5 }

const keyOf = (date: Date) => startOfDay(date).getTime()

/** The business date a unit is trading in: its sales run up to it. A hotel follows the calendar. */
export function businessTodayOf(world: DemoWorld, unit: SeedUnit): Date {
  const cube = world.sales[unit.id]
  return cube ? dayOfIndex(cube, cube.days - 1) : world.today
}

/* ---------- Money ---------- */

export interface PeriodFigures {
  revenue: number
  /** The monthly revenue targets, counted by day over the period. */
  target: number
  costOfGoods: number
  labour: number
  /** What the budget allows for cost of goods and labour on this revenue. */
  plannedCosts: number
}

export const NO_FIGURES: PeriodFigures = { revenue: 0, target: 0, costOfGoods: 0, labour: 0, plannedCosts: 0 }

export const addFigures = (a: PeriodFigures, b: PeriodFigures): PeriodFigures => ({
  revenue: a.revenue + b.revenue,
  target: a.target + b.target,
  costOfGoods: a.costOfGoods + b.costOfGoods,
  labour: a.labour + b.labour,
  plannedCosts: a.plannedCosts + b.plannedCosts,
})

/** A hotel's nights: rooms sold and what was posted to guest bills (domain/hotel). */
type HotelDay = Pick<NightFigures, 'revenue' | 'roomsSold'>

/** The management-reporting month a date falls in, and the month whose cost shares stand for it. */
function financeReader(world: DemoWorld, unitId: string) {
  const months = new Map<number, FinanceMonth>()
  for (const month of world.finance) if (month.unitId === unitId) months.set(month.month.getTime(), month)
  return (date: Date) => {
    const first = startOfMonth(date)
    const own = months.get(first.getTime())
    // A month that has hardly begun has no costs of its own yet: the month before stands in.
    let costs = own
    for (let back = 1; back <= 12 && !(costs && costs.revenue > 0); back++) costs = months.get(subMonths(first, back).getTime())
    return { own, costs }
  }
}

function periodFigures(revenueOn: (date: Date) => number, financeOn: ReturnType<typeof financeReader>, from: Date, days: number): PeriodFigures {
  const figures = { ...NO_FIGURES }
  for (let index = 0; index < days; index++) {
    const date = addDays(from, index)
    const revenue = revenueOn(date)
    const { own, costs } = financeOn(date)
    figures.revenue += revenue
    if (own) figures.target += own.budgetRevenue / getDaysInMonth(date)
    if (costs && costs.revenue > 0) {
      figures.costOfGoods += revenue * (costs.costs['Cost of goods'] / costs.revenue)
      figures.labour += revenue * (costs.costs.Labour / costs.revenue)
    }
    const budget = own ?? costs
    if (budget && budget.budgetRevenue > 0) {
      figures.plannedCosts += revenue * ((budget.budgetCosts['Cost of goods'] + budget.budgetCosts.Labour) / budget.budgetRevenue)
    }
  }
  return figures
}

/* ---------- Utilization ---------- */

/** Occupancy for a hotel, seat utilization for a restaurant or cafe, capacity utilization for a venue. */
export type UtilizationKind = 'occupancy' | 'seats' | 'capacity'

export interface Utilization {
  kind: UtilizationKind
  /** 0 to 1. null when the unit has nothing to measure it from. */
  value: number | null
  /** Worked out from assumptions, not from records (a cafe's seats). */
  estimate: boolean
}

/** Average time at the table per cover, by service period, from the reservations. In hours. */
function diningHours(world: DemoWorld, unitId: string): Map<string, number> {
  const totals = new Map<string, { minutes: number; covers: number }>()
  for (const reservation of world.restaurants[unitId]?.reservations ?? []) {
    if (reservation.status === 'cancelled') continue
    const total = totals.get(reservation.serviceId) ?? { minutes: 0, covers: 0 }
    total.minutes += reservation.durationMin * reservation.partySize
    total.covers += reservation.partySize
    totals.set(reservation.serviceId, total)
  }
  return new Map([...totals].map(([serviceId, total]) => [serviceId, total.covers > 0 ? total.minutes / total.covers / 60 : 1.5]))
}

function utilizationOf(world: DemoWorld, unit: SeedUnit, hotel: Map<number, HotelDay>, from: Date, days: number): Utilization {
  const cube = world.sales[unit.id]
  const firstDay = cube ? dayIndexOf(cube, from) : 0
  const share = (used: number, available: number) => (available > 0 ? Math.min(1, used / available) : null)

  if (unit.hotel) {
    const rooms = world.hotels[unit.id]?.rooms.length ?? 0
    let sold = 0
    for (let index = 0; index < days; index++) sold += hotel.get(keyOf(addDays(from, index)))?.roomsSold ?? 0
    return { kind: 'occupancy', value: share(sold, rooms * days), estimate: false }
  }

  if (unit.nightclub) {
    const club = world.nightclubs[unit.id]
    const start = from.getTime()
    const end = addDays(from, days).getTime()
    let attendance = 0
    let capacity = 0
    for (const event of club?.events ?? []) {
      const date = event.businessDate.getTime()
      if (!club || date < start || date >= end) continue
      attendance += eventAttendance(club, event.id)
      capacity += event.capacity
    }
    return { kind: 'capacity', value: share(attendance, capacity), estimate: false }
  }

  if (unit.restaurant && cube) {
    // Seat-hours used against seat-hours on offer during service.
    const seats = unit.restaurant.areas.reduce((total, area) => total + area.tables.reduce((sum, table) => sum + table, 0), 0)
    const dwell = diningHours(world, unit.id)
    let used = 0
    for (let day = Math.max(0, firstDay); day < Math.min(cube.days, firstDay + days); day++) {
      for (const service of unit.restaurant.services) {
        let covers = 0
        for (let hour = Math.floor(service.from); hour < Math.ceil(service.to); hour++) covers += cube.covers[day * 24 + hour]
        used += covers * (dwell.get(service.id) ?? 1.5)
      }
    }
    const open = unit.restaurant.services.reduce((total, service) => total + (service.to - service.from), 0)
    return { kind: 'seats', value: share(used, seats * open * days), estimate: false }
  }

  if (cube && unit.seats) {
    let transactions = 0
    for (let day = firstDay; day < firstDay + days; day++) transactions += dayTotals(cube, day).transactions
    const used = transactions * CAFE_SEATING.guestsPerTransaction * CAFE_SEATING.seatedShare * CAFE_SEATING.hoursSeated
    return { kind: 'seats', value: share(used, unit.seats * (unit.closes - unit.opens) * days), estimate: true }
  }

  return { kind: 'seats', value: null, estimate: false }
}

/* ---------- Guests, imports ---------- */

export interface GuestRating {
  /** 1 to 5. null when nobody rated the unit in the period. */
  average: number | null
  count: number
}

function guestRating(world: DemoWorld, unitId: string, asOf: Date): GuestRating {
  const since = asOf.getTime() - RATING_DAYS * 86_400_000
  let total = 0
  let count = 0
  for (const entry of world.feedback) {
    if (entry.unitId !== unitId || entry.at.getTime() < since || entry.at > asOf) continue
    total += entry.rating
    count++
  }
  return { average: count > 0 ? total / count : null, count }
}

/** The import a unit's figures depend on: its till, or the property management system of a hotel. */
export function mainImport(world: DemoWorld, unit: SeedUnit): Integration | undefined {
  const kind = world.sales[unit.id] ? 'pos' : 'pms'
  return world.integrations.find((integration) => integration.unitId === unit.id && integration.kind === kind)
}

/* ---------- One unit ---------- */

export interface UnitMeasures {
  unit: SeedUnit
  current: PeriodFigures
  previous: PeriodFigures
  utilization: Utilization
  rating: GuestRating
  import?: Integration
}

export function unitMeasures(world: DemoWorld, unit: SeedUnit): UnitMeasures {
  const end = businessTodayOf(world, unit)
  const from = addDays(end, -PERIOD_DAYS)
  const cube = world.sales[unit.id]
  const hotel: Map<number, HotelDay> = hotelNights(world, unit.id)
  const revenueOn = cube ? (date: Date) => dayTotals(cube, dayIndexOf(cube, date)).revenue : (date: Date) => hotel.get(keyOf(date))?.revenue ?? 0
  const financeOn = financeReader(world, unit.id)
  return {
    unit,
    current: periodFigures(revenueOn, financeOn, from, PERIOD_DAYS),
    previous: periodFigures(revenueOn, financeOn, addDays(from, -PERIOD_DAYS), PERIOD_DAYS),
    utilization: utilizationOf(world, unit, hotel, from, PERIOD_DAYS),
    rating: guestRating(world, unit.id, world.anchor),
    import: mainImport(world, unit),
  }
}

/** The period the measures cover, by the calendar. A venue that trades past midnight is one day behind until it closes. */
export function measurePeriod(world: DemoWorld) {
  return {
    days: PERIOD_DAYS,
    from: addDays(world.today, -PERIOD_DAYS),
    to: addDays(world.today, -1),
    previousFrom: addDays(world.today, -2 * PERIOD_DAYS),
    previousTo: addDays(world.today, -PERIOD_DAYS - 1),
  }
}
