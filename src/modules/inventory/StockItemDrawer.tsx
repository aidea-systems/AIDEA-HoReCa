import { useQuery } from '@tanstack/react-query'

import type { InventoryConfig } from '@/core/packs'
import { formatDate, formatDateTime, formatMoney, formatPercent } from '@/core/format'
import { EmptyState, RecordDrawer, StatusChip, SummaryFacts } from '@/design/patterns'
import { getStockItem } from '@/data/repositories'

import { NO_VALUE, loadError, quantity, signedQuantity, statusOf } from '../shared'
import { LEVELS, MOVEMENT_LABELS, coverText, isFlagged, levelOf } from './labels'

/** One stock item: where it is, what the last count found, what it costs, and its movements. */
export function StockItemDrawer({ itemId, onClose, config }: { itemId: string | null; onClose: () => void; config: InventoryConfig }) {
  const query = useQuery({ queryKey: ['stock-item', itemId], queryFn: () => getStockItem(itemId ?? ''), enabled: itemId !== null, retry: false })
  const item = query.data
  const level = item ? LEVELS[levelOf(item)] : undefined
  const variance = item?.variance
  const extras = config.extraColumns
    .map((column) => ({ label: column.label, value: column.id === 'vintage' ? item?.vintage : item?.linenState }))
    .filter((extra) => extra.value !== undefined)

  return (
    <RecordDrawer
      open={itemId !== null}
      onOpenChange={(open) => (open ? undefined : onClose())}
      title={item?.name ?? 'Stock item'}
      subtitle={item ? `${item.category}${item.supplierName ? ` · ${item.supplierName}` : ''}` : undefined}
      chip={level ? <StatusChip tone={level.tone} label={level.label} /> : undefined}
      status={itemId === null ? 'ready' : (statusOf(query) ?? 'ready')}
      error={loadError('The stock item', query)}
      summary={
        item ? (
          <SummaryFacts
            facts={[
              { label: 'On hand', value: quantity(item.onHand, item.unit) },
              { label: 'Value', value: formatMoney(item.value) },
              { label: 'Days of cover', value: coverText(item.daysOfCover) },
              { label: `Cost per ${item.unit}`, value: formatMoney(item.cost) },
              { label: 'Reorder point', value: quantity(item.reorderPoint, item.unit) },
              { label: 'Par level', value: quantity(item.par, item.unit) },
              { label: 'Use per trading day', value: item.dailyUsage > 0 ? quantity(item.dailyUsage, item.unit) : NO_VALUE },
              { label: 'Keeps', value: item.perishable ? 'Perishable' : 'Long life' },
              ...extras.map((extra) => ({ label: extra.label, value: String(extra.value) })),
            ]}
          />
        ) : undefined
      }
      tabs={
        item
          ? [
              {
                id: 'count',
                label: 'Last count',
                content: variance ? (
                  <div className="space-y-3">
                    {isFlagged(variance, config.varianceAlertShare) ? (
                      <StatusChip tone="warn" label={variance.ofUsage === null ? 'Missing stock' : `${formatPercent(variance.ofUsage)} of expected use missing`} />
                    ) : null}
                    <SummaryFacts
                      facts={[
                        { label: 'Counted', value: formatDate(variance.countedAt) },
                        { label: variance.missing > 0 ? 'Missing' : 'Surplus', value: quantity(Math.abs(variance.missing), item.unit) },
                        { label: 'At cost', value: formatMoney(Math.abs(variance.value)) },
                        { label: 'Share of expected use', value: variance.ofUsage === null ? NO_VALUE : formatPercent(Math.abs(variance.ofUsage), 1) },
                      ]}
                    />
                    <p className="text-sm text-muted-foreground">
                      {config.expectedConsumption.label} rests on {config.expectedConsumption.basis}. The count found {variance.missing > 0 ? 'less' : 'more'} than the books expected; a variance is flagged from{' '}
                      {formatPercent(config.varianceAlertShare)} of the expected use upward.
                    </p>
                  </div>
                ) : (
                  <EmptyState size="sm" title="The last count agreed with the books" description="A difference between what was counted and what was expected appears here." />
                ),
              },
              ...(item.byLocation.length > 1
                ? [
                    {
                      id: 'locations',
                      label: 'Locations',
                      content: (
                        <ul className="divide-y divide-border">
                          {item.byLocation.map((entry) => (
                            <li key={entry.locationId} className="flex items-center justify-between gap-3 py-2 text-base">
                              <span className="text-foreground">{entry.locationName}</span>
                              <span className="text-muted-foreground">{quantity(entry.qty, item.unit)}</span>
                            </li>
                          ))}
                        </ul>
                      ),
                    },
                  ]
                : []),
              {
                id: 'prices',
                label: 'Purchase price',
                content:
                  item.priceHistory.length > 0 ? (
                    <ul className="divide-y divide-border">
                      {[...item.priceHistory].reverse().map((price, index, list) => {
                        const before = list[index + 1]?.price
                        const change = before ? (price.price - before) / before : null
                        return (
                          <li key={price.from.toISOString()} className="flex items-center justify-between gap-3 py-2 text-base">
                            <span className="text-muted-foreground">From {formatDate(price.from)}</span>
                            <span className="text-foreground">
                              {formatMoney(price.price)}
                              {change ? <span className="ml-2 text-sm text-muted-foreground">{`${change > 0 ? '+' : ''}${(change * 100).toFixed(1)}%`}</span> : null}
                            </span>
                          </li>
                        )
                      })}
                    </ul>
                  ) : (
                    <EmptyState size="sm" title="No supplier price on record" description="Prices appear here once the item is on a supplier's price list." />
                  ),
              },
            ]
          : []
      }
      history={
        item ? (
          item.movements.length > 0 ? (
            <ul className="divide-y divide-border">
              {item.movements.map((movement) => (
                <li key={movement.id} className="flex items-start justify-between gap-3 py-2">
                  <span className="min-w-0">
                    <span className="block text-base text-foreground">{MOVEMENT_LABELS[movement.type]}</span>
                    <span className="block truncate text-sm text-muted-foreground">{[formatDateTime(movement.at), movement.reference, movement.by].filter(Boolean).join(' · ')}</span>
                  </span>
                  <span className="shrink-0 text-base text-foreground">{signedQuantity(movement.qty, movement.unit)}</span>
                </li>
              ))}
            </ul>
          ) : (
            <EmptyState size="sm" title="No movements yet" />
          )
        ) : undefined
      }
    />
  )
}
