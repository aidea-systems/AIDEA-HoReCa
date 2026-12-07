import { eventFigures, perAttendee } from '../domain/events'
import { COST_CATEGORIES, type FinanceMonth } from '../types/shared'
import { read, unitOf } from './runtime'

/* ---------- Views ---------- */

export type CostCategoryView = (typeof COST_CATEGORIES)[number]

export interface FinanceMonthView {
  /** First day of the month. */
  month: Date
  revenue: number
  budgetRevenue: number
  costs: Record<CostCategoryView, number>
  budgetCosts: Record<CostCategoryView, number>
  totalCosts: number
  budgetTotalCosts: number
  /** Revenue less the costs recorded. Management reporting, not an accounting result. */
  result: number
  budgetResult: number
  /** false for the month that is still running. */
  closed: boolean
}

export interface FinanceView {
  /** Oldest first, the running month last. */
  months: FinanceMonthView[]
  categories: CostCategoryView[]
  calculatedAt: Date
}

/**
 * What one event came to (nightclub PRD 5.6): revenue at the bars and the door
 * against the night's own costs. An estimate for management, not an
 * accounting result: the budget lines are as entered, beverage cost is worked
 * out from recipes, and commissions from the arrivals.
 */
export interface EventResultView {
  /** The event's id. */
  id: string
  name: string
  /** The business date: a night that ends at 05:00 belongs to the day it began. */
  date: Date
  attendance: number
  barRevenue: number
  ticketRevenue: number
  revenue: number
  /** The event's cost lines as entered: artists, production, security, marketing, staff. */
  eventCosts: number
  eventBudget: number
  beverageCost: number
  commissions: number
  /** Revenue less event costs, beverage cost and commissions. */
  contribution: number
  revenuePerAttendee: number | null
  costPerAttendee: number | null
  breakEvenAttendance: number | null
  lines: { category: string; budget: number; actual: number }[]
}

/* ---------- Reads ---------- */

const total = (amounts: Record<CostCategoryView, number>) => COST_CATEGORIES.reduce((sum, category) => sum + (amounts[category] ?? 0), 0)

function toMonthView(month: FinanceMonth): FinanceMonthView {
  const totalCosts = total(month.costs)
  const budgetTotalCosts = total(month.budgetCosts)
  return {
    month: month.month,
    revenue: month.revenue,
    budgetRevenue: month.budgetRevenue,
    costs: { ...month.costs },
    budgetCosts: { ...month.budgetCosts },
    totalCosts,
    budgetTotalCosts,
    result: month.revenue - totalCosts,
    budgetResult: month.budgetRevenue - budgetTotalCosts,
    closed: month.closed,
  }
}

/** The management view of a unit (spec 8.3): revenue, costs by category and the budget, month by month. */
export function getFinance(unitId: string): Promise<FinanceView> {
  return read((world, { asOf }) => {
    unitOf(world, unitId)
    return {
      months: world.finance
        .filter((month) => month.unitId === unitId)
        .sort((a, b) => a.month.getTime() - b.month.getTime())
        .map(toMonthView),
      categories: [...COST_CATEGORIES],
      calculatedAt: asOf,
    }
  })
}

/** Event profitability: the result of every event that is over, the latest first. Empty where a unit does not run events. */
export function listEventResults(unitId: string): Promise<EventResultView[]> {
  return read((world, { asOf }) => {
    unitOf(world, unitId)
    const club = world.nightclubs[unitId]
    if (!club) return []
    return club.events
      .filter((event) => event.endsAt <= asOf)
      .sort((a, b) => b.businessDate.getTime() - a.businessDate.getTime())
      .map((event) => {
        const figures = eventFigures(world, club, event)
        return {
          id: event.id,
          name: event.name,
          date: event.businessDate,
          attendance: figures.attendance,
          barRevenue: figures.bar.revenue,
          ticketRevenue: figures.tickets.revenue,
          revenue: figures.revenue,
          eventCosts: figures.costs.actual,
          eventBudget: figures.costs.budget,
          beverageCost: figures.bar.beverageCost,
          commissions: figures.costs.commissions,
          contribution: figures.contribution,
          ...perAttendee(figures),
          lines: figures.costs.lines,
        }
      })
  })
}
