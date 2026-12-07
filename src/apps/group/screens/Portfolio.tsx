import { ChevronRight } from 'lucide-react'
import { Link } from 'react-router'

import { GROUP_SCREEN_LABELS, useAccess } from '@/core/access'
import { useOrg } from '@/core/context'
import { EmptyState, ErrorState, PageHeader, type AsyncStatus } from '@/design/patterns'

import { HeadlineKpis } from '../components/HeadlineKpis'
import { MeasureLegend } from '../components/MeasureLegend'
import { UnitCards, UnitCardsSkeleton } from '../components/UnitCards'
import { attainedOf, cardMeasures, measureDefinitions, money, percent, periodLabel } from '../lib/measures'
import { useGroupPerformance, useOpenExceptions } from '../lib/queries'

/**
 * Portfolio (spec 8.2): four headline figures for the group, then one card per
 * business unit, grouped by company. A persona who may not see operational
 * data gets the financial half: no exceptions, utilization or guest ratings.
 */
export function Portfolio() {
  const org = useOrg()
  const access = useAccess()
  const showOperations = access.can('view', { type: 'data', category: 'operational' })
  const performance = useGroupPerformance()
  const openExceptions = useOpenExceptions(showOperations)
  const exceptions = showOperations ? openExceptions : null

  const data = performance.data
  const units = (data?.units ?? []).filter((unit) => access.canSee('financial', unit.unitId))
  const status: AsyncStatus = performance.isPending ? 'loading' : performance.isError ? 'error' : units.length === 0 ? 'empty' : 'ready'
  const retry = () => void performance.refetch()
  const companies = (data?.companies ?? [])
    .map((company) => ({ ...company, units: units.filter((unit) => unit.companyId === company.id) }))
    .filter((company) => company.units.length > 0)

  return (
    <div data-slot="portfolio" className="space-y-6">
      <PageHeader title={GROUP_SCREEN_LABELS.portfolio} context={data ? `${org.root.name} · ${periodLabel(data.period)}` : org.root.name} />

      <HeadlineKpis scope="the group" performance={data} figures={data?.group} units={units} status={status} onRetry={retry} exceptions={exceptions} />

      <section aria-labelledby="portfolio-units" className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-1">
          <h2 id="portfolio-units" className="text-lg font-semibold text-foreground">
            Business units
          </h2>
          {data && status === 'ready' ? <MeasureLegend measures={cardMeasures(showOperations)} definitions={measureDefinitions(data, units)} /> : null}
        </div>

        {status === 'loading' ? (
          <UnitCardsSkeleton count={6} />
        ) : status === 'error' ? (
          <div className="rounded-lg border border-border bg-surface">
            <ErrorState title="The business units could not be loaded" message="Nothing was lost. Try again to read the sample data." onRetry={retry} />
          </div>
        ) : status === 'empty' ? (
          <div className="rounded-lg border border-border bg-surface">
            <EmptyState title="No business units to show" description="Units appear here once your role includes their figures." />
          </div>
        ) : (
          companies.map((company) => {
            const attained = attainedOf(company.current)
            const open = access.canOpenGroup('company', company.id)
            return (
              <section key={company.id} aria-label={company.name} data-company={company.id} className="space-y-3">
                <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
                  <h3 className="text-base font-semibold text-foreground">
                    {open ? (
                      <Link to={`/group/companies/${company.id}`} className="inline-flex items-center gap-1 hover:underline">
                        {company.name}
                        <ChevronRight className="size-4 text-muted-foreground" aria-hidden />
                      </Link>
                    ) : (
                      company.name
                    )}
                  </h3>
                  <p className="text-sm text-muted-foreground">
                    {money(company.current.revenue)}
                    {attained === null ? '' : ` · ${percent(attained)} of target`}
                  </p>
                </div>
                <UnitCards units={company.units} exceptions={exceptions} headingLevel={4} />
              </section>
            )
          })
        )}
      </section>
    </div>
  )
}
