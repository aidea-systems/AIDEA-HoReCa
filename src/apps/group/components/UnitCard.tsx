import type { ReactNode } from 'react'
import { Link } from 'react-router'

import { useAccess } from '@/core/access'
import { CONTEXT_ICONS, useOrg } from '@/core/context'
import { demoNow, formatNumber } from '@/core/format'
import { industryName, usePacks } from '@/core/packs'
import { term } from '@/core/terminology'
import { FreshnessChip, LoadingRegion, Skeleton, StatusChip, type AsyncStatus } from '@/design/patterns'
import { Progress } from '@/design/ui/progress'
import type { UnitPerformanceView } from '@/data/repositories'

import { worstSeverity, type OpenException } from '../lib/exceptions'
import { attainedOf, contributionShare, marginSignal, money, percent } from '../lib/measures'

function Fact({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="flex min-h-6 items-center justify-between gap-3">
      <dt className="truncate text-sm text-muted-foreground">{label}</dt>
      <dd className="flex shrink-0 items-center gap-1.5 text-base text-foreground">{children}</dd>
    </div>
  )
}

export interface UnitCardProps {
  unit: UnitPerformanceView
  /** Utilization, guest rating and exceptions are operational: absent for a persona who may not see them. */
  showOperations: boolean
  /** The persona's open exceptions of this unit. */
  exceptions: OpenException[]
  exceptionsStatus: AsyncStatus
  /** The heading level of the unit's name, so the page outline stays in order. */
  headingLevel?: 3 | 4
}

/**
 * One business unit on the Portfolio and on a company page (spec 8.2): revenue
 * against target, margin signal, utilization in the words of its industry,
 * guest rating, exception count and freshness. The whole card opens the unit.
 */
export function UnitCard({ unit, showOperations, exceptions, exceptionsStatus, headingLevel = 3 }: UnitCardProps) {
  const Heading = headingLevel === 3 ? 'h3' : 'h4'
  const access = useAccess()
  const org = useOrg()
  const packs = usePacks()
  const pack = packs[unit.industry]
  const Icon = CONTEXT_ICONS[pack.accent]
  const href = access.unitLanding(unit.unitId)
  const parent = unit.parentUnitId ? org.byId.get(unit.parentUnitId) : undefined

  const attained = attainedOf(unit.current)
  const margin = marginSignal(unit.current)
  const severity = worstSeverity(exceptions)
  const connector = unit.import

  return (
    <article
      data-slot="unit-card"
      data-unit={unit.unitId}
      className="relative flex flex-col gap-3 rounded-lg border border-border bg-surface p-4 transition-colors focus-within:border-border-strong hover:border-border-strong"
    >
      <header className="flex items-start gap-3">
        <span data-accent={pack.accent} className="flex size-8 shrink-0 items-center justify-center rounded-md bg-primary text-primary-foreground">
          <Icon className="size-4" aria-hidden />
        </span>
        <div className="min-w-0">
          <Heading className="truncate text-lg leading-tight font-semibold text-foreground">
            {href ? (
              // The link covers the card, so the whole card opens the unit and its name is what a screen reader hears.
              <Link to={href} className="after:absolute after:inset-0 after:rounded-lg">
                {unit.name}
              </Link>
            ) : (
              unit.name
            )}
          </Heading>
          <p className="truncate text-sm text-muted-foreground">
            {industryName(pack)} · {parent ? `Outlet of ${parent.name}` : unit.city}
          </p>
        </div>
      </header>

      <div className="space-y-1.5">
        <div className="flex items-baseline justify-between gap-3">
          <p className="text-xl font-semibold tracking-tight text-foreground">{money(unit.current.revenue)}</p>
          <p className="text-sm text-muted-foreground">{attained === null ? 'No target' : `${percent(attained)} of target`}</p>
        </div>
        <Progress
          value={Math.round(Math.min(attained ?? 0, 1) * 100)}
          aria-label={`${unit.name}: revenue against target`}
          className="h-1.5 bg-surface-muted"
        />
      </div>

      <dl className="space-y-1">
        <Fact label="Margin signal">
          <span className="text-sm text-muted-foreground">{percent(contributionShare(unit.current))}</span>
          <StatusChip label={margin.label} tone={margin.tone} size="sm" />
        </Fact>
        {showOperations ? (
          <>
            <Fact label={term(pack.terms, 'utilization')}>
              {unit.utilization.estimate ? <StatusChip label="Estimate" size="sm" /> : null}
              {percent(unit.utilization.value)}
            </Fact>
            <Fact label="Guest rating">
              {unit.rating.average === null ? (
                <span className="text-muted-foreground">No ratings</span>
              ) : (
                <>
                  {formatNumber(unit.rating.average, 1)}
                  <span className="text-sm text-muted-foreground">({unit.rating.count})</span>
                </>
              )}
            </Fact>
            <Fact label="Exceptions">
              {exceptionsStatus === 'loading' ? (
                <Skeleton className="h-5 w-16" />
              ) : exceptionsStatus === 'error' ? (
                <span className="text-sm text-muted-foreground">Not loaded</span>
              ) : severity === null ? (
                <StatusChip label="None open" tone="good" size="sm" />
              ) : (
                <StatusChip label={`${exceptions.length} open`} tone={severity === 'critical' ? 'bad' : severity === 'warning' ? 'warn' : 'neutral'} size="sm" />
              )}
            </Fact>
          </>
        ) : null}
      </dl>

      <div className="mt-auto pt-1">
        <FreshnessChip
          source={connector?.source ?? 'Import'}
          updatedAt={connector?.failed ? connector.failedSince : connector?.updatedAt}
          now={demoNow()}
          status={connector?.failed ? 'error' : connector ? undefined : 'empty'}
        />
      </div>
    </article>
  )
}

/** The shape of a unit card while the figures load. */
export function UnitCardSkeleton() {
  return (
    <LoadingRegion label="Loading business unit" className="flex flex-col gap-3 rounded-lg border border-border bg-surface p-4">
      <div className="flex items-center gap-3">
        <Skeleton className="size-8 rounded-md" />
        <div className="flex-1 space-y-1.5">
          <Skeleton className="h-4 w-32" />
          <Skeleton className="h-3 w-24" />
        </div>
      </div>
      <Skeleton className="h-6 w-28" />
      <Skeleton className="h-1.5 w-full" />
      <div className="space-y-2">
        <Skeleton className="h-3.5 w-full" />
        <Skeleton className="h-3.5 w-full" />
        <Skeleton className="h-3.5 w-2/3" />
      </div>
      <Skeleton className="h-6 w-40 rounded-md" />
    </LoadingRegion>
  )
}
