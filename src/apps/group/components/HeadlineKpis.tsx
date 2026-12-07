import { demoNow, formatNumber } from '@/core/format'
import { FreshnessChip, KpiCard, StatusChip, type AsyncStatus, type KpiDefinition } from '@/design/patterns'
import type { ConsolidatedView, GroupPerformanceView, UnitPerformanceView } from '@/data/repositories'

import {
  amountChange,
  attainedOf,
  comparisonLabel,
  contributionShare,
  importSummary,
  labourShare,
  measureDefinitions,
  money,
  NO_VALUE,
  percent,
  ratio,
  shareChange,
} from '../lib/measures'
import type { OpenExceptions } from '../lib/queries'

export interface HeadlineKpisProps {
  /** What the figures cover: "the group", "Mlin Coffee d.o.o.". */
  scope: string
  performance?: GroupPerformanceView
  /** The consolidated figures to show: the group's, or one company's. */
  figures?: ConsolidatedView
  /** The units behind those figures. */
  units: UnitPerformanceView[]
  status: AsyncStatus
  onRetry: () => void
  /** The open exceptions of those units. null for a persona who may not see operational data: the card is absent. */
  exceptions: OpenExceptions | null
}

/** What a definition popover says while there are no figures to define. */
const UNAVAILABLE: KpiDefinition = {
  definition: 'Shown once the figures have loaded.',
  source: NO_VALUE,
  calculatedAt: NO_VALUE,
  completeness: NO_VALUE,
}

/**
 * The four headline figures (spec 8.2): revenue against target, estimated
 * contribution, labour cost share, open exceptions. The Portfolio shows them
 * for the group and a company page for the company.
 */
export function HeadlineKpis({ scope, performance, figures, units, status, onRetry, exceptions }: HeadlineKpisProps) {
  const shown = status === 'ready' && performance ? figures : undefined
  const state = shown ? undefined : status === 'ready' ? 'empty' : status
  const definitions = performance ? measureDefinitions(performance, units) : null
  const comparison = performance ? comparisonLabel(performance.period) : ''
  const error = { onRetry }

  const imports = importSummary(units)
  const attained = shown ? attainedOf(shown.current) : null
  const labour = shown ? labourShare(shown.current) : null
  const planned = shown ? ratio(shown.current.contribution, shown.current.plannedContribution) : null

  const critical = exceptions?.entries.filter((entry) => entry.severity === 'critical').length ?? 0
  const unitsAffected = new Set(exceptions?.entries.map((entry) => entry.unitId)).size

  return (
    <section
      data-slot="headline-kpis"
      aria-label={`Headline figures for ${scope}`}
      className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-[repeat(auto-fit,minmax(15rem,1fr))]"
    >
      <KpiCard
        label="Revenue against target"
        status={state}
        error={error}
        value={shown ? money(shown.current.revenue) : undefined}
        change={shown ? amountChange(shown.current.revenue, shown.previous.revenue, comparison) : undefined}
        target={shown && attained !== null ? { label: `Target ${money(shown.current.target)}`, progress: attained } : undefined}
        definition={definitions ? { ...definitions.attained, definition: `${definitions.revenue.definition} ${definitions.attained.definition}` } : UNAVAILABLE}
        footer={
          shown ? (
            <FreshnessChip source={imports.source} updatedAt={imports.updatedAt} now={demoNow()} status={imports.failed ? 'error' : undefined} />
          ) : undefined
        }
      />
      <KpiCard
        // "Estimated" is the chip beside the label, so the label stays short enough for four cards in a row.
        label="Contribution"
        estimate
        status={state}
        error={error}
        value={shown ? money(shown.current.contribution) : undefined}
        change={shown ? amountChange(shown.current.contribution, shown.previous.contribution, comparison) : undefined}
        target={shown && planned !== null ? { label: `Planned ${money(shown.current.plannedContribution)}`, progress: planned } : undefined}
        definition={definitions?.contribution ?? UNAVAILABLE}
        footer={shown ? <p className="text-xs text-muted-foreground">{percent(contributionShare(shown.current), 1)} of revenue</p> : undefined}
      />
      <KpiCard
        label="Labour cost share"
        status={state}
        error={error}
        value={shown && labour !== null ? percent(labour, 1) : undefined}
        change={shown ? shareChange(labour, labourShare(shown.previous), comparison) : undefined}
        definition={definitions?.labour ?? UNAVAILABLE}
        footer={shown ? <p className="text-xs text-muted-foreground">{money(shown.current.labour)} of labour cost</p> : undefined}
      />
      {exceptions ? (
        <KpiCard
          label="Open exceptions"
          status={exceptions.status === 'ready' ? undefined : exceptions.status}
          error={{ onRetry: exceptions.retry }}
          value={formatNumber(exceptions.entries.length)}
          definition={definitions?.exceptions ?? UNAVAILABLE}
          footer={
            exceptions.status !== 'ready' ? undefined : exceptions.entries.length === 0 ? (
              <StatusChip label="Nothing needs attention" tone="good" />
            ) : (
              <div className="flex flex-wrap items-center gap-2">
                {critical > 0 ? <StatusChip label={`${critical} critical`} tone="bad" /> : null}
                <p className="text-xs text-muted-foreground">
                  in {unitsAffected} {unitsAffected === 1 ? 'unit' : 'units'}
                </p>
              </div>
            )
          }
        />
      ) : null}
    </section>
  )
}
