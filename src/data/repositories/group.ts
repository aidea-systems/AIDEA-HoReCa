import { failedSince } from '../domain/analysis'
import { addFigures, CAFE_SEATING, measurePeriod, NO_FIGURES, RATING_DAYS, unitMeasures, type PeriodFigures, type UnitMeasures, type UtilizationKind } from '../domain/measures'
import type { DemoWorld } from '../types/world'
import type { OrgIndustry } from './organization'
import { read } from './runtime'

/* ---------- Views ---------- */

/** Money of one period, for a unit, a company or the group. */
export interface PeriodFiguresView {
  revenue: number
  /** The monthly revenue targets, counted by day over the period. */
  target: number
  costOfGoods: number
  labour: number
  /** Revenue less cost of goods and labour. An estimate: nothing else is deducted. */
  contribution: number
  /** The contribution the budget allows on this revenue. */
  plannedContribution: number
}

export type UtilizationKindView = UtilizationKind

/** The import a unit's figures depend on. */
export interface UnitImportView {
  /** The connector on the Integrations screen. */
  connectorId: string
  /** "POS import" */
  source: string
  /** The last import that worked. */
  updatedAt: Date
  failed: boolean
  failedSince?: Date
  /** Share of imported lines mapped to a product, room or account, 0 to 1. */
  mapped: number
}

export interface UnitPerformanceView {
  unitId: string
  name: string
  companyId: string
  industry: OrgIndustry
  city: string
  /** Set for an outlet: the unit it lives in. */
  parentUnitId?: string
  current: PeriodFiguresView
  previous: PeriodFiguresView
  utilization: { kind: UtilizationKindView; value: number | null; estimate: boolean }
  rating: { average: number | null; count: number }
  import?: UnitImportView
}

export interface ConsolidatedView {
  current: PeriodFiguresView
  previous: PeriodFiguresView
}

export interface GroupPerformanceView {
  /** The period every figure covers, and the one it is compared with. Both ends included. */
  period: { days: number; from: Date; to: Date; previousFrom: Date; previousTo: Date }
  calculatedAt: Date
  /** How the figures were worked out, for the definition popovers. */
  basis: { ratingDays: number; cafeSeating: { guestsPerTransaction: number; seatedShare: number; hoursSeated: number } }
  group: ConsolidatedView & { id: string; name: string }
  companies: (ConsolidatedView & { id: string; name: string; city: string; unitIds: string[] })[]
  /** In the order of the organization: outlets follow the unit they live in. */
  units: UnitPerformanceView[]
}

/* ---------- Helpers ---------- */

const toFigures = (figures: PeriodFigures): PeriodFiguresView => ({
  revenue: figures.revenue,
  target: figures.target,
  costOfGoods: figures.costOfGoods,
  labour: figures.labour,
  contribution: figures.revenue - figures.costOfGoods - figures.labour,
  plannedContribution: figures.revenue - figures.plannedCosts,
})

const SOURCE = { pos: 'POS import', pms: 'PMS import' } as const

function toUnitView(measures: UnitMeasures): UnitPerformanceView {
  const { unit, utilization, rating } = measures
  const connector = measures.import
  return {
    unitId: unit.id,
    name: unit.name,
    companyId: unit.companyId,
    industry: unit.industry,
    city: unit.city,
    parentUnitId: unit.parentUnitId,
    current: toFigures(measures.current),
    previous: toFigures(measures.previous),
    utilization: { ...utilization },
    rating: { ...rating },
    import: connector
      ? {
          connectorId: connector.id,
          source: connector.kind === 'pms' ? SOURCE.pms : SOURCE.pos,
          updatedAt: connector.lastSuccessAt,
          failed: connector.status === 'failed',
          failedSince: failedSince(connector),
          mapped: connector.mapping,
        }
      : undefined,
  }
}

function consolidate(measures: UnitMeasures[]): ConsolidatedView {
  // Consolidation is a plain sum. Sales an outlet charges to a hotel room appear at both; the rules are not decided (spec 12).
  return {
    current: toFigures(measures.reduce((total, entry) => addFigures(total, entry.current), NO_FIGURES)),
    previous: toFigures(measures.reduce((total, entry) => addFigures(total, entry.previous), NO_FIGURES)),
  }
}

/** Shared with the assistant, so its answers and the screens always agree. */
export function groupPerformanceOf(world: DemoWorld): GroupPerformanceView {
  // Outlets follow the unit they live in, as in the organization tree.
  const ordered = world.units
    .filter((unit) => !unit.parentUnitId)
    .flatMap((unit) => [unit, ...world.units.filter((outlet) => outlet.parentUnitId === unit.id)])
  const measures = ordered.map((unit) => unitMeasures(world, unit))
  return {
    period: measurePeriod(world),
    calculatedAt: world.anchor,
    basis: { ratingDays: RATING_DAYS, cafeSeating: { ...CAFE_SEATING } },
    group: { id: world.group.id, name: world.group.name, ...consolidate(measures) },
    companies: world.companies.map((company) => {
      const own = measures.filter((entry) => entry.unit.companyId === company.id)
      return { id: company.id, name: company.name, city: company.city, unitIds: own.map((entry) => entry.unit.id), ...consolidate(own) }
    }),
    units: measures.map(toUnitView),
  }
}

/* ---------- Reads ---------- */

/**
 * The common measures of every business unit, with the group and each company
 * consolidated (spec 8.2). Portfolio, Compare and the company page all read this.
 */
export function getGroupPerformance(): Promise<GroupPerformanceView> {
  return read((world) => groupPerformanceOf(world))
}
