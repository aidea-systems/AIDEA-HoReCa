import { useQuery } from '@tanstack/react-query'

import { formatDate, formatDateTime, formatMoney } from '@/core/format'
import { DataTable, EmptyState, RecordDrawer, StatusChip, SummaryFacts, type DataTableColumn } from '@/design/patterns'
import { listEventAllocations, type EventAllocationLineView, type EventAllocationView } from '@/data/repositories'

import { NO_VALUE, countOf, loadError, quantity, statusOf } from '../shared'
import { ALLOCATION_STATUS } from './labels'

const useEventAllocations = (unitId: string) => useQuery({ queryKey: ['unit', unitId, 'event-allocations'], queryFn: () => listEventAllocations(unitId) })

/**
 * Stock handed out to the outlets for each event, and what came back at the
 * closing count (spec 8.3, configured by a pack that allocates stock to
 * events). An allocation nobody counted back is flagged.
 */
export function EventAllocations({ unitId, label, selected, onOpen }: { unitId: string; label: string; selected: string | null; onOpen: (id: string) => void }) {
  const allocations = useEventAllocations(unitId)
  const columns: DataTableColumn<EventAllocationView>[] = [
    { id: 'date', header: 'Date', sortValue: (entry) => entry.date, cell: (entry) => formatDate(entry.date) },
    { id: 'event', header: 'Event', sortValue: (entry) => entry.eventName, cell: (entry) => <span className="font-medium text-foreground">{entry.eventName}</span> },
    { id: 'outlets', header: 'Outlets', hideOnPhone: true, cell: (entry) => entry.outlets.join(', ') },
    { id: 'items', header: 'Items', align: 'right', hideOnPhone: true, sortValue: (entry) => entry.items, cell: (entry) => entry.items },
    { id: 'allocated', header: 'Handed out', align: 'right', sortValue: (entry) => entry.allocatedValue, cell: (entry) => formatMoney(entry.allocatedValue) },
    { id: 'used', header: 'Used', align: 'right', hideOnPhone: true, sortValue: (entry) => entry.usedValue ?? -1, cell: (entry) => (entry.usedValue === null ? NO_VALUE : formatMoney(entry.usedValue)) },
    { id: 'status', header: 'Status', sortValue: (entry) => entry.status, cell: (entry) => <StatusChip tone={ALLOCATION_STATUS[entry.status].tone} label={ALLOCATION_STATUS[entry.status].label} /> },
  ]
  return (
    <DataTable
      label={label}
      rows={allocations.data ?? []}
      columns={columns}
      getRowId={(entry) => entry.id}
      onRowClick={(entry) => onOpen(entry.id)}
      selectedRowId={selected ?? undefined}
      status={statusOf(allocations)}
      error={loadError(`The ${label.toLowerCase()}`, allocations)}
      empty={{ title: 'Nothing has been handed out yet', description: 'Stock handed out to the outlets for an event appears here with what came back at the closing count.' }}
    />
  )
}

function AllocationLines({ lines }: { lines: EventAllocationLineView[] }) {
  if (lines.length === 0) return <EmptyState size="sm" title="Nothing was handed out here" />
  return (
    <ul data-slot="allocation-lines" className="divide-y divide-border">
      {lines.map((line) => (
        <li key={line.itemId} className="flex items-start justify-between gap-3 py-2">
          <span className="min-w-0">
            <span className="block truncate text-base font-medium text-foreground">{line.name}</span>
            <span className="block text-sm text-muted-foreground">
              Handed out {quantity(line.allocated, line.unit)}
              {line.returned === null ? ', not counted back' : `, ${quantity(line.returned, line.unit)} came back`}
            </span>
          </span>
          <span className="shrink-0 text-right">
            <span className="block text-base text-foreground">{line.used === null ? NO_VALUE : quantity(line.used, line.unit)}</span>
            <span className="block text-sm text-muted-foreground">{line.usedValue === null ? 'used: not known' : formatMoney(line.usedValue)}</span>
          </span>
        </li>
      ))}
    </ul>
  )
}

/** One event's allocation: what each outlet was given and, after the closing count, what it used. */
export function EventAllocationDrawer({ unitId, allocationId, onClose }: { unitId: string; allocationId: string | null; onClose: () => void }) {
  const allocations = useEventAllocations(unitId)
  const entry = allocations.data?.find((candidate) => candidate.id === allocationId)
  const outlets = entry?.outlets ?? []
  return (
    <RecordDrawer
      open={allocationId !== null}
      onOpenChange={(next) => (next ? undefined : onClose())}
      title={entry ? entry.eventName : 'Event allocation'}
      subtitle={entry ? formatDate(entry.date) : undefined}
      chip={entry ? <StatusChip tone={ALLOCATION_STATUS[entry.status].tone} label={ALLOCATION_STATUS[entry.status].label} /> : undefined}
      status={allocations.isPending ? 'loading' : allocations.isError ? 'error' : entry ? 'ready' : 'empty'}
      error={loadError('The allocation', allocations)}
      empty={{ title: 'This allocation is not in the sample data', description: 'It may belong to another unit, or the link is out of date.' }}
      summary={
        entry ? (
          <div className="space-y-3">
            <SummaryFacts
              facts={[
                { label: 'Outlets', value: String(outlets.length) },
                { label: 'Items', value: countOf(entry.items, 'item') },
                { label: 'Handed out at cost', value: formatMoney(entry.allocatedValue) },
                { label: 'Used at cost', value: entry.usedValue === null ? 'After the closing count' : formatMoney(entry.usedValue) },
                { label: 'Reconciled', value: entry.reconciledAt ? formatDateTime(entry.reconciledAt) : 'Not yet' },
              ]}
            />
            {entry.status === 'not reconciled' ? (
              <p role="note" className="rounded-md border border-warn bg-warn-soft px-3 py-2 text-sm text-foreground">
                Nobody counted back what was left at the end of the night, so what each outlet used, and anything that went missing, is not known.
              </p>
            ) : null}
          </div>
        ) : undefined
      }
      tabs={outlets.map((outlet) => ({ id: outlet, label: outlet, content: <AllocationLines lines={entry?.lines.filter((line) => line.outlet === outlet) ?? []} /> }))}
    />
  )
}
