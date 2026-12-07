import { useQuery } from '@tanstack/react-query'

import { demoNow } from '@/core/format'
import { FreshnessChip } from '@/design/patterns'
import { getSalesImport, type SalesImportView } from '@/data/repositories'

/** The freshness of an import that has already been read with the figures it belongs to. */
export function ImportFreshness({ source, className }: { source: SalesImportView | undefined; className?: string }) {
  if (!source) return null
  return (
    <FreshnessChip
      source={source.source}
      updatedAt={source.failed ? (source.failedSince ?? source.updatedAt) : source.updatedAt}
      now={demoNow()}
      status={source.failed ? 'error' : undefined}
      // Imports arrive through the day; a figure that rests on one is stale after two hours without it.
      staleAfterMinutes={120}
      className={className}
    />
  )
}

/**
 * The freshness chip of the sales import a unit's figures rest on (spec 2.3:
 * every imported figure says where it came from and how old it is). Absent for
 * a unit that imports no sales.
 */
export function ImportChip({ unitId, className }: { unitId: string; className?: string }) {
  const query = useQuery({ queryKey: ['unit', unitId, 'sales-import'], queryFn: () => getSalesImport(unitId) })
  if (query.isPending) return <FreshnessChip source="" now={demoNow()} status="loading" className={className} />
  if (!query.data) return null
  return <ImportFreshness source={query.data} className={className} />
}
