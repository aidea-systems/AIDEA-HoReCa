import { ArrowUpRight } from 'lucide-react'
import { Link } from 'react-router'

import { ADMIN_SCREEN_LABELS, useAccess } from '@/core/access'
import { useOrg } from '@/core/context'
import { EmptyState, ErrorState, PageHeader, type AsyncStatus } from '@/design/patterns'

import { HeadlineKpis } from '../components/HeadlineKpis'
import { MeasureLegend } from '../components/MeasureLegend'
import { PeopleWithAccess } from '../components/PeopleWithAccess'
import { UnitCards, UnitCardsSkeleton } from '../components/UnitCards'
import { cardMeasures, measureDefinitions, periodLabel } from '../lib/measures'
import { useGroupPerformance, useOpenExceptions } from '../lib/queries'

/**
 * A company (spec 8.2): its consolidated figures, its business units and the
 * people with access. The route has already checked that the company exists
 * and that the persona may open it.
 */
export function Company({ companyId }: { companyId: string }) {
  const org = useOrg()
  const access = useAccess()
  const showOperations = access.can('view', { type: 'data', category: 'operational' }, companyId)
  // Who holds which role is administration: shown to those who may open Users and roles.
  const showPeople = access.canOpenAdmin('users')
  const performance = useGroupPerformance()
  const openExceptions = useOpenExceptions(showOperations)

  const node = org.byId.get(companyId)
  const data = performance.data
  const company = data?.companies.find((entry) => entry.id === companyId)
  const units = (data?.units ?? []).filter((unit) => unit.companyId === companyId && access.canSee('financial', unit.unitId))
  const status: AsyncStatus = performance.isPending ? 'loading' : performance.isError ? 'error' : !company || units.length === 0 ? 'empty' : 'ready'
  const retry = () => void performance.refetch()
  const exceptions = showOperations ? { ...openExceptions, entries: openExceptions.entries.filter((entry) => units.some((unit) => unit.unitId === entry.unitId)) } : null

  const name = node?.name ?? company?.name ?? 'Company'
  const context = ['Company', company?.city, data ? periodLabel(data.period) : undefined].filter(Boolean).join(' · ')

  return (
    <div data-slot="company" className="space-y-6">
      <PageHeader title={name} context={context} />

      <HeadlineKpis scope={name} performance={data} figures={company} units={units} status={status} onRetry={retry} exceptions={exceptions} />

      <section aria-labelledby="company-units" className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-1">
          <h2 id="company-units" className="text-lg font-semibold text-foreground">
            Business units
          </h2>
          {data && status === 'ready' ? <MeasureLegend measures={cardMeasures(showOperations)} definitions={measureDefinitions(data, units)} /> : null}
        </div>
        {status === 'loading' ? (
          <UnitCardsSkeleton />
        ) : status === 'error' ? (
          <div className="rounded-lg border border-border bg-surface">
            <ErrorState title="The business units could not be loaded" message="Nothing was lost. Try again to read the sample data." onRetry={retry} />
          </div>
        ) : status === 'empty' ? (
          <div className="rounded-lg border border-border bg-surface">
            <EmptyState title="No business units to show" description="This company has no units your role includes." />
          </div>
        ) : (
          <UnitCards units={units} exceptions={exceptions} />
        )}
      </section>

      {showPeople ? (
        <section aria-labelledby="company-people" className="space-y-4">
          <div className="flex flex-wrap items-baseline justify-between gap-x-6 gap-y-1">
            <h2 id="company-people" className="text-lg font-semibold text-foreground">
              People with access
            </h2>
            <Link to="/admin/users" className="inline-flex items-center gap-1 text-sm font-medium text-primary hover:underline">
              {ADMIN_SCREEN_LABELS.users}
              <ArrowUpRight className="size-3.5" aria-hidden />
            </Link>
          </div>
          <PeopleWithAccess companyId={companyId} />
        </section>
      ) : null}
    </div>
  )
}
