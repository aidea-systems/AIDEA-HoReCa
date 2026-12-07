import { formatDate, formatDateTime, formatDayMonth, formatMoney, formatPercent, formatTime, ratio } from '@/core/format'
import type { KpiDefinition, Tone } from '@/design/patterns'
import type { GroupPerformanceView, PeriodFiguresView, UnitPerformanceView } from '@/data/repositories'

/**
 * How the group layer words and judges the common measures (spec 8.2). The
 * figures themselves come from the repository; nothing is calculated twice.
 * Labels and bands are a proposal for stakeholder feedback.
 *
 * How a change is worded on a card (`amountChange`, `shareChange`, `points`)
 * is shared with the modules: it lives in core/format.
 */
export { amountChange, points, ratio, shareChange } from '@/core/format'

export const NO_VALUE = '—'

export const money = (amount: number) => formatMoney(amount, { whole: true })
export const percent = (value: number | null, fractionDigits = 0) => (value === null ? NO_VALUE : formatPercent(value, fractionDigits))

export const attainedOf = (figures: PeriodFiguresView) => ratio(figures.revenue, figures.target)
export const costOfGoodsShare = (figures: PeriodFiguresView) => ratio(figures.costOfGoods, figures.revenue)
export const labourShare = (figures: PeriodFiguresView) => ratio(figures.labour, figures.revenue)
export const contributionShare = (figures: PeriodFiguresView) => ratio(figures.contribution, figures.revenue)

export const revenueChange = (figures: { current: PeriodFiguresView; previous: PeriodFiguresView }) =>
  ratio(figures.current.revenue - figures.previous.revenue, figures.previous.revenue)

/* ---------- Period ---------- */

type Period = GroupPerformanceView['period']

/** "Last 28 days, 7 Nov to 4 Dec 2026" */
export const periodLabel = (period: Period) => `Last ${period.days} days, ${formatDayMonth(period.from)} to ${formatDate(period.to)}`
export const comparisonLabel = (period: Period) => `vs previous ${period.days} days`

/* ---------- Margin signal ---------- */

/**
 * How far the estimated contribution share may sit under the planned share, in percentage points.
 * Monthly cost shares move by a point or so from month to month; the first band is wide enough
 * not to flag that as a finding.
 */
export const MARGIN_BANDS = { onPlan: 1.5, belowPlan: 3 }

export interface MarginSignal {
  tone: Tone
  label: string
  /** Actual share less planned share. null when there is no revenue. */
  gap: number | null
}

export function marginSignal(figures: PeriodFiguresView): MarginSignal {
  const actual = contributionShare(figures)
  const planned = ratio(figures.plannedContribution, figures.revenue)
  if (actual === null || planned === null) return { tone: 'neutral', label: 'No data', gap: null }
  const gap = actual - planned
  // To a hundredth of a point, so a share that sits exactly on a band is not pushed over it by binary rounding.
  const under = Math.round(-gap * 10_000) / 100
  if (under <= MARGIN_BANDS.onPlan) return { tone: 'good', label: 'On plan', gap }
  if (under <= MARGIN_BANDS.belowPlan) return { tone: 'warn', label: 'Below plan', gap }
  return { tone: 'bad', label: 'Well below plan', gap }
}

/* ---------- Imports ---------- */

/** One line for a figure that rests on the imports of several units. A failing import is named. */
export function importSummary(units: UnitPerformanceView[]): { source: string; updatedAt?: Date; failed: boolean } {
  const imports = units.flatMap((unit) => (unit.import ? [{ unit, connector: unit.import }] : []))
  const failing = imports.filter((entry) => entry.connector.failed)
  const oldest = (dates: (Date | undefined)[]) =>
    dates.reduce<Date | undefined>((first, date) => (date && (!first || date < first) ? date : first), undefined)
  if (failing.length === 1) {
    // The unit alone: the chip sits in a narrow card, and the definition popover names the import.
    const [{ unit, connector }] = failing
    return { source: unit.name, updatedAt: connector.failedSince, failed: true }
  }
  if (failing.length > 1) {
    return { source: `${failing.length} imports`, updatedAt: oldest(failing.map((entry) => entry.connector.failedSince)), failed: true }
  }
  return {
    source: imports.length === 1 ? imports[0].connector.source : `Imports of ${imports.length} units`,
    updatedAt: oldest(imports.map((entry) => entry.connector.updatedAt)),
    failed: false,
  }
}

/** The completeness line of every definition: what is, and is not, in the figures. */
export function completenessNote(units: UnitPerformanceView[]): string {
  const failing = units.filter((unit) => unit.import?.failed)
  if (failing.length === 0) return `All ${units.length} ${units.length === 1 ? 'unit is' : 'units are'} imported up to yesterday.`
  const named = failing
    .map((unit) => `${unit.name}'s ${unit.import?.source ?? 'import'} has been failing since ${unit.import?.failedSince ? formatTime(unit.import.failedSince) : 'today'}`)
    .join('; ')
  return `${named}. The period ends yesterday, so these figures are complete; today's sales are missing.`
}

/* ---------- Definitions ---------- */

export type MeasureId =
  | 'revenue'
  | 'change'
  | 'attained'
  | 'costOfGoods'
  | 'labour'
  | 'contribution'
  | 'margin'
  | 'utilization'
  | 'rating'
  | 'exceptions'
  | 'mapped'
  | 'lastImport'

export const MEASURE_LABELS: Record<MeasureId, string> = {
  revenue: 'Revenue',
  change: 'Change',
  attained: 'Against target',
  costOfGoods: 'Cost of goods',
  labour: 'Labour',
  contribution: 'Est. contribution',
  margin: 'Margin signal',
  utilization: 'Utilization',
  rating: 'Guest rating',
  exceptions: 'Open exceptions',
  mapped: 'Data completeness',
  lastImport: 'Last import',
}

/** What a unit card shows, for the legend above the cards. Operational measures are absent for a persona who may not see them. */
export function cardMeasures(showOperations: boolean): { id: MeasureId; label: string }[] {
  const ids: MeasureId[] = showOperations ? ['attained', 'margin', 'utilization', 'rating', 'exceptions', 'lastImport'] : ['attained', 'margin', 'lastImport']
  const onCard: Partial<Record<MeasureId, string>> = { attained: 'Revenue against target', exceptions: 'Exceptions' }
  return ids.map((id) => ({ id, label: onCard[id] ?? MEASURE_LABELS[id] }))
}

/** The definition popover of every common measure, for the units given. */
export function measureDefinitions(performance: GroupPerformanceView, units: UnitPerformanceView[]): Record<MeasureId, KpiDefinition> {
  const { period, basis } = performance
  const calculatedAt = formatDateTime(performance.calculatedAt)
  const completeness = completenessNote(units)
  const seating = basis.cafeSeating
  const imports = 'POS imports; PMS import for the hotel'
  const reporting = 'Revenue from the imports; costs from monthly management reporting'
  const define = (definition: string, source: string, note = completeness): KpiDefinition => ({ definition, source, calculatedAt, completeness: note })
  return {
    revenue: define(`Sales and room revenue of the last ${period.days} completed business days, before tax. Companies and the group are plain sums of their units.`, imports),
    change: define(`Revenue of the last ${period.days} days compared with the ${period.days} days before. Both periods hold the same weekdays.`, imports),
    attained: define(`Revenue divided by the revenue target. The monthly targets are counted by day over the same ${period.days} days.`, `${imports}; targets from the budget`),
    costOfGoods: define('Cost of goods sold as a share of revenue. The cost share of the month is applied to the revenue of the period.', reporting),
    labour: define('Labour cost as a share of revenue. The labour share of the month is applied to the revenue of the period.', reporting),
    contribution: define('Revenue less cost of goods and labour. Nothing else is deducted, so this is an estimate and not a profit figure. Planned is what the budget allows on the same revenue.', reporting),
    margin: define(
      `Estimated contribution as a share of revenue, against the share the budget plans. On plan: no more than ${MARGIN_BANDS.onPlan} points under. Below plan: up to ${MARGIN_BANDS.belowPlan} points under. Well below plan: further than that.`,
      reporting,
    ),
    utilization: define(
      `How much of what a unit can sell was used. Hotel: room nights sold out of room nights available. Restaurant: seat-hours used out of seat-hours on offer during service. Cafe: an estimate from transactions (${seating.guestsPerTransaction} guests each, ${formatPercent(seating.seatedShare)} seated, ${seating.hoursSeated} h at the table). Venue: people through the door out of capacity on event nights.`,
      'PMS, POS, reservations, ticket scans and guest lists',
    ),
    rating: define(`Average of the guest ratings of the last ${basis.ratingDays} days, from 1 to 5. The number in brackets is how many ratings it rests on.`, 'Feedback: reviews and surveys', 'Only guests who left a rating are counted.'),
    exceptions: define(
      'Findings that are open now: a failed import, an overdue check, stock at risk, a cost moving the wrong way. Each is found in the records, not entered by hand.',
      'Imports, maintenance, stock, reservations and finance records',
      `Covers ${units.length === 1 ? 'this unit' : `all ${units.length} units`}. Read again whenever the records change.`,
    ),
    mapped: define('Share of imported lines mapped to a product, room type or account. Unmapped lines are imported but cannot be reported by category.', 'Integrations', 'As of the last import of each unit.'),
    lastImport: define("When the unit's main import last delivered data: the POS, or the PMS for the hotel.", 'Integrations', 'A failed import shows when it first failed.'),
  }
}
