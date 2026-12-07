import { formatDate, formatDateTime, formatMoney, formatPercent } from '@/core/format'
import { EmptyState, RecordDrawer, SummaryFacts } from '@/design/patterns'
import type { StockCountLineView, StockCountView } from '@/data/repositories'

import { countOf, quantity, signedMoney, signedQuantity } from '../shared'

/** The lines of a count that disagreed with the books, largest value first. */
export function CountVarianceLines({ lines, onOpenItem }: { lines: StockCountLineView[]; onOpenItem?: (itemId: string) => void }) {
  const differing = lines.filter((line) => line.variance !== 0).sort((a, b) => Math.abs(b.varianceValue) - Math.abs(a.varianceValue))
  if (differing.length === 0) return <EmptyState size="sm" title="Every line agreed with the books" description="Nothing is missing and nothing was found beyond what was expected." />
  return (
    <ul data-slot="count-variances" className="divide-y divide-border">
      {differing.map((line) => {
        const text = (
          <>
            <span className="min-w-0">
              <span className="block truncate text-base font-medium text-foreground">{line.name}</span>
              <span className="block text-sm text-muted-foreground">
                Expected {quantity(line.expected, line.unit)}, counted {quantity(line.counted, line.unit)}
                {line.ofUsage !== null && line.variance < 0 ? ` · ${formatPercent(line.ofUsage, 1)} of expected use` : ''}
              </span>
            </span>
            <span className="shrink-0 text-right">
              <span className="block text-base text-foreground">{signedQuantity(line.variance, line.unit)}</span>
              <span className="block text-sm text-muted-foreground">{signedMoney(line.varianceValue)}</span>
            </span>
          </>
        )
        return (
          <li key={line.itemId}>
            {onOpenItem ? (
              <button type="button" onClick={() => onOpenItem(line.itemId)} className="flex w-full items-start justify-between gap-3 py-2 text-left hover:bg-surface-muted max-md:min-h-11">
                {text}
              </button>
            ) : (
              <div className="flex items-start justify-between gap-3 py-2">{text}</div>
            )}
          </li>
        )
      })}
    </ul>
  )
}

/** One recorded stock count with its variances. */
export function StockCountDrawer({
  count,
  open,
  loading,
  onClose,
  onOpenItem,
}: {
  count: StockCountView | undefined
  open: boolean
  loading: boolean
  onClose: () => void
  onOpenItem: (itemId: string) => void
}) {
  return (
    <RecordDrawer
      open={open}
      onOpenChange={(next) => (next ? undefined : onClose())}
      title={count ? `Count of ${formatDate(count.countedAt)}` : 'Stock count'}
      subtitle={count ? `${count.location.name} · ${count.by}` : undefined}
      status={loading ? 'loading' : count ? 'ready' : 'empty'}
      summary={
        count ? (
          <SummaryFacts
            facts={[
              { label: 'Counted', value: formatDateTime(count.countedAt) },
              { label: 'Period from', value: formatDate(count.periodStart) },
              { label: 'Items counted', value: countOf(count.lines.length, 'item') },
              { label: 'Lines that differ', value: String(count.lines.filter((line) => line.variance !== 0).length) },
              { label: 'Missing at cost', value: formatMoney(count.missingValue) },
              { label: 'Surplus at cost', value: formatMoney(count.surplusValue) },
            ]}
          />
        ) : undefined
      }
      tabs={count ? [{ id: 'variances', label: 'Variances', content: <CountVarianceLines lines={count.lines} onOpenItem={onOpenItem} /> }] : []}
    />
  )
}
