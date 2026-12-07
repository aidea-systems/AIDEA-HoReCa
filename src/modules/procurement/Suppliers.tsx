import { useQuery } from '@tanstack/react-query'
import { Link } from 'react-router'

import { demoNow, formatChange, formatDate, formatMoney, formatNumber, formatPercent } from '@/core/format'
import { DataTable, EmptyState, KpiCard, PageHeader, RecordDrawer, StatusChip, SummaryFacts, type DataTableColumn } from '@/design/patterns'
import { getSupplier, listSuppliers, type SupplierView } from '@/data/repositories'

import { countOf, define, loadError, statusOf, useRecordParam, useUnit, wholeMoney } from '../shared'
import { ORDER_STATUS } from './labels'

const SOURCE = 'Supplier records, price lists and orders entered here'
/** A price change is worth a chip from this size upward. */
const NOTABLE_RISE = 0.03

/** Suppliers (spec 8.3): who the unit buys from, on what terms, and how their prices moved. */
export function Suppliers() {
  const { unitId, unitName, labelOf } = useUnit()
  const [recordId, setRecord] = useRecordParam()
  const suppliers = useQuery({ queryKey: ['unit', unitId, 'suppliers'], queryFn: () => listSuppliers(unitId) })
  const rows = suppliers.data ?? []
  const now = demoNow()
  const rises = rows.filter((supplier) => (supplier.lastPriceChange?.change ?? 0) >= NOTABLE_RISE && now.getTime() - (supplier.lastPriceChange?.at.getTime() ?? 0) < 30 * 86_400_000)
  const spend = rows.reduce((total, supplier) => total + supplier.spend, 0)
  const top = [...rows].sort((a, b) => b.spend - a.spend)[0]
  const deliveries = rows.filter((supplier) => supplier.items > 0)
  const onTime = deliveries.length > 0 ? deliveries.reduce((total, supplier) => total + supplier.onTime, 0) / deliveries.length : null

  const columns: DataTableColumn<SupplierView>[] = [
    {
      id: 'supplier',
      header: 'Supplier',
      sortValue: (supplier) => supplier.name,
      cell: (supplier) => (
        <span className="block min-w-0">
          <span className="block truncate font-medium text-foreground">{supplier.name}</span>
          <span className="block truncate text-sm text-muted-foreground">
            {supplier.category} · {supplier.city}
          </span>
        </span>
      ),
    },
    { id: 'items', header: 'Items', align: 'right', hideOnPhone: true, sortValue: (supplier) => supplier.items, cell: (supplier) => formatNumber(supplier.items) },
    { id: 'open', header: 'Open orders', align: 'right', hideOnPhone: true, sortValue: (supplier) => supplier.openOrders, cell: (supplier) => formatNumber(supplier.openOrders) },
    { id: 'spend', header: 'Ordered, 90 days', align: 'right', sortValue: (supplier) => supplier.spend, cell: (supplier) => wholeMoney(supplier.spend) },
    {
      id: 'on-time',
      header: 'On time',
      align: 'right',
      hideOnPhone: true,
      sortValue: (supplier) => supplier.onTime,
      cell: (supplier) => formatPercent(supplier.onTime),
      definition: define('Deliveries that arrived on the expected date, as a share of all deliveries of the supplier.', SOURCE, now, 'A figure kept on the supplier record in the sample data.'),
    },
    { id: 'lead', header: 'Lead time', align: 'right', hideOnPhone: true, sortValue: (supplier) => supplier.leadTimeDays, cell: (supplier) => countOf(supplier.leadTimeDays, 'day') },
    {
      id: 'price',
      header: 'Last price change',
      sortValue: (supplier) => supplier.lastPriceChange?.change ?? 0,
      cell: (supplier) => {
        const change = supplier.lastPriceChange
        if (!change) return <span className="text-muted-foreground">None on record</span>
        const text = `${formatChange(change.change)} on ${formatDate(change.at)}`
        return change.change >= NOTABLE_RISE ? <StatusChip tone="warn" label={text} /> : <span className="text-muted-foreground">{text}</span>
      },
    },
  ]

  return (
    <div data-slot="suppliers" className="space-y-6">
      <PageHeader title={labelOf('procurement/suppliers', 'Suppliers')} context={unitName} />

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <KpiCard label="Suppliers" value={suppliers.data ? formatNumber(rows.length) : undefined} status={statusOf(suppliers)} error={loadError('The suppliers', suppliers)} definition={define('Suppliers of the company that supply at least one stock item of this unit, or have an order open with it.', SOURCE, now, 'All active suppliers.')} />
        <KpiCard
          label="Ordered, last 90 days"
          value={suppliers.data ? wholeMoney(spend) : undefined}
          status={statusOf(suppliers)}
          error={loadError('The suppliers', suppliers)}
          definition={define('The value of all orders of this unit over the last 90 days, without drafts and rejected orders.', SOURCE, now, 'Order values without VAT.')}
          footer={top && top.spend > 0 ? <p className="truncate text-sm text-muted-foreground">Most with {top.name}</p> : undefined}
        />
        <KpiCard
          label="Price rises, last 30 days"
          value={suppliers.data ? countOf(rises.length, 'supplier') : undefined}
          status={statusOf(suppliers)}
          error={loadError('The suppliers', suppliers)}
          definition={define(`Suppliers whose latest price change, averaged over the items it touched, was a rise of ${formatPercent(NOTABLE_RISE)} or more in the last 30 days.`, SOURCE, now, 'Items this unit buys.')}
          footer={rises[0] ? <p className="truncate text-sm text-muted-foreground">{rises.map((supplier) => supplier.name).join(', ')}</p> : undefined}
        />
        <KpiCard label="Delivered on time" value={suppliers.data ? (onTime === null ? undefined : formatPercent(onTime)) : undefined} status={statusOf(suppliers)} error={loadError('The suppliers', suppliers)} definition={define('The average on-time share of the suppliers this unit buys from. Not weighted by order value.', SOURCE, now, `${countOf(deliveries.length, 'supplier')}.`)} />
      </div>

      <DataTable
        label="Suppliers"
        rows={rows}
        columns={columns}
        getRowId={(supplier) => supplier.id}
        searchText={(supplier) => `${supplier.name} ${supplier.category} ${supplier.city}`}
        searchPlaceholder="Search suppliers"
        filters={[{ id: 'category', label: 'Category', options: [...new Set(rows.map((supplier) => supplier.category))].sort().map((category) => ({ value: category, label: category })), matches: (supplier, value) => supplier.category === value }]}
        onRowClick={(supplier) => setRecord(supplier.id)}
        selectedRowId={recordId ?? undefined}
        status={statusOf(suppliers)}
        error={loadError('The suppliers', suppliers)}
        empty={{ title: 'No suppliers yet', description: 'A supplier appears here once one of the stock items is bought from it.' }}
      />

      <SupplierDrawer unitId={unitId} supplierId={recordId} onClose={() => setRecord(null)} />
    </div>
  )
}

function SupplierDrawer({ unitId, supplierId, onClose }: { unitId: string; supplierId: string | null; onClose: () => void }) {
  const { linkTo } = useUnit()
  const query = useQuery({ queryKey: ['unit', unitId, 'supplier', supplierId], queryFn: () => getSupplier(unitId, supplierId ?? ''), enabled: supplierId !== null, retry: false })
  const supplier = query.data
  const orders = linkTo('procurement')
  const inventory = linkTo('inventory')

  return (
    <RecordDrawer
      open={supplierId !== null}
      onOpenChange={(open) => (open ? undefined : onClose())}
      title={supplier?.name ?? 'Supplier'}
      subtitle={supplier ? `${supplier.category} · ${supplier.city}` : undefined}
      chip={supplier?.lastPriceChange && supplier.lastPriceChange.change >= NOTABLE_RISE ? <StatusChip tone="warn" label={`Prices ${formatChange(supplier.lastPriceChange.change)}`} /> : undefined}
      status={supplierId === null ? 'ready' : (statusOf(query) ?? 'ready')}
      error={loadError('The supplier', query)}
      summary={
        supplier ? (
          <SummaryFacts
            facts={[
              { label: 'Contact', value: supplier.contactName },
              { label: 'Phone', value: supplier.phone },
              { label: 'Email', value: supplier.email },
              { label: 'Payment terms', value: countOf(supplier.paymentTermsDays, 'day') },
              { label: 'Lead time', value: countOf(supplier.leadTimeDays, 'day') },
              { label: 'Delivered on time', value: formatPercent(supplier.onTime) },
              { label: 'Rating', value: `${supplier.rating.toFixed(1)} of 5` },
              { label: 'Ordered, 90 days', value: wholeMoney(supplier.spend) },
            ]}
          />
        ) : undefined
      }
      tabs={
        supplier
          ? [
              {
                id: 'prices',
                label: 'Price history',
                content:
                  supplier.prices.length > 0 ? (
                    <ul className="divide-y divide-border">
                      {supplier.prices.map((price) => (
                        <li key={price.itemId} className="space-y-1 py-2">
                          <div className="flex items-start justify-between gap-3">
                            {inventory ? (
                              <Link to={`${inventory}?record=${price.itemId}`} className="min-w-0 truncate text-base font-medium text-foreground hover:underline">
                                {price.itemName}
                              </Link>
                            ) : (
                              <span className="min-w-0 truncate text-base font-medium text-foreground">{price.itemName}</span>
                            )}
                            <span className="shrink-0 text-base text-foreground">
                              {formatMoney(price.price)} / {price.unit}
                            </span>
                          </div>
                          <p className="text-sm text-muted-foreground">
                            {price.change !== undefined && price.changedAt && price.previousPrice !== undefined
                              ? `${formatChange(price.change)} on ${formatDate(price.changedAt)}, from ${formatMoney(price.previousPrice)}`
                              : 'No change on record'}
                            {price.history.length > 2 ? ` · ${price.history.length} prices since ${formatDate(price.history[0].from)}` : ''}
                          </p>
                        </li>
                      ))}
                    </ul>
                  ) : (
                    <EmptyState size="sm" title="No items bought here" description="The price list of the supplier holds none of this unit's stock items." />
                  ),
              },
              {
                id: 'orders',
                label: 'Orders',
                content:
                  supplier.orders.length > 0 ? (
                    <ul className="divide-y divide-border">
                      {supplier.orders.map((order) => {
                        const line = (
                          <>
                            <span className="min-w-0">
                              <span className="block text-base font-medium text-foreground">{order.number}</span>
                              <span className="block text-sm text-muted-foreground">
                                {formatDate(order.createdAt)} · {formatMoney(order.total)}
                              </span>
                            </span>
                            <StatusChip tone={ORDER_STATUS[order.status].tone} label={ORDER_STATUS[order.status].label} />
                          </>
                        )
                        return (
                          <li key={order.id}>
                            {orders ? (
                              <Link to={`${orders}?record=${order.id}`} className="flex items-center justify-between gap-3 py-2 hover:bg-surface-muted max-md:min-h-11">
                                {line}
                              </Link>
                            ) : (
                              <div className="flex items-center justify-between gap-3 py-2">{line}</div>
                            )}
                          </li>
                        )
                      })}
                    </ul>
                  ) : (
                    <EmptyState size="sm" title="No orders yet" description="Orders of this unit with the supplier appear here." />
                  ),
              },
            ]
          : []
      }
    />
  )
}
