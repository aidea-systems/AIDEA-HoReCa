import { useQuery } from '@tanstack/react-query'
import { format } from 'date-fns'
import { UserPlus } from 'lucide-react'
import { useState } from 'react'
import { Link } from 'react-router'

import { demoNow, formatDate, formatDayMonth, formatMoney, formatNumber, formatPercent, formatTime } from '@/core/format'
import { DataTable, KpiCard, PageHeader, StatusChip, type DataTableColumn } from '@/design/patterns'
import { Button } from '@/design/ui/button'
import { getFrontDesk, type HotelReservationView } from '@/data/repositories'
import { ImportChip, ModuleTabs, countOf, define, loadError, statusOf, useRecordParam, useUnit } from '@/modules/shared'

import { CheckInDialog, CheckOutDialog, NewReservationDialog } from '../components/StayDialogs'
import { RESERVATION_STATUS, guestsOf } from '../lib/labels'

const SOURCE = 'PMS import: reservations; check-ins and check-outs entered here'

/**
 * Front desk (spec 8.4): who arrives, who is in the house and who leaves today.
 * Check in assigns a room that is ready; check out reviews the bill, records the
 * payment as a plain entry and hands the room to housekeeping. A walk-in is
 * booked and checked in in one go.
 */
export function FrontDesk() {
  const { unitId, unitName, labelOf, linkTo, may } = useUnit()
  const [checkIn, setCheckIn] = useRecordParam('checkin')
  const [checkOut, setCheckOut] = useRecordParam('checkout')
  const [walkIn, setWalkIn] = useState(false)
  const desk = useQuery({ queryKey: ['unit', unitId, 'front-desk'], queryFn: () => getFrontDesk(unitId) })
  const view = desk.data
  const now = demoNow()
  const canEdit = may('edit', 'front-desk')
  const canBook = may('create', 'front-desk')
  const kpi = { status: statusOf(desk), error: loadError('The front desk', desk) }
  const billOf = (reservation: HotelReservationView) => linkTo(`reservations/${reservation.id}/bill`)

  const guest = (reservation: HotelReservationView) => (
    <span className="block min-w-0">
      <span className="block truncate font-medium text-foreground">{reservation.guestName}</span>
      <span className="block truncate text-sm text-muted-foreground">{[reservation.code, guestsOf(reservation), reservation.requests].filter(Boolean).join(' · ')}</span>
    </span>
  )
  const room = (reservation: HotelReservationView) => (
    <span className="block min-w-0">
      <span className="block font-medium text-foreground">{reservation.roomNumber ? `Room ${reservation.roomNumber}` : 'No room held'}</span>
      <span className="block truncate text-sm text-muted-foreground">{reservation.roomTypeName}</span>
    </span>
  )
  const balance = (reservation: HotelReservationView) => (reservation.balance > 0.004 ? <StatusChip tone="warn" label={`${formatMoney(reservation.balance)} open`} /> : <span className="text-muted-foreground">Settled</span>)

  const arrivalColumns: DataTableColumn<HotelReservationView>[] = [
    { id: 'eta', header: 'Expected', sortValue: (entry) => entry.eta, cell: (entry) => formatTime(entry.eta) },
    { id: 'guest', header: 'Guest', sortValue: (entry) => entry.guestName, cell: guest },
    { id: 'room', header: 'Room', hideOnPhone: true, sortValue: (entry) => entry.roomNumber ?? 'zz', cell: room },
    { id: 'nights', header: 'Nights', align: 'right', hideOnPhone: true, sortValue: (entry) => entry.nights, cell: (entry) => entry.nights },
    { id: 'status', header: 'Status', hideOnPhone: true, sortValue: (entry) => entry.status, cell: (entry) => <StatusChip tone={RESERVATION_STATUS[entry.status].tone} label={RESERVATION_STATUS[entry.status].label} /> },
    ...(canEdit
      ? [
          {
            id: 'action',
            header: 'Action',
            align: 'right' as const,
            cell: (entry: HotelReservationView) => (
              <Button
                size="sm"
                onClick={(event) => {
                  event.stopPropagation()
                  setCheckIn(entry.id)
                }}
                className="max-md:h-11"
              >
                Check in
              </Button>
            ),
          },
        ]
      : []),
  ]

  const inHouseColumns: DataTableColumn<HotelReservationView>[] = [
    { id: 'room', header: 'Room', sortValue: (entry) => entry.roomNumber ?? 'zz', cell: room },
    { id: 'guest', header: 'Guest', sortValue: (entry) => entry.guestName, cell: guest },
    { id: 'arrival', header: 'Arrived', hideOnPhone: true, sortValue: (entry) => entry.arrival, cell: (entry) => formatDayMonth(entry.arrival) },
    { id: 'departure', header: 'Leaves', sortValue: (entry) => entry.departure, cell: (entry) => (entry.departure.getTime() <= (view?.date.getTime() ?? 0) ? <StatusChip tone="accent" label="Today" /> : formatDayMonth(entry.departure)) },
    { id: 'balance', header: 'Bill', hideOnPhone: true, sortValue: (entry) => entry.balance, cell: balance },
    {
      id: 'action',
      header: 'Open',
      align: 'right',
      hideOnPhone: true,
      cell: (entry) => {
        const href = billOf(entry)
        return href ? (
          <Link to={href} onClick={(event) => event.stopPropagation()} className="text-sm font-medium text-primary hover:underline">
            Guest bill
          </Link>
        ) : null
      },
    },
  ]

  const departureColumns: DataTableColumn<HotelReservationView>[] = [
    { id: 'room', header: 'Room', sortValue: (entry) => entry.roomNumber ?? 'zz', cell: room },
    { id: 'guest', header: 'Guest', sortValue: (entry) => entry.guestName, cell: guest },
    { id: 'nights', header: 'Nights', align: 'right', hideOnPhone: true, sortValue: (entry) => entry.nights, cell: (entry) => entry.nights },
    { id: 'balance', header: 'Bill', hideOnPhone: true, sortValue: (entry) => entry.balance, cell: balance },
    ...(canEdit
      ? [
          {
            id: 'action',
            header: 'Action',
            align: 'right' as const,
            cell: (entry: HotelReservationView) => (
              <Button
                size="sm"
                onClick={(event) => {
                  event.stopPropagation()
                  setCheckOut(entry.id)
                }}
                className="max-md:h-11"
              >
                Check out
              </Button>
            ),
          },
        ]
      : []),
  ]

  const search = (entry: HotelReservationView) => `${entry.guestName} ${entry.code} ${entry.roomNumber ?? ''} ${entry.roomTypeName}`

  return (
    <div data-slot="front-desk" className="space-y-6">
      <PageHeader
        title={labelOf('front-desk', 'Front desk')}
        context={`${unitName} · ${format(view?.date ?? now, 'EEEE')} ${formatDate(view?.date ?? now)}`}
        meta={<ImportChip unitId={unitId} />}
        primaryAction={
          canBook ? (
            <Button onClick={() => setWalkIn(true)} className="max-md:h-11">
              <UserPlus aria-hidden />
              Walk-in
            </Button>
          ) : undefined
        }
      />

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <KpiCard
          label="Arrivals to check in"
          value={view ? formatNumber(view.counts.arrivalsDue) : undefined}
          {...kpi}
          definition={define('Reservations that arrive today and have not checked in yet.', SOURCE, now, 'Cancelled reservations and no-shows are left out.')}
          footer={view ? <p className="text-sm text-muted-foreground">{`${view.counts.arrived} already checked in`}</p> : undefined}
        />
        <KpiCard
          label="Departures to check out"
          value={view ? formatNumber(view.counts.departuresDue) : undefined}
          {...kpi}
          definition={define('Guests in the house whose stay ends today.', SOURCE, now, 'A guest who has checked out is no longer counted.')}
          footer={view ? <p className="text-sm text-muted-foreground">{`${view.counts.departed} already checked out`}</p> : undefined}
        />
        <KpiCard
          label="In house"
          value={view ? formatNumber(view.counts.inHouse) : undefined}
          {...kpi}
          definition={define('Stays that are checked in and not yet checked out, one for each occupied room.', SOURCE, now, 'As of now.')}
          footer={view ? <p className="text-sm text-muted-foreground">{`${formatPercent(view.rooms.occupancy)} of ${view.rooms.total - view.rooms.outOfOrder} rooms occupied now`}</p> : undefined}
        />
        <KpiCard
          label="Rooms ready"
          value={view ? formatNumber(view.counts.roomsReady) : undefined}
          {...kpi}
          definition={define('Rooms that are clean or inspected and have no guest in them: a guest can be checked in now.', 'Room status kept by housekeeping and the front desk', now, 'A room held for a later arrival is counted too.')}
          footer={view && view.rooms.outOfOrder > 0 ? <p className="text-sm text-muted-foreground">{`${countOf(view.rooms.outOfOrder, 'room')} out of order`}</p> : undefined}
        />
      </div>

      <ModuleTabs
        label="Front desk views"
        tabs={[
          {
            id: 'arrivals',
            label: 'Arrivals',
            count: view?.arrivals.length,
            content: (
              <DataTable
                label="Arrivals of today"
                rows={view?.arrivals ?? []}
                columns={arrivalColumns}
                getRowId={(entry) => entry.id}
                searchText={search}
                searchPlaceholder="Search arrivals"
                pageSize={12}
                onRowClick={canEdit ? (entry) => setCheckIn(entry.id) : undefined}
                status={statusOf(desk)}
                error={loadError('The arrivals', desk)}
                empty={{ title: 'Every arrival of today is checked in', description: 'A reservation that arrives today appears here until the guest is checked in.' }}
              />
            ),
          },
          {
            id: 'in-house',
            label: 'In house',
            count: view?.inHouse.length,
            content: (
              <DataTable
                label="Guests in the house"
                rows={view?.inHouse ?? []}
                columns={inHouseColumns}
                getRowId={(entry) => entry.id}
                searchText={search}
                searchPlaceholder="Search guests in the house"
                pageSize={12}
                status={statusOf(desk)}
                error={loadError('The guests in the house', desk)}
                empty={{ title: 'Nobody is in the house', description: 'A guest appears here from check-in to check-out.' }}
              />
            ),
          },
          {
            id: 'departures',
            label: 'Departures',
            count: view?.departures.length,
            content: (
              <DataTable
                label="Departures of today"
                rows={view?.departures ?? []}
                columns={departureColumns}
                getRowId={(entry) => entry.id}
                searchText={search}
                searchPlaceholder="Search departures"
                pageSize={12}
                onRowClick={canEdit ? (entry) => setCheckOut(entry.id) : undefined}
                status={statusOf(desk)}
                error={loadError('The departures', desk)}
                empty={{ title: 'Every departure of today is checked out', description: 'A guest whose stay ends today appears here until check-out.' }}
              />
            ),
          },
        ]}
      />

      {canEdit ? <CheckInDialog reservationId={checkIn} onClose={() => setCheckIn(null)} /> : null}
      {canEdit ? <CheckOutDialog reservationId={checkOut} onClose={() => setCheckOut(null)} /> : null}
      {canBook ? (
        <NewReservationDialog
          open={walkIn}
          walkIn
          onOpenChange={setWalkIn}
          onCreated={(reservation) => {
            setWalkIn(false)
            setCheckIn(reservation.id)
          }}
        />
      ) : null}
    </div>
  )
}
