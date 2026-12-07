import { useQuery } from '@tanstack/react-query'

import { amountChange, formatDateTime, formatMoney, formatNumber, formatPercent, ratio } from '@/core/format'
import { DataTable, KpiCard, PageHeader, StatusChip, type DataTableColumn } from '@/design/patterns'
import { getLinen, type LinenLineView, type LinenView } from '@/data/repositories'
import { ModuleTabs, Panel, countOf, define, loadError, percentOrDash, statusOf, useUnit } from '@/modules/shared'

const SOURCE = 'Linen register kept by housekeeping; laundry batches from the laundry delivery notes'
type Batch = LinenView['laundry'][number]
type Department = LinenView['departments'][number]

/** A kind of linen is short when the usable pieces no longer cover the par level. */
const SHORT_BELOW = 0.9

/**
 * Linen (spec 8.4): where every piece is (clean, in use, at the laundry or
 * damaged), the stock by department, and what the laundry costs for each
 * occupied room.
 */
export function Linen() {
  const { unitId, unitName, labelOf } = useUnit()
  const query = useQuery({ queryKey: ['unit', unitId, 'linen'], queryFn: () => getLinen(unitId) })
  const view = query.data
  const kpi = { status: statusOf(query), error: loadError('The linen', query) }
  const totals = view?.totals
  const pieces = totals ? totals.clean + totals.inUse + totals.atLaundry + totals.damaged : 0
  const short = (view?.lines ?? []).filter((line) => line.cover < SHORT_BELOW)
  const complete = view ? `${countOf(view.lines.length, 'kind')} of linen, ${countOf(pieces, 'piece')}.` : 'Every kind of linen on the register.'

  const lineColumns: DataTableColumn<LinenLineView>[] = [
    { id: 'name', header: 'Linen', sortValue: (line) => line.name, cell: (line) => <span className="font-medium text-foreground">{line.name}</span> },
    { id: 'clean', header: 'Clean', align: 'right', sortValue: (line) => line.clean, cell: (line) => formatNumber(line.clean) },
    { id: 'in-use', header: 'In use', align: 'right', hideOnPhone: true, sortValue: (line) => line.inUse, cell: (line) => formatNumber(line.inUse) },
    { id: 'laundry', header: 'At laundry', align: 'right', hideOnPhone: true, sortValue: (line) => line.atLaundry, cell: (line) => formatNumber(line.atLaundry) },
    { id: 'damaged', header: 'Damaged', align: 'right', hideOnPhone: true, sortValue: (line) => line.damaged, cell: (line) => (line.damaged > 0 ? formatNumber(line.damaged) : <span className="text-muted-foreground">0</span>) },
    { id: 'par', header: 'Par level', align: 'right', hideOnPhone: true, definition: define('What the property should hold of this linen to turn every room three times: one set in the room, one clean, one at the laundry.', SOURCE, view?.calculatedAt, complete), sortValue: (line) => line.par, cell: (line) => formatNumber(line.par) },
    {
      id: 'cover',
      header: 'Cover',
      align: 'right',
      definition: define(`Usable pieces (clean, in use and at the laundry) as a share of the par level. Below ${formatPercent(SHORT_BELOW)} the linen is short and needs replacing.`, SOURCE, view?.calculatedAt, complete),
      sortValue: (line) => line.cover,
      cell: (line) => (line.cover < SHORT_BELOW ? <StatusChip tone="warn" label={`${formatPercent(line.cover)} · short`} /> : formatPercent(line.cover)),
    },
  ]

  const departmentColumns: DataTableColumn<Department>[] = [
    { id: 'department', header: 'Department', sortValue: (row) => row.department, cell: (row) => <span className="font-medium text-foreground">{row.department}</span> },
    { id: 'clean', header: 'Clean', align: 'right', sortValue: (row) => row.clean, cell: (row) => formatNumber(row.clean) },
    { id: 'in-use', header: 'In use', align: 'right', sortValue: (row) => row.inUse, cell: (row) => formatNumber(row.inUse) },
    { id: 'laundry', header: 'At laundry', align: 'right', hideOnPhone: true, sortValue: (row) => row.atLaundry, cell: (row) => formatNumber(row.atLaundry) },
    { id: 'damaged', header: 'Damaged', align: 'right', hideOnPhone: true, sortValue: (row) => row.damaged, cell: (row) => formatNumber(row.damaged) },
    { id: 'total', header: 'Pieces', align: 'right', hideOnPhone: true, sortValue: (row) => row.clean + row.inUse + row.atLaundry + row.damaged, cell: (row) => formatNumber(row.clean + row.inUse + row.atLaundry + row.damaged) },
  ]

  const batchColumns: DataTableColumn<Batch>[] = [
    { id: 'sent', header: 'Sent', sortValue: (batch) => batch.sentAt, cell: (batch) => formatDateTime(batch.sentAt) },
    { id: 'returned', header: 'Returned', sortValue: (batch) => batch.returnedAt ?? new Date(8.64e15), cell: (batch) => (batch.returnedAt ? formatDateTime(batch.returnedAt) : <StatusChip tone="accent" label="At the laundry" />) },
    { id: 'pieces', header: 'Pieces', align: 'right', hideOnPhone: true, sortValue: (batch) => batch.pieces, cell: (batch) => formatNumber(batch.pieces) },
    { id: 'cost', header: 'Cost', align: 'right', sortValue: (batch) => batch.cost, cell: (batch) => formatMoney(batch.cost) },
    { id: 'piece-cost', header: 'Per piece', align: 'right', hideOnPhone: true, sortValue: (batch) => ratio(batch.cost, batch.pieces) ?? 0, cell: (batch) => (batch.pieces > 0 ? formatMoney(batch.cost / batch.pieces) : '') },
  ]

  return (
    <div data-slot="linen" className="space-y-6">
      <PageHeader title={labelOf('linen', 'Linen')} context={unitName} />

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <KpiCard
          label="Laundry cost per occupied room"
          value={view ? formatMoney(view.cost.perOccupiedRoom) : undefined}
          {...kpi}
          change={view && view.cost.previousPerOccupiedRoom > 0 ? amountChange(view.cost.perOccupiedRoom, view.cost.previousPerOccupiedRoom, 'vs the seven days before', 'down') : undefined}
          definition={define('Cost of the laundry batches sent in the last seven days, divided by the room nights sold in the same days.', SOURCE, view?.calculatedAt, view ? `${formatMoney(view.cost.total)} for ${countOf(view.cost.pieces, 'piece')} over ${countOf(view.cost.roomNights, 'room night')}.` : 'The last seven completed days.')}
          footer={view ? <p className="text-sm text-muted-foreground">{`${formatMoney(view.cost.total)} in ${view.cost.days} days`}</p> : undefined}
        />
        <KpiCard
          label="Clean and ready"
          value={totals ? formatNumber(totals.clean) : undefined}
          {...kpi}
          definition={define('Pieces in the linen rooms, clean and ready to go into a room.', SOURCE, view?.calculatedAt, complete)}
          footer={totals ? <p className="text-sm text-muted-foreground">{`${percentOrDash(ratio(totals.clean, pieces))} of all pieces`}</p> : undefined}
        />
        <KpiCard
          label="At the laundry"
          value={totals ? formatNumber(totals.atLaundry) : undefined}
          {...kpi}
          definition={define('Pieces sent to the laundry that have not come back yet.', SOURCE, view?.calculatedAt, complete)}
          footer={totals ? <p className="text-sm text-muted-foreground">{`${formatNumber(totals.inUse)} in use in the rooms`}</p> : undefined}
        />
        <KpiCard
          label="Damaged"
          value={totals ? formatNumber(totals.damaged) : undefined}
          {...kpi}
          definition={define('Pieces taken out of use: stained, torn or worn. They are to be replaced.', SOURCE, view?.calculatedAt, complete)}
          footer={view ? short.length > 0 ? <StatusChip tone="warn" label={`${countOf(short.length, 'kind')} below par`} /> : <StatusChip tone="good" label="Every kind covers its par level" /> : undefined}
        />
      </div>

      <ModuleTabs
        label="Linen views"
        tabs={[
          {
            id: 'linen',
            label: 'Linen',
            count: view?.lines.length,
            content: (
              <DataTable
                label="Linen by kind"
                rows={view?.lines ?? []}
                columns={lineColumns}
                getRowId={(line) => line.itemKey}
                searchText={(line) => `${line.name} ${line.department}`}
                searchPlaceholder="Search linen"
                filters={[{ id: 'department', label: 'Department', options: (view?.departments ?? []).map((row) => ({ value: row.department, label: row.department })), matches: (line, value) => line.department === value }]}
                initialSort={{ columnId: 'cover', direction: 'asc' }}
                pageSize={15}
                status={statusOf(query)}
                error={loadError('The linen', query)}
                empty={{ title: 'No linen registered', description: 'Sheets, towels and robes appear here once they are registered.' }}
              />
            ),
          },
          {
            id: 'departments',
            label: 'By department',
            content: (
              <Panel title="Stock by department" description="Where the linen is used" flush>
                <DataTable
                  label="Linen by department"
                  rows={view?.departments ?? []}
                  columns={departmentColumns}
                  getRowId={(row) => row.department}
                  pageSize={10}
                  status={statusOf(query)}
                  error={loadError('The departments', query)}
                  empty={{ title: 'No linen registered' }}
                  className="rounded-none border-0"
                />
              </Panel>
            ),
          },
          {
            id: 'laundry',
            label: 'Laundry batches',
            count: view?.laundry.filter((batch) => !batch.returnedAt).length || undefined,
            content: (
              <DataTable
                label="Laundry batches"
                rows={view?.laundry ?? []}
                columns={batchColumns}
                getRowId={(batch) => batch.id}
                initialSort={{ columnId: 'sent', direction: 'desc' }}
                pageSize={12}
                status={statusOf(query)}
                error={loadError('The laundry batches', query)}
                empty={{ title: 'No laundry batches', description: 'A batch appears here when linen is sent to the laundry.' }}
              />
            ),
          },
        ]}
      />
    </div>
  )
}
