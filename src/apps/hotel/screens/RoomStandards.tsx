import { useQuery } from '@tanstack/react-query'

import { formatDate, formatDateTime, formatDayMonth, formatMoney, formatNumber, formatPercent, ratio } from '@/core/format'
import { DataTable, KpiCard, PageHeader, StatusChip, type DataTableColumn } from '@/design/patterns'
import { getRoomStandards, type RoomStandardsView } from '@/data/repositories'
import { BarList, ModuleTabs, Panel, countOf, define, loadError, quantity, signedMoney, signedQuantity, statusOf, useUnit } from '@/modules/shared'

import { TASK_TYPE } from '../lib/labels'

const SOURCE = 'Consumables recorded by housekeeping against the room standards; cost from Inventory'
type Consumption = RoomStandardsView['consumption'][number]
type Standard = RoomStandardsView['items'][number]
type Clean = RoomStandardsView['recent'][number]

const signedPercent = (value: number) => `${value > 0 ? '+' : ''}${formatPercent(value)}`

/**
 * Room standards (spec 8.4, Hotel PRD 6.2): what one clean may use by room
 * type, what housekeeping recorded against it by floor and item, and an alert
 * where the use runs above the standard.
 */
export function RoomStandards() {
  const { unitId, unitName, labelOf } = useUnit()
  const query = useQuery({ queryKey: ['unit', unitId, 'room-standards'], queryFn: () => getRoomStandards(unitId) })
  const view = query.data
  const kpi = { status: statusOf(query), error: loadError('The room standards', query) }
  const alerts = (view?.consumption ?? []).filter((row) => row.alert).sort((a, b) => b.variance - a.variance)
  const worst = alerts[0]
  const period = view ? `${formatDayMonth(view.period.from)} to ${formatDate(view.period.to)}` : ''
  const complete = view ? `${countOf(view.period.cleans, 'clean')} with recorded consumables, ${period}.` : 'Cleans with recorded consumables.'
  const alertRule = view ? `An item on a floor is flagged when it runs more than ${formatPercent(view.alertFrom)} above what the standards allow.` : ''
  const overall = view ? ratio(view.cost.actual - view.cost.expected, view.cost.expected) : null

  const consumptionColumns: DataTableColumn<Consumption>[] = [
    { id: 'floor', header: 'Floor', sortValue: (row) => row.floor, cell: (row) => `Floor ${row.floor}` },
    { id: 'item', header: 'Item', sortValue: (row) => row.itemName, cell: (row) => <span className="font-medium text-foreground">{row.itemName}</span> },
    { id: 'expected', header: 'Standard allows', align: 'right', hideOnPhone: true, definition: define('What the cleans recorded on the floor may use: the standard of each room type times its cleans.', SOURCE, view?.calculatedAt, complete), sortValue: (row) => row.expected, cell: (row) => quantity(row.expected, row.unit) },
    { id: 'actual', header: 'Used', align: 'right', hideOnPhone: true, sortValue: (row) => row.actual, cell: (row) => quantity(row.actual, row.unit) },
    { id: 'difference', header: 'Difference', align: 'right', hideOnPhone: true, sortValue: (row) => row.actual - row.expected, cell: (row) => signedQuantity(row.actual - row.expected, row.unit) },
    {
      id: 'variance',
      header: 'Against standard',
      align: 'right',
      definition: define(`Used less allowed, as a share of allowed. ${alertRule}`, SOURCE, view?.calculatedAt, complete),
      sortValue: (row) => row.variance,
      cell: (row) => (row.alert ? <StatusChip tone="warn" label={`${signedPercent(row.variance)} above standard`} /> : <span className="text-muted-foreground">{signedPercent(row.variance)}</span>),
    },
    { id: 'cost', header: 'Cost of the difference', align: 'right', hideOnPhone: true, sortValue: (row) => row.overCost, cell: (row) => signedMoney(row.overCost) },
  ]

  const standardColumns: DataTableColumn<Standard>[] = [
    { id: 'item', header: 'Item', sortValue: (item) => item.name, cell: (item) => <span className="font-medium text-foreground">{item.name}</span> },
    ...(view?.roomTypes ?? []).map(
      (type): DataTableColumn<Standard> => ({
        id: type.id,
        header: type.name,
        align: 'right',
        hideOnPhone: true,
        sortValue: (item) => item.byType[type.id]?.departure ?? 0,
        cell: (item) => {
          const standard = item.byType[type.id]
          return standard && (standard.departure > 0 || standard.stayover > 0) ? `${formatNumber(standard.departure)} / ${formatNumber(standard.stayover)}` : <span className="text-muted-foreground">None</span>
        },
      }),
    ),
    { id: 'unit', header: 'Unit', hideOnPhone: true, sortValue: (item) => item.unit, cell: (item) => item.unit },
    { id: 'cost', header: 'Unit cost', align: 'right', sortValue: (item) => item.cost, cell: (item) => formatMoney(item.cost) },
  ]

  const cleanColumns: DataTableColumn<Clean>[] = [
    { id: 'finished', header: 'Finished', sortValue: (clean) => clean.completedAt, cell: (clean) => formatDateTime(clean.completedAt) },
    { id: 'room', header: 'Room', sortValue: (clean) => clean.roomNumber, cell: (clean) => <span className="font-medium text-foreground">{`Room ${clean.roomNumber}`}</span> },
    { id: 'type', header: 'Clean', hideOnPhone: true, sortValue: (clean) => clean.type, cell: (clean) => `${TASK_TYPE[clean.type]} · ${clean.roomTypeName}` },
    { id: 'attendant', header: 'Attendant', hideOnPhone: true, sortValue: (clean) => clean.attendant ?? '', cell: (clean) => clean.attendant ?? 'Not assigned' },
    { id: 'used', header: 'Used', align: 'right', hideOnPhone: true, sortValue: (clean) => clean.used, cell: (clean) => formatNumber(clean.used) },
    { id: 'standard', header: 'Standard', align: 'right', hideOnPhone: true, sortValue: (clean) => clean.standard, cell: (clean) => formatNumber(clean.standard) },
    {
      id: 'result',
      header: 'Against standard',
      sortValue: (clean) => clean.used - clean.standard,
      cell: (clean) => (clean.over.length > 0 ? <StatusChip tone="warn" label={`Above: ${clean.over.map((line) => `${line.name.toLowerCase()} ${line.used} of ${line.standard}`).join(', ')}`} /> : <StatusChip tone="good" label="Within standard" />),
    },
  ]

  return (
    <div data-slot="room-standards" className="space-y-6">
      <PageHeader title={labelOf('room-standards', 'Room standards')} context={view ? `${unitName} · cleans recorded ${period}` : unitName} />

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <KpiCard
          label="Amenity cost per occupied room"
          value={view ? formatMoney(view.cost.perOccupiedRoom) : undefined}
          {...kpi}
          definition={define('Cost of the consumables housekeeping recorded, divided by the room nights sold in the same days.', SOURCE, view?.calculatedAt, complete)}
          footer={view ? <p className="text-sm text-muted-foreground">{`${formatMoney(view.cost.actual)} over ${countOf(view.cost.roomNights, 'room night')}`}</p> : undefined}
        />
        <KpiCard
          label="Used against standard"
          value={view ? (overall === null ? 'No cleans yet' : signedPercent(overall)) : undefined}
          {...kpi}
          definition={define('Cost of what was used less the cost of what the standards allow, as a share of what they allow. Above zero means more was used than the standard.', SOURCE, view?.calculatedAt, complete)}
          footer={view ? <p className="text-sm text-muted-foreground">{`${formatMoney(view.cost.actual)} used · ${formatMoney(view.cost.expected)} allowed`}</p> : undefined}
        />
        <KpiCard
          label="Items above standard"
          value={view ? formatNumber(alerts.length) : undefined}
          {...kpi}
          definition={define(`Items on a floor that run above the standard. ${alertRule}`, SOURCE, view?.calculatedAt, complete)}
          footer={view ? worst ? <StatusChip tone="warn" label={`${worst.itemName}, floor ${worst.floor}: ${signedPercent(worst.variance)}`} /> : <StatusChip tone="good" label="Every floor within standard" /> : undefined}
        />
        <KpiCard
          label="Cleans recorded"
          value={view ? formatNumber(view.period.cleans) : undefined}
          {...kpi}
          definition={define('Cleans for which the attendant recorded the consumables used. The comparison rests on these.', SOURCE, view?.calculatedAt, 'A clean without recorded consumables is left out.')}
          footer={view ? <p className="text-sm text-muted-foreground">{period}</p> : undefined}
        />
      </div>

      <ModuleTabs
        label="Room standards views"
        tabs={[
          {
            id: 'consumption',
            label: 'Expected and actual',
            count: alerts.length > 0 ? alerts.length : undefined,
            content: (
              <div className="space-y-4">
                {alerts.length > 0 ? (
                  <Panel title="Variance alerts" description={alertRule}>
                    <ul data-slot="variance-alerts" className="divide-y divide-border">
                      {alerts.map((row) => (
                        <li key={row.id} className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1 py-2">
                          <span className="min-w-0 text-base text-foreground">{`${row.itemName} on floor ${row.floor} is ${formatPercent(row.variance)} above standard: ${quantity(row.actual, row.unit)} used, ${quantity(row.expected, row.unit)} allowed`}</span>
                          <StatusChip tone="warn" label={`${signedMoney(row.overCost)} at cost`} />
                        </li>
                      ))}
                    </ul>
                  </Panel>
                ) : null}
                <DataTable
                  label="Expected against actual by floor and item"
                  rows={view?.consumption ?? []}
                  columns={consumptionColumns}
                  getRowId={(row) => row.id}
                  searchText={(row) => `${row.itemName} floor ${row.floor}`}
                  searchPlaceholder="Search items"
                  filters={[
                    { id: 'floor', label: 'Floor', options: (view?.floors ?? []).map((floor) => ({ value: String(floor), label: `Floor ${floor}` })), matches: (row, value) => String(row.floor) === value },
                    { id: 'result', label: 'Result', options: [{ value: 'above', label: 'Above standard' }, { value: 'within', label: 'Within standard' }], matches: (row, value) => (value === 'above') === row.alert },
                  ]}
                  initialSort={{ columnId: 'variance', direction: 'desc' }}
                  pageSize={12}
                  status={statusOf(query)}
                  error={loadError('The consumption', query)}
                  empty={{ title: 'No consumables recorded yet', description: 'The comparison appears once a room attendant finishes a room and records what was used.' }}
                />
              </div>
            ),
          },
          {
            id: 'standards',
            label: 'Standards by room type',
            content: (
              <div className="space-y-4">
                <Panel title="Cost of one clean" description="The standard at the cost of the items" status={statusOf(query) ?? ((view?.roomTypes.length ?? 0) === 0 ? 'empty' : undefined)} empty={{ title: 'No room types' }} error={loadError('The room types', query)}>
                  <BarList label="Cost of a departure clean by room type" rows={(view?.roomTypes ?? []).map((type) => ({ id: type.id, label: type.name, value: type.departureCost, note: `stayover ${formatMoney(type.stayoverCost)} · ${countOf(type.rooms, 'room')}` }))} format={(value) => formatMoney(value)} />
                </Panel>
                <DataTable
                  label="Standard consumption by room type"
                  rows={view?.items ?? []}
                  columns={standardColumns}
                  getRowId={(item) => item.itemKey}
                  searchText={(item) => item.name}
                  searchPlaceholder="Search items"
                  initialSort={{ columnId: 'item', direction: 'asc' }}
                  pageSize={20}
                  status={statusOf(query)}
                  error={loadError('The standards', query)}
                  empty={{ title: 'No standards set', description: 'A standard says what one clean of a room type may use.' }}
                />
                <p className="text-sm text-muted-foreground">Each room type shows what a departure clean may use, then what a stayover clean may use, in the unit of the item.</p>
              </div>
            ),
          },
          {
            id: 'cleans',
            label: 'Latest cleans',
            content: (
              <DataTable
                label="Latest cleans against the standard"
                rows={view?.recent ?? []}
                columns={cleanColumns}
                getRowId={(clean) => clean.id}
                searchText={(clean) => `room ${clean.roomNumber} ${clean.attendant ?? ''} ${clean.roomTypeName}`}
                searchPlaceholder="Search rooms"
                initialSort={{ columnId: 'finished', direction: 'desc' }}
                pageSize={12}
                status={statusOf(query)}
                error={loadError('The cleans', query)}
                empty={{ title: 'No cleans recorded yet', description: 'A clean appears here when the attendant finishes the room and records the consumables.' }}
              />
            ),
          },
        ]}
      />
    </div>
  )
}
