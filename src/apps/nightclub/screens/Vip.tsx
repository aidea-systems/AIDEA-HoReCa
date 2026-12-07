import { useQuery } from '@tanstack/react-query'
import { useSearchParams } from 'react-router'
import { toast } from 'sonner'

import { demoNow, formatDateTime, formatNumber, formatTime } from '@/core/format'
import { DataTable, FloorPlan, KpiCard, PageHeader, RecordDrawer, ReservationStatusFlow, StatusChip, SummaryFacts, type AsyncStatus, type DataTableColumn } from '@/design/patterns'
import { getVipFloor, listEvents, setVipReservationStatus, type VipPackageView, type VipReservationView } from '@/data/repositories'
import { NO_VALUE, Panel, actionMessage, countOf, define, loadError, statusOf, statusOfAll, useParamsUpdate, useRecordParam, useUnit, wholeMoney } from '@/modules/shared'

type VipReservationStatus = VipReservationView['status']

import { EventSelect } from '../components/EventSelect'
import { chooseEvent, nightOf } from '../lib/events'
import { TABLE_STATUSES, VIP_PATH, VIP_STATUS, VIP_STATUSES, VIP_TRANSITIONS } from '../lib/labels'

const RECORDED = 'VIP reservations recorded here'
const INFORMATION_ONLY = 'Minimum spend and deposits are information only. Nothing is charged, collected or refunded here: payments belong to the venue’s till and accounting.'

/**
 * VIP tables (spec 8.7, Nightclub PRD 7): the VIP floor of one event on the
 * shared FloorPlan, the reservations and the packages. A reservation moves
 * through the shared ReservationStatusFlow. Minimum spend is a reference
 * figure; nothing is charged.
 */
export function Vip() {
  const { unitId, unitName, labelOf } = useUnit()
  const events = useQuery({ queryKey: ['unit', unitId, 'events'], queryFn: () => listEvents(unitId) })
  const [params] = useSearchParams()
  const updateParams = useParamsUpdate()
  const [recordId, setRecord] = useRecordParam()
  const rows = events.data ?? []
  const now = demoNow()
  const event = chooseEvent(rows, params.get('event'), now)
  const eventId = event?.id
  const floor = useQuery({
    queryKey: ['unit', unitId, 'vip', eventId],
    queryFn: () => (eventId ? getVipFloor(unitId, eventId) : Promise.reject(new Error('No event'))),
    enabled: Boolean(eventId),
  })
  const view = floor.data
  const live = view?.reservations.filter((reservation) => reservation.status !== 'cancelled') ?? []
  const arrived = live.filter((reservation) => reservation.status === 'arrived' || reservation.status === 'completed')
  const held = live.filter((reservation) => reservation.status !== 'no-show')
  const minimum = held.reduce((sum, reservation) => sum + reservation.package.minimumSpend, 0)
  const selected = view?.reservations.find((reservation) => reservation.id === recordId)
  const noEvents = events.isSuccess && !event
  const status = eventId ? statusOfAll(events, floor) : statusOf(events)
  const failed = loadError('The VIP floor', events, floor)
  const kpi = { status, error: failed }

  const columns: DataTableColumn<VipReservationView>[] = [
    {
      id: 'host',
      header: 'Host',
      sortValue: (reservation) => reservation.hostName,
      cell: (reservation) => (
        <span className="block min-w-0">
          <span className="block truncate font-medium text-foreground">{reservation.hostName}</span>
          <span className="block truncate text-sm text-muted-foreground">{[reservation.code, reservation.promoterName ? `via ${reservation.promoterName}` : null].filter(Boolean).join(' · ')}</span>
        </span>
      ),
    },
    { id: 'table', header: 'Table', sortValue: (reservation) => reservation.tableLabel, cell: (reservation) => `${reservation.tableLabel} · ${reservation.areaName}` },
    { id: 'party', header: 'Party', align: 'right', sortValue: (reservation) => reservation.partySize, cell: (reservation) => formatNumber(reservation.partySize) },
    { id: 'package', header: 'Package', hideOnPhone: true, sortValue: (reservation) => reservation.package.name, cell: (reservation) => reservation.package.name },
    { id: 'status', header: 'Status', sortValue: (reservation) => reservation.status, cell: (reservation) => <StatusChip tone={VIP_STATUS[reservation.status].tone} label={VIP_STATUS[reservation.status].label} /> },
    { id: 'arrived', header: 'Arrived', align: 'right', hideOnPhone: true, sortValue: (reservation) => reservation.arrivedAt, cell: (reservation) => (reservation.arrivedAt ? formatTime(reservation.arrivedAt) : NO_VALUE) },
  ]

  return (
    <div data-slot="nightclub-vip" className="space-y-6">
      <PageHeader title={labelOf('vip', 'VIP tables')} context={event ? `${unitName} · ${nightOf(event)}` : unitName} loading={events.isPending} />

      {noEvents ? (
        <Panel title="VIP floor" status="empty" empty={{ title: 'No events are planned', description: 'VIP tables are reserved for an event. They appear once an event is planned.' }}>
          {null}
        </Panel>
      ) : (
        <>
          <EventSelect events={rows} value={eventId} onChange={(value) => updateParams({ event: value, record: null })} />

          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
            <KpiCard
              label="Tables reserved"
              value={view ? `${formatNumber(new Set(live.map((reservation) => reservation.tableId)).size)} of ${formatNumber(view.tables.length)}` : undefined}
              {...kpi}
              definition={define('VIP tables with a reservation for the event that is not cancelled, against the tables on the VIP floor.', RECORDED, now, 'Requested, confirmed, arrived, completed and no-show reservations hold a table.')}
            />
            <KpiCard
              label="VIP arrivals"
              value={view ? `${formatNumber(arrived.length)} of ${formatNumber(live.length)}` : undefined}
              {...kpi}
              definition={define('Reservations of the event whose party has arrived, against the reservations that are not cancelled.', RECORDED, now, 'A party that arrived and whose table is closed still counts.')}
            />
            <KpiCard
              label="VIP guests"
              value={view ? formatNumber(held.reduce((sum, reservation) => sum + reservation.partySize, 0)) : undefined}
              {...kpi}
              definition={define('Guests in the VIP parties of the event, as booked, no-shows and cancellations left out.', RECORDED, now, 'Party sizes as booked; the door counts who actually comes in.')}
            />
            <KpiCard
              label="Minimum spend booked"
              value={view ? wholeMoney(minimum) : undefined}
              {...kpi}
              definition={define('The minimum spend of the packages booked for the event, no-shows and cancellations left out. A reference figure only: nothing is charged or collected here.', RECORDED, now, 'Package terms as booked. What the tables actually spend is in the POS import.')}
              footer={<p className="text-sm text-muted-foreground">Information only</p>}
            />
          </div>

          <div className="grid gap-4 xl:grid-cols-3">
            <div className="min-w-0 space-y-2 xl:col-span-2">
              <FloorPlan
                label={event ? `VIP floor for ${event.name}` : 'VIP floor'}
                areas={(view?.areas ?? []).map((area) => ({ id: area.id, label: area.name }))}
                tables={(view?.tables ?? []).map((table) => ({ id: table.id, areaId: table.areaId, label: table.label, seats: table.seats, shape: table.shape, x: table.x, y: table.y, status: table.status, note: table.guestName }))}
                statuses={TABLE_STATUSES}
                selectedTableId={selected?.tableId}
                onTableSelect={(table) => {
                  const reservationId = view?.tables.find((entry) => entry.id === table.id)?.reservationId
                  if (reservationId) setRecord(reservationId)
                  else toast.info(`Table ${table.label} is free for this event`)
                }}
                status={status}
                error={failed}
                empty={{ title: 'No VIP tables are set up', description: 'Tables appear here once the VIP floor is set up.' }}
              />
              <p className="text-sm text-muted-foreground">Select a reserved table to open its reservation.</p>
            </div>
            <Packages packages={view?.packages ?? []} status={status} error={failed} />
          </div>

          <DataTable
            label="VIP reservations"
            rows={view?.reservations ?? []}
            columns={columns}
            getRowId={(reservation) => reservation.id}
            searchText={(reservation) => `${reservation.hostName} ${reservation.code} ${reservation.tableLabel} ${reservation.promoterName ?? ''}`}
            searchPlaceholder="Search reservations"
            filters={[{ id: 'status', label: 'Status', options: VIP_STATUSES.map((entry) => ({ value: entry.id, label: entry.label })), matches: (reservation, value) => reservation.status === value }]}
            onRowClick={(reservation) => setRecord(reservation.id)}
            selectedRowId={recordId ?? undefined}
            status={status}
            error={failed}
            empty={{ title: 'No VIP reservations for this event', description: 'Reservations appear here once the VIP host takes them.' }}
          />
        </>
      )}

      <ReservationDrawer reservation={selected} open={recordId !== null} status={status ?? (selected ? undefined : 'empty')} error={failed} onClose={() => setRecord(null)} />
    </div>
  )
}

function Packages({ packages, status, error }: { packages: VipPackageView[]; status?: AsyncStatus; error: ReturnType<typeof loadError> }) {
  return (
    <Panel title="Packages" description="What a VIP table is booked with" status={status ?? (packages.length === 0 ? 'empty' : undefined)} error={error} empty={{ title: 'No packages are set up' }}>
      <div className="space-y-3">
        <ul className="divide-y divide-border">
          {packages.map((pack) => (
            <li key={pack.id} className="space-y-0.5 py-2">
              <p className="flex items-baseline justify-between gap-3">
                <span className="font-medium text-foreground">{pack.name}</span>
                <span className="text-sm text-muted-foreground">{`Minimum spend ${wholeMoney(pack.minimumSpend)}`}</span>
              </p>
              <p className="text-sm text-muted-foreground">{`${countOf(pack.guests, 'guest')} · ${pack.includes}`}</p>
            </li>
          ))}
        </ul>
        <p role="note" className="text-sm text-muted-foreground">
          {INFORMATION_ONLY}
        </p>
      </div>
    </Panel>
  )
}

function ReservationDrawer({ reservation, open, status, error, onClose }: { reservation?: VipReservationView; open: boolean; status?: AsyncStatus; error: ReturnType<typeof loadError>; onClose: () => void }) {
  const { userName, may } = useUnit()
  const move = async (to: VipReservationStatus) => {
    if (!reservation) return
    try {
      const next = await setVipReservationStatus(reservation.id, to, { by: userName })
      toast.success(`${next.hostName}: ${VIP_STATUS[next.status].label.toLowerCase()}`)
    } catch (failure) {
      toast.error(actionMessage(failure))
      throw failure
    }
  }

  return (
    <RecordDrawer
      open={open}
      onOpenChange={(next) => (next ? undefined : onClose())}
      title={reservation?.hostName ?? 'VIP reservation'}
      subtitle={reservation ? `${reservation.code} · Table ${reservation.tableLabel}, ${reservation.areaName}` : undefined}
      chip={reservation ? <StatusChip tone={VIP_STATUS[reservation.status].tone} label={VIP_STATUS[reservation.status].label} /> : undefined}
      status={status}
      error={error}
      empty={{ title: 'This reservation is not in the sample data', description: 'It may belong to another event. Choose the event first.' }}
      summary={
        reservation ? (
          <SummaryFacts
            facts={[
              { label: 'Event', value: reservation.eventName },
              { label: 'Party', value: countOf(reservation.partySize, 'guest') },
              { label: 'Package', value: reservation.package.name },
              { label: 'Minimum spend', value: `${wholeMoney(reservation.package.minimumSpend)} (reference)` },
              { label: 'Phone', value: reservation.phone },
              { label: 'Promoter', value: reservation.promoterName ?? NO_VALUE },
            ]}
          />
        ) : undefined
      }
      tabs={
        reservation
          ? [
              {
                id: 'status',
                label: 'Status',
                content: (
                  <ReservationStatusFlow
                    statuses={VIP_STATUSES}
                    transitions={VIP_TRANSITIONS}
                    currentId={reservation.status}
                    path={VIP_PATH}
                    history={reservation.history.map((entry, index) => ({ id: String(index), statusId: entry.status, at: entry.at, by: entry.by, note: entry.note }))}
                    onTransition={(transition) => move(transition.to as VipReservationStatus)}
                    canTransition={() => may('edit', 'vip')}
                  />
                ),
              },
              {
                id: 'package',
                label: 'Package',
                content: (
                  <div className="space-y-3 text-sm">
                    <SummaryFacts
                      facts={[
                        { label: 'Package', value: reservation.package.name },
                        { label: 'For', value: countOf(reservation.package.guests, 'guest') },
                        { label: 'Includes', value: reservation.package.includes },
                        { label: 'Booked', value: formatDateTime(reservation.createdAt) },
                      ]}
                    />
                    <p role="note" className="text-muted-foreground">{`Minimum spend ${wholeMoney(reservation.package.minimumSpend)} is a reference figure only: nothing is charged here.`}</p>
                    <p className="text-muted-foreground">Deposits are information only. Payments are not taken or recorded in AIDEA.</p>
                    {reservation.notes ? <p className="text-foreground">{reservation.notes}</p> : null}
                  </div>
                ),
              },
            ]
          : []
      }
    />
  )
}
