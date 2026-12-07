import { useQuery } from '@tanstack/react-query'
import { ClipboardList } from 'lucide-react'
import { Link } from 'react-router'

import type { InventoryConfig } from '@/core/packs'
import { demoNow, formatAge, formatDate, formatDateTime, formatMoney, formatPercent } from '@/core/format'
import { DataTable, ExceptionList, KpiCard, PageHeader, StatusChip, type DataTableColumn } from '@/design/patterns'
import { Button } from '@/design/ui/button'
import {
  listStockAlerts,
  listStockCounts,
  listStockItems,
  listStockLocations,
  listStockMovements,
  listStockTransfers,
  type StockCountView,
  type StockItemView,
  type StockMovementView,
  type StockTransferView,
} from '@/data/repositories'

import { ImportChip, ModuleTabs, NO_VALUE, countOf, define, loadError, quantity, signedMoney, signedQuantity, statusOf, useParamsUpdate, useRecordParam, useUnit, wholeMoney } from '../shared'
import { EventAllocationDrawer, EventAllocations } from './EventAllocations'
import { LEVELS, MOVEMENT_LABELS, TRANSFER_STATUS, coverText, isFlagged, levelOf } from './labels'
import { StockCountDrawer } from './StockCountDrawer'
import { StockItemDrawer } from './StockItemDrawer'

const SOURCE = 'Stock ledger: receipts, counts and transfers entered here; use worked out from imported sales'

/**
 * Inventory (spec 8.3): stock on hand, movements, counts with their variance,
 * transfers and alerts. What the locations are called, the extra columns and
 * what expected use rests on come from the pack.
 */
export function Inventory({ config }: { config: InventoryConfig }) {
  const { unitId, unitName, labelOf, linkTo, may } = useUnit()
  const [recordId, setRecord] = useRecordParam()
  const [countId, setCount] = useRecordParam('count')
  const [allocationId, setAllocation] = useRecordParam('allocation')
  const updateParams = useParamsUpdate()

  const items = useQuery({ queryKey: ['unit', unitId, 'stock-items'], queryFn: () => listStockItems(unitId) })
  const locations = useQuery({ queryKey: ['unit', unitId, 'stock-locations'], queryFn: () => listStockLocations(unitId) })
  const counts = useQuery({ queryKey: ['unit', unitId, 'stock-counts'], queryFn: () => listStockCounts(unitId) })
  const alerts = useQuery({
    queryKey: ['unit', unitId, 'stock-alerts', config.varianceAlertShare],
    queryFn: () => listStockAlerts(unitId, { varianceShare: config.varianceAlertShare }),
  })

  const rows = items.data ?? []
  const now = demoNow()
  const low = rows.filter((item) => item.low)
  const flagged = rows.filter((item) => isFlagged(item.variance, config.varianceAlertShare))
  const missingValue = rows.reduce((total, item) => total + Math.max(0, item.variance?.value ?? 0), 0)
  const lastCount = counts.data?.[0]
  const largest = [...flagged].sort((a, b) => (b.variance?.value ?? 0) - (a.variance?.value ?? 0))[0]
  const countHref = may('edit', 'inventory') ? linkTo('inventory/count') : null
  const share = formatPercent(config.varianceAlertShare)

  return (
    <div data-slot="inventory" className="space-y-6">
      <PageHeader
        title={labelOf('inventory', 'Inventory')}
        context={unitName}
        meta={<ImportChip unitId={unitId} />}
        primaryAction={
          countHref ? (
            <Button asChild>
              <Link to={countHref}>
                <ClipboardList aria-hidden />
                Count stock
              </Link>
            </Button>
          ) : undefined
        }
      />

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <KpiCard
          label="Stock value"
          value={items.data ? wholeMoney(rows.reduce((total, item) => total + item.value, 0)) : undefined}
          status={statusOf(items)}
          error={loadError('The stock value', items)}
          definition={define('Quantity on hand of every item, multiplied by its current purchase cost.', SOURCE, now, `${countOf(rows.length, 'item')} in ${countOf(locations.data?.length ?? 0, 'stock location')}.`)}
        />
        <KpiCard
          label="Below reorder point"
          value={items.data ? countOf(low.length, 'item') : undefined}
          status={statusOf(items)}
          error={loadError('The stock levels', items)}
          definition={define('Items whose quantity on hand is at or below the reorder point set for them.', SOURCE, now, 'All items with a reorder point.')}
          footer={items.data && low.some((item) => item.onHand <= 0) ? <StatusChip size="sm" tone="bad" label={`${low.filter((item) => item.onHand <= 0).length} out of stock`} /> : undefined}
        />
        <KpiCard
          label="Unexplained variance"
          value={items.data ? formatMoney(missingValue) : undefined}
          status={statusOf(items)}
          error={loadError('The count variance', items)}
          estimate
          definition={define(
            `Stock the latest count of each item could not find, at cost: expected quantity less counted quantity. ${config.expectedConsumption.label} rests on ${config.expectedConsumption.basis}. An item is flagged from ${share} of its expected use upward.`,
            SOURCE,
            lastCount?.countedAt ?? now,
            'The latest count line of every item. Stock found beyond the books is not netted off.',
          )}
          footer={largest ? <p className="truncate text-sm text-muted-foreground">Largest: {largest.name}</p> : undefined}
        />
        <KpiCard
          label="Last count"
          value={counts.data ? (lastCount ? formatDate(lastCount.countedAt) : undefined) : undefined}
          status={statusOf(counts)}
          error={loadError('The stock counts', counts)}
          empty={{ title: 'Nothing has been counted yet' }}
          definition={define('The date of the most recent stock count of any stock location of this unit.', 'Stock counts recorded here', lastCount?.countedAt ?? now, `${countOf(counts.data?.length ?? 0, 'count')} on record.`)}
          footer={lastCount ? <p className="truncate text-sm text-muted-foreground">{lastCount.location.name} · {lastCount.by}</p> : undefined}
        />
      </div>

      <ModuleTabs
        label="Inventory views"
        tabs={[
          { id: 'stock', label: 'Stock on hand', content: <StockList config={config} items={items} locations={locations.data?.length ?? 1} onOpen={setRecord} selected={recordId} /> },
          { id: 'movements', label: 'Movements', content: <Movements unitId={unitId} onOpen={setRecord} /> },
          { id: 'counts', label: 'Stock counts', content: <Counts counts={counts} onOpen={setCount} selected={countId} share={config.varianceAlertShare} /> },
          { id: 'transfers', label: 'Transfers', content: <Transfers unitId={unitId} /> },
          ...(config.eventAllocation
            ? [{ id: 'allocation', label: config.eventAllocation.label, content: <EventAllocations unitId={unitId} label={config.eventAllocation.label} selected={allocationId} onOpen={setAllocation} /> }]
            : []),
          {
            id: 'alerts',
            label: 'Alerts',
            count: alerts.data?.length,
            content: (
              <div className="rounded-lg border border-border bg-surface">
                <ExceptionList
                  label="Stock alerts"
                  items={(alerts.data ?? []).map((alert) => ({
                    id: alert.id,
                    severity: alert.severity,
                    sentence: alert.sentence,
                    location: alert.detail,
                    age: alert.kind === 'variance' ? `counted ${formatAge(alert.at, now)}` : alert.kind === 'out-of-stock' || alert.kind === 'low-stock' ? 'now' : formatAge(alert.at, now),
                    onOpen: () => updateParams({ record: null, allocation: null, [alert.record.param]: alert.record.id }),
                  }))}
                  status={statusOf(alerts)}
                  error={loadError('The stock alerts', alerts)}
                  empty={{ title: 'No stock alerts', description: `Items that run out, fall below their reorder point or miss ${share} or more of their expected use at a count appear here.` }}
                />
              </div>
            ),
          },
        ]}
      />

      <StockItemDrawer itemId={recordId} onClose={() => setRecord(null)} config={config} />
      {config.eventAllocation ? <EventAllocationDrawer unitId={unitId} allocationId={allocationId} onClose={() => setAllocation(null)} /> : null}
      <StockCountDrawer count={counts.data?.find((count) => count.id === countId)} open={countId !== null} loading={counts.isPending} onClose={() => setCount(null)} onOpenItem={(id) => updateParams({ count: null, record: id })} />
    </div>
  )
}

function StockList({
  config,
  items,
  locations,
  onOpen,
  selected,
}: {
  config: InventoryConfig
  items: { data?: StockItemView[]; isPending: boolean; isError: boolean; refetch: () => unknown }
  locations: number
  onOpen: (id: string) => void
  selected: string | null
}) {
  const rows = items.data ?? []
  const categories = [...new Set(rows.map((item) => item.category))].sort()
  const places = [...new Map(rows.flatMap((item) => item.byLocation).map((entry) => [entry.locationId, entry.locationName])).entries()]
  // One extra column fits beside the six every stock list has (spec 4.5: seven at most). The rest are in the drawer.
  const extra = config.extraColumns[0]

  const columns: DataTableColumn<StockItemView>[] = [
    {
      id: 'item',
      header: 'Item',
      sortValue: (item) => item.name,
      cell: (item) => (
        <span className="block min-w-0">
          <span className="block truncate font-medium text-foreground">{item.name}</span>
          <span className="block truncate text-sm text-muted-foreground">{item.category}</span>
        </span>
      ),
    },
    { id: 'on-hand', header: 'On hand', align: 'right', sortValue: (item) => item.onHand, cell: (item) => quantity(item.onHand, item.unit) },
    {
      id: 'cover',
      header: 'Days of cover',
      align: 'right',
      hideOnPhone: true,
      sortValue: (item) => item.daysOfCover,
      cell: (item) => (item.daysOfCover === null ? NO_VALUE : coverText(item.daysOfCover)),
      definition: define(`Quantity on hand divided by the use of a trading day. ${config.expectedConsumption.label} rests on ${config.expectedConsumption.basis}.`, SOURCE, demoNow(), 'Items no recipe or standard draws on show no cover.'),
    },
    { id: 'value', header: 'Value', align: 'right', hideOnPhone: true, sortValue: (item) => item.value, cell: (item) => formatMoney(item.value) },
    ...(extra
      ? [
          {
            id: extra.id,
            header: extra.label,
            hideOnPhone: true,
            sortValue: (item: StockItemView) => (extra.id === 'vintage' ? item.vintage : item.linenState),
            cell: (item: StockItemView) => (extra.id === 'vintage' ? (item.vintage ?? NO_VALUE) : (item.linenState ?? NO_VALUE)),
          } satisfies DataTableColumn<StockItemView>,
        ]
      : []),
    {
      id: 'count',
      header: 'Last count',
      hideOnPhone: true,
      sortValue: (item) => -(item.variance?.value ?? 0),
      cell: (item) => {
        const variance = item.variance
        if (!variance) return <span className="text-muted-foreground">As expected</span>
        if (isFlagged(variance, config.varianceAlertShare)) {
          return <StatusChip tone="warn" label={variance.ofUsage === null ? `${signedMoney(-variance.value)} missing` : `${formatPercent(variance.ofUsage)} of use missing`} />
        }
        return <span className="text-muted-foreground">{signedQuantity(-variance.missing, item.unit)}</span>
      },
      definition: define(
        `What the latest count of the item found against what the books expected. Flagged when the missing stock is ${formatPercent(config.varianceAlertShare)} or more of the expected use in the period.`,
        SOURCE,
        demoNow(),
        'The latest count line of each item. Items never counted show nothing.',
      ),
    },
    { id: 'status', header: 'Status', sortValue: (item) => levelOf(item), cell: (item) => <StatusChip tone={LEVELS[levelOf(item)].tone} label={LEVELS[levelOf(item)].label} /> },
  ]

  return (
    <DataTable
      label="Stock on hand"
      rows={rows}
      columns={columns}
      getRowId={(item) => item.id}
      searchText={(item) => `${item.name} ${item.category} ${item.supplierName ?? ''}`}
      searchPlaceholder="Search items"
      filters={[
        { id: 'category', label: 'Category', options: categories.map((category) => ({ value: category, label: category })), matches: (item, value) => item.category === value },
        {
          id: 'status',
          label: 'Status',
          options: [
            { value: 'out', label: LEVELS.out.label },
            { value: 'low', label: LEVELS.low.label },
            { value: 'ok', label: LEVELS.ok.label },
            { value: 'variance', label: 'Variance at last count' },
          ],
          matches: (item, value) => (value === 'variance' ? isFlagged(item.variance, config.varianceAlertShare) : levelOf(item) === value),
        },
        ...(locations > 1 ? [{ id: 'location', label: 'Location', options: places.map(([value, label]) => ({ value, label })), matches: (item: StockItemView, value: string) => item.byLocation.some((entry) => entry.locationId === value) }] : []),
      ]}
      pageSize={12}
      onRowClick={(item) => onOpen(item.id)}
      selectedRowId={selected ?? undefined}
      status={statusOf(items)}
      error={loadError('The stock list', items)}
      empty={{ title: 'No stock items yet', description: 'Items appear here once they are received or set up with a supplier.' }}
    />
  )
}

function Movements({ unitId, onOpen }: { unitId: string; onOpen: (id: string) => void }) {
  const movements = useQuery({ queryKey: ['unit', unitId, 'stock-movements'], queryFn: () => listStockMovements(unitId) })
  const rows = movements.data ?? []
  const types = [...new Set(rows.map((movement) => movement.type))]
  const columns: DataTableColumn<StockMovementView>[] = [
    { id: 'at', header: 'When', sortValue: (movement) => movement.at, cell: (movement) => formatDateTime(movement.at) },
    { id: 'item', header: 'Item', sortValue: (movement) => movement.itemName, cell: (movement) => <span className="font-medium text-foreground">{movement.itemName}</span> },
    { id: 'type', header: 'Movement', sortValue: (movement) => MOVEMENT_LABELS[movement.type], cell: (movement) => MOVEMENT_LABELS[movement.type] },
    { id: 'qty', header: 'Quantity', align: 'right', sortValue: (movement) => movement.qty, cell: (movement) => signedQuantity(movement.qty, movement.unit) },
    { id: 'value', header: 'Value', align: 'right', hideOnPhone: true, sortValue: (movement) => movement.value, cell: (movement) => signedMoney(movement.value) },
    { id: 'where', header: 'Location', hideOnPhone: true, sortValue: (movement) => movement.locationName, cell: (movement) => movement.locationName },
    { id: 'note', header: 'Reference', hideOnPhone: true, cell: (movement) => <span className="text-muted-foreground">{[movement.reference, movement.note, movement.by].filter(Boolean).join(' · ') || NO_VALUE}</span> },
  ]
  return (
    <DataTable
      label="Stock movements of the last 14 days"
      rows={rows}
      columns={columns}
      getRowId={(movement) => movement.id}
      searchText={(movement) => `${movement.itemName} ${movement.reference ?? ''} ${movement.note ?? ''}`}
      searchPlaceholder="Search movements"
      filters={[{ id: 'type', label: 'Movement', options: types.map((type) => ({ value: type, label: MOVEMENT_LABELS[type] })), matches: (movement, value) => movement.type === value }]}
      pageSize={15}
      onRowClick={(movement) => onOpen(movement.itemId)}
      status={statusOf(movements)}
      error={loadError('The stock movements', movements)}
      empty={{ title: 'No movements in the last 14 days', description: 'Receipts, use, waste, transfers and count adjustments appear here.' }}
    />
  )
}

function Counts({
  counts,
  onOpen,
  selected,
  share,
}: {
  counts: { data?: StockCountView[]; isPending: boolean; isError: boolean; refetch: () => unknown }
  onOpen: (id: string) => void
  selected: string | null
  share: number
}) {
  const flaggedLines = (count: StockCountView) => count.lines.filter((line) => line.variance < 0 && -line.varianceValue >= 5 && (line.ofUsage ?? 0) >= share).length
  const columns: DataTableColumn<StockCountView>[] = [
    { id: 'at', header: 'Counted', sortValue: (count) => count.countedAt, cell: (count) => <span className="font-medium text-foreground">{formatDateTime(count.countedAt)}</span> },
    { id: 'location', header: 'Location', hideOnPhone: true, sortValue: (count) => count.location.name, cell: (count) => count.location.name },
    { id: 'by', header: 'Counted by', hideOnPhone: true, sortValue: (count) => count.by, cell: (count) => count.by },
    { id: 'lines', header: 'Items', align: 'right', sortValue: (count) => count.lines.length, cell: (count) => count.lines.length },
    { id: 'missing', header: 'Missing', align: 'right', sortValue: (count) => count.missingValue, cell: (count) => formatMoney(count.missingValue) },
    { id: 'surplus', header: 'Surplus', align: 'right', hideOnPhone: true, sortValue: (count) => count.surplusValue, cell: (count) => formatMoney(count.surplusValue) },
    {
      id: 'flags',
      header: 'Result',
      cell: (count) => {
        const flags = flaggedLines(count)
        return flags > 0 ? <StatusChip tone="warn" label={`${countOf(flags, 'item')} to explain`} /> : <StatusChip tone="good" label="Within tolerance" />
      },
    },
  ]
  return (
    <DataTable
      label="Stock counts"
      rows={counts.data ?? []}
      columns={columns}
      getRowId={(count) => count.id}
      onRowClick={(count) => onOpen(count.id)}
      selectedRowId={selected ?? undefined}
      status={statusOf(counts)}
      error={loadError('The stock counts', counts)}
      empty={{ title: 'Nothing has been counted yet', description: 'Record a count to see what the books cannot explain.' }}
    />
  )
}

function Transfers({ unitId }: { unitId: string }) {
  const transfers = useQuery({ queryKey: ['unit', unitId, 'stock-transfers'], queryFn: () => listStockTransfers(unitId) })
  const rows = transfers.data ?? []
  const columns: DataTableColumn<StockTransferView>[] = [
    { id: 'at', header: 'When', sortValue: (transfer) => transfer.at, cell: (transfer) => formatDateTime(transfer.at) },
    { id: 'from', header: 'From', sortValue: (transfer) => transfer.from, cell: (transfer) => transfer.from },
    { id: 'to', header: 'To', sortValue: (transfer) => transfer.to, cell: (transfer) => <span className="font-medium text-foreground">{transfer.to}</span> },
    {
      id: 'lines',
      header: 'Items',
      hideOnPhone: true,
      cell: (transfer) => (
        <span className="text-muted-foreground">
          {transfer.lines.slice(0, 2).map((line) => `${line.name} ${quantity(line.qty, line.unit)}`).join(', ')}
          {transfer.lines.length > 2 ? ` and ${transfer.lines.length - 2} more` : ''}
        </span>
      ),
    },
    { id: 'by', header: 'By', hideOnPhone: true, sortValue: (transfer) => transfer.by, cell: (transfer) => transfer.by },
    { id: 'status', header: 'Status', sortValue: (transfer) => transfer.status, cell: (transfer) => <StatusChip tone={TRANSFER_STATUS[transfer.status].tone} label={TRANSFER_STATUS[transfer.status].label} /> },
  ]
  return (
    <DataTable
      label="Transfers"
      rows={rows}
      columns={columns}
      getRowId={(transfer) => transfer.id}
      status={statusOf(transfers)}
      error={loadError('The transfers', transfers)}
      empty={{ title: 'No transfers', description: 'Stock moved between the stock locations of this unit appears here. A unit with one stock location has none.' }}
    />
  )
}
