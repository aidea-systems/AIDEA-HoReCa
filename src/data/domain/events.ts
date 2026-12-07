import type { ClubEvent, NightclubData } from '../types/industry'
import type { DemoWorld } from '../types/world'
import { eventAttendance } from './analysis'
import { costOfGoodsOnDay, productIndex } from './costing'
import { dayIndexOf, dayProductQty, dayTotals } from './sales'

/**
 * What one night of a venue came to (nightclub PRD 5.5, 5.6, 21.3): the figures
 * the event page, its review and event profitability are read from. Everything
 * is grouped by the event's business date, never by calendar day, so a night
 * that ends at 05:00 is one night.
 */
export interface EventFigures {
  /** Guests through the door: ticket scans, guest-list arrivals with their plus-ones and VIP parties. */
  attendance: number
  /** Imported from the ticketing provider. Sales and scans are separate figures and never stand in for each other. */
  tickets: { sold: number; scanned: number; revenue: number }
  guestList: { registered: number; arrived: number; noShows: number; guests: number }
  vip: { tables: number; reserved: number; arrived: number; noShows: number; guests: number }
  /** What the bars sold on the business date, as the POS reports it, and the estimated beverage cost of it. */
  bar: { revenue: number; transactions: number; beverageCost: number; categories: { category: string; revenue: number }[] }
  /** Event costs from the event budget, and the promoter commission the arrivals would earn. Estimates. */
  costs: { budget: number; actual: number; commissions: number; lines: { category: string; budget: number; actual: number }[] }
  /** Bar and ticket revenue. */
  revenue: number
  /** Revenue less event costs, beverage cost and commissions. An estimate, not an accounting result. */
  contribution: number
}

const round2 = (value: number) => Math.round(value * 100) / 100

/** What one guest brought in and cost, and the guests the night needed to cover its costs at that spend. Estimates; null without guests. */
export interface PerAttendee {
  revenuePerAttendee: number | null
  /** Event costs, beverage cost and commissions, per guest. */
  costPerAttendee: number | null
  /** Every cost of the night divided by the revenue per guest it reached. */
  breakEvenAttendance: number | null
}

export function perAttendee(figures: EventFigures): PerAttendee {
  const costs = figures.costs.actual + figures.bar.beverageCost + figures.costs.commissions
  const perGuest = figures.attendance > 0 ? figures.revenue / figures.attendance : null
  return {
    revenuePerAttendee: perGuest === null ? null : round2(perGuest),
    costPerAttendee: figures.attendance > 0 ? round2(costs / figures.attendance) : null,
    breakEvenAttendance: perGuest && perGuest > 0 ? Math.ceil(costs / perGuest) : null,
  }
}

export function eventFigures(world: DemoWorld, club: NightclubData, event: ClubEvent): EventFigures {
  const ticketing = club.ticketing.find((entry) => entry.eventId === event.id)
  const price = new Map((ticketing?.tiers ?? []).map((tier) => [tier.id, tier.price]))
  let sold = 0
  let ticketRevenue = 0
  for (const sale of ticketing?.sales ?? []) {
    sold += sale.qty
    ticketRevenue += sale.qty * (price.get(sale.tierId) ?? 0)
  }
  const scanned = Object.values(ticketing?.scanned ?? {}).reduce((total, qty) => total + qty, 0)

  const entries = club.entries.filter((entry) => entry.eventId === event.id && entry.status !== 'cancelled')
  const arrived = entries.filter((entry) => entry.status === 'checked-in')

  const reservations = club.vipReservations.filter((entry) => entry.eventId === event.id && entry.status !== 'cancelled')
  const parties = reservations.filter((entry) => entry.status === 'arrived' || entry.status === 'completed')

  const bar = { revenue: 0, transactions: 0, beverageCost: 0, categories: [] as { category: string; revenue: number }[] }
  const cube = world.sales[club.unitId]
  const day = cube ? dayIndexOf(cube, event.businessDate) : -1
  if (cube && day >= 0 && day < cube.days) {
    const totals = dayTotals(cube, day)
    bar.revenue = round2(totals.revenue)
    bar.transactions = totals.transactions
    bar.beverageCost = round2(costOfGoodsOnDay(world, club.unitId, day, event.businessDate))
    const products = productIndex(world.products)
    const byCategory = new Map<string, number>()
    dayProductQty(cube, day).forEach((qty, index) => {
      if (qty === 0) return
      const category = products.get(cube.productIds[index])?.category ?? 'Not mapped'
      byCategory.set(category, (byCategory.get(category) ?? 0) + qty * cube.prices[index])
    })
    bar.categories = [...byCategory].map(([category, revenue]) => ({ category, revenue: round2(revenue) })).sort((a, b) => b.revenue - a.revenue)
  }

  const lines = club.budgets.filter((line) => line.eventId === event.id).map((line) => ({ category: line.category, budget: line.budget, actual: line.actual }))
  const rate = new Map(club.promoters.map((promoter) => [promoter.id, promoter.commissionPerArrival]))
  const commissions = round2(arrived.reduce((total, entry) => total + (entry.promoterId ? (1 + entry.plusOnes) * (rate.get(entry.promoterId) ?? 0) : 0), 0))
  const actual = lines.reduce((total, line) => total + line.actual, 0)
  const revenue = round2(bar.revenue + ticketRevenue)

  return {
    attendance: eventAttendance(club, event.id),
    tickets: { sold, scanned, revenue: round2(ticketRevenue) },
    guestList: { registered: entries.length, arrived: arrived.length, noShows: entries.filter((entry) => entry.status === 'no-show').length, guests: arrived.reduce((total, entry) => total + 1 + entry.plusOnes, 0) },
    vip: { tables: club.vipTables.length, reserved: reservations.length, arrived: parties.length, noShows: reservations.filter((entry) => entry.status === 'no-show').length, guests: parties.reduce((total, entry) => total + entry.partySize, 0) },
    bar,
    costs: { budget: lines.reduce((total, line) => total + line.budget, 0), actual, commissions, lines },
    revenue,
    contribution: round2(revenue - actual - bar.beverageCost - commissions),
  }
}
