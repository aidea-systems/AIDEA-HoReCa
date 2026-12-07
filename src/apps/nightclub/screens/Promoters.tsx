import { useQuery } from '@tanstack/react-query'
import { format } from 'date-fns'
import { ListChecks, UserPlus } from 'lucide-react'
import { useState } from 'react'
import { Link } from 'react-router'

import { demoNow, formatDate, formatDateTime, formatMoney, formatNumber, formatPercent, formatTime } from '@/core/format'
import { DataTable, EmptyState, KpiCard, PageHeader, RecordDrawer, StatusChip, SummaryFacts, type DataTableColumn } from '@/design/patterns'
import { Button } from '@/design/ui/button'
import {
  NotFoundError,
  PROMOTER_NO_SHOW_ALERT,
  getPromoter,
  getPromoterList,
  getPromoterPortal,
  listPromoters,
  type GuestListView,
  type PromoterNightView,
  type PromoterPortalView,
  type PromoterView,
} from '@/data/repositories'
import { Facts, ModuleTabs, Panel, countOf, define, loadError, percentOrDash, statusOf, useRecordParam, useUnit, wholeMoney } from '@/modules/shared'

import { AddGuestDialog } from '../components/AddGuestDialog'
import { ListClosesChip } from '../components/ListClosesChip'
import { NotProofNote } from '../components/NotProofNote'
import { ENTRY_STATUS, EVENT_STATUS, LIST_TYPE } from '../lib/labels'

const FINISHED = 'Finished nights kept in the sample data, cancelled names left out.'
const RECORDED = 'Guest lists and door check-ins recorded here'
const COMMISSION = 'Guests through the door from the promoter’s lists, plus-ones included, times the rate per guest in their agreement. An estimate, never a payable amount: payouts belong to accounting.'
const THRESHOLD = `A promoter is flagged when the no-show rate is ${formatPercent(PROMOTER_NO_SHOW_ALERT.rate)} or more over at least ${PROMOTER_NO_SHOW_ALERT.minRegistrations} names.`

/**
 * Promoters (spec 8.7, Nightclub PRD 8). Those who manage promoters see every
 * promoter's registrations, arrivals, no-show rate and estimated commission.
 * A promoter sees a portal of their own: assigned events, their own lists and
 * figures. Another promoter's list is answered as not found, even by address.
 */
export function Promoters() {
  const { may } = useUnit()
  return may('manage', 'promoters') ? <ManagedPromoters /> : <PromoterPortal />
}

/* ---------- Those who manage promoters ---------- */

function ManagedPromoters() {
  const { unitId, unitName, labelOf } = useUnit()
  const promoters = useQuery({ queryKey: ['unit', unitId, 'promoters'], queryFn: () => listPromoters(unitId) })
  const [recordId, setRecord] = useRecordParam()
  const rows = promoters.data ?? []
  const registrations = rows.reduce((sum, row) => sum + row.registrations, 0)
  const arrivals = rows.reduce((sum, row) => sum + row.arrivals, 0)
  const noShows = rows.reduce((sum, row) => sum + row.noShows, 0)
  const commission = rows.reduce((sum, row) => sum + row.estimatedCommission, 0)
  const flagged = rows.filter((row) => row.flagged)
  const calculatedAt = demoNow()
  const kpi = { status: statusOf(promoters), error: loadError('The promoter figures', promoters) }

  const columns: DataTableColumn<PromoterView>[] = [
    {
      id: 'promoter',
      header: 'Promoter',
      sortValue: (row) => row.name,
      cell: (row) => (
        <span className="block min-w-0">
          <span className="flex min-w-0 items-center gap-2">
            <span className="truncate font-medium text-foreground">{row.name}</span>
            {row.flagged ? <StatusChip size="sm" tone="bad" label="Flagged" /> : null}
          </span>
          <span className="block truncate text-sm text-muted-foreground">{`${countOf(row.events, 'night')} worked · ${formatNumber(row.upcoming)} coming`}</span>
        </span>
      ),
    },
    { id: 'registrations', header: 'Names', align: 'right', sortValue: (row) => row.registrations, cell: (row) => formatNumber(row.registrations) },
    { id: 'arrivals', header: 'Arrived', align: 'right', sortValue: (row) => row.arrivals, cell: (row) => formatNumber(row.arrivals) },
    {
      id: 'conversion',
      header: 'Conversion',
      align: 'right',
      hideOnPhone: true,
      sortValue: (row) => row.conversion,
      definition: define('Names that arrived as a share of the names the promoter registered.', RECORDED, calculatedAt, FINISHED),
      cell: (row) => percentOrDash(row.conversion),
    },
    {
      id: 'no-show',
      header: 'No-show rate',
      align: 'right',
      sortValue: (row) => row.noShowRate,
      definition: define('Names that never arrived as a share of the names the promoter registered.', RECORDED, calculatedAt, `${FINISHED} ${THRESHOLD}`),
      cell: (row) => <span className={row.flagged ? 'font-medium text-bad' : undefined}>{percentOrDash(row.noShowRate)}</span>,
    },
    {
      id: 'commission',
      header: 'Est. commission',
      align: 'right',
      hideOnPhone: true,
      sortValue: (row) => row.estimatedCommission,
      definition: define(COMMISSION, RECORDED, calculatedAt, FINISHED),
      cell: (row) => wholeMoney(row.estimatedCommission),
    },
  ]

  return (
    <div data-slot="nightclub-promoters" className="space-y-6">
      <PageHeader title={labelOf('promoters', 'Promoters')} context={`${unitName} · ${countOf(rows.length, 'promoter')} · figures of the finished nights kept`} loading={promoters.isPending} />

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <KpiCard label="Names registered" value={promoters.data ? formatNumber(registrations) : undefined} {...kpi} definition={define('Names the promoters registered on their lists for finished nights.', RECORDED, calculatedAt, FINISHED)} />
        <KpiCard
          label="Promoter arrivals"
          value={promoters.data ? `${formatNumber(arrivals)} of ${formatNumber(registrations)}` : undefined}
          target={registrations > 0 ? { label: 'Conversion', progress: arrivals / registrations } : undefined}
          {...kpi}
          definition={define('Names on promoter lists checked in at the door, against the names registered.', RECORDED, calculatedAt, FINISHED)}
        />
        <KpiCard
          label="No-show rate"
          value={promoters.data ? percentOrDash(registrations > 0 ? noShows / registrations : null) : undefined}
          {...kpi}
          definition={define('Names on promoter lists that never arrived, as a share of the names registered.', RECORDED, calculatedAt, `${FINISHED} ${THRESHOLD}`)}
          footer={promoters.data ? <p className="text-sm text-muted-foreground">{flagged.length > 0 ? `${countOf(flagged.length, 'promoter')} flagged` : 'No promoter flagged'}</p> : undefined}
        />
        <KpiCard label="Estimated commission" value={promoters.data ? wholeMoney(commission) : undefined} estimate {...kpi} definition={define(COMMISSION, RECORDED, calculatedAt, FINISHED)} />
      </div>

      <DataTable
        label="Promoters"
        rows={rows}
        columns={columns}
        getRowId={(row) => row.id}
        searchText={(row) => `${row.name} ${row.email}`}
        searchPlaceholder="Search promoters"
        filters={[{ id: 'flag', label: 'No-show flag', options: [{ value: 'flagged', label: 'Flagged' }, { value: 'clear', label: 'Not flagged' }], matches: (row, value) => (value === 'flagged') === row.flagged }]}
        onRowClick={(row) => setRecord(row.id)}
        selectedRowId={recordId ?? undefined}
        status={statusOf(promoters)}
        error={loadError('The promoters', promoters)}
        empty={{ title: 'No promoters work with the venue', description: 'Promoters appear here once an agreement is recorded.' }}
      />
      <p className="text-sm text-muted-foreground">Commission figures are estimates from guests through the door. Payouts and invoices belong to accounting; nothing is paid here.</p>

      <PromoterDrawer promoterId={recordId} onClose={() => setRecord(null)} />
    </div>
  )
}

function PromoterDrawer({ promoterId, onClose }: { promoterId: string | null; onClose: () => void }) {
  const { linkTo } = useUnit()
  const query = useQuery({ queryKey: ['promoter', promoterId], queryFn: () => getPromoter(promoterId ?? ''), enabled: promoterId !== null, retry: false })
  const promoter = query.data
  const missing = query.error instanceof NotFoundError
  const calculatedAt = demoNow()

  return (
    <RecordDrawer
      open={promoterId !== null}
      onOpenChange={(next) => (next ? undefined : onClose())}
      title={promoter?.name ?? 'Promoter'}
      subtitle={promoter ? `Promoter since ${formatDate(promoter.since)}` : undefined}
      chip={promoter?.flagged ? <StatusChip tone="bad" label="High no-show rate" /> : undefined}
      status={query.isPending ? 'loading' : missing ? 'empty' : query.isError ? 'error' : 'ready'}
      error={loadError('The promoter', query)}
      empty={{ title: 'This promoter is not in the sample data' }}
      summary={
        promoter ? (
          <div className="space-y-3">
            <SummaryFacts
              facts={[
                { label: 'Email', value: promoter.email },
                { label: 'Phone', value: promoter.phone },
                { label: 'Rate per guest', value: `${formatMoney(promoter.commissionPerArrival)} (agreement)` },
                { label: 'Nights', value: `${formatNumber(promoter.events)} worked · ${formatNumber(promoter.upcoming)} coming` },
              ]}
            />
            {promoter.flagged ? (
              <p role="note" className="rounded-md border border-warn bg-warn-soft px-3 py-2 text-sm text-foreground">
                {`No-show rate ${percentOrDash(promoter.noShowRate)} over ${countOf(promoter.registrations, 'name')}. ${THRESHOLD}`}
              </p>
            ) : null}
          </div>
        ) : undefined
      }
      tabs={
        promoter
          ? [
              {
                id: 'figures',
                label: 'Figures',
                content: (
                  <div className="space-y-3">
                    <Facts
                      facts={[
                        { label: 'Names registered', value: formatNumber(promoter.registrations) },
                        { label: 'Arrived', value: formatNumber(promoter.arrivals) },
                        { label: 'Guests in', value: formatNumber(promoter.guests) },
                        { label: 'Conversion', value: percentOrDash(promoter.conversion) },
                        { label: 'No-show rate', value: percentOrDash(promoter.noShowRate) },
                        { label: 'Est. commission', value: wholeMoney(promoter.estimatedCommission) },
                      ]}
                    />
                    <p className="text-sm text-muted-foreground">{`${FINISHED} Calculated ${formatDateTime(calculatedAt)}. ${COMMISSION}`}</p>
                  </div>
                ),
              },
              {
                id: 'nights',
                label: 'Nights',
                content: <Nights nights={promoter.nights} eventHref={(eventId) => linkTo(`events/${eventId}`)} />,
              },
            ]
          : []
      }
    />
  )
}

function Nights({ nights, eventHref }: { nights: PromoterNightView[]; eventHref: (eventId: string) => string | null }) {
  if (nights.length === 0) return <EmptyState size="sm" title="No nights assigned" description="Nights appear here once the promoter is assigned to an event." />
  return (
    <ul aria-label="Assigned nights" className="divide-y divide-border">
      {nights.map((night) => {
        const href = eventHref(night.eventId)
        return (
          <li key={night.eventId} className="flex items-start justify-between gap-3 py-2">
            <span className="min-w-0">
              {href ? (
                <Link to={href} className="block truncate font-medium text-primary hover:underline">
                  {night.eventName}
                </Link>
              ) : (
                <span className="block truncate font-medium text-foreground">{night.eventName}</span>
              )}
              <span className="block text-sm text-muted-foreground">
                {`${format(night.businessDate, 'EEE')} ${formatDate(night.businessDate)} · ${formatNumber(night.registered)} of ${formatNumber(night.capacity)} names · ${formatNumber(night.arrived)} arrived`}
                {night.noShows > 0 ? ` · ${formatNumber(night.noShows)} no-shows` : ''}
              </span>
            </span>
            <StatusChip tone={EVENT_STATUS[night.status].tone} label={EVENT_STATUS[night.status].label} />
          </li>
        )
      })}
    </ul>
  )
}

/* ---------- The promoter's own portal ---------- */

function PromoterPortal() {
  const { unitId, unitName, userId, labelOf, may } = useUnit()
  const portal = useQuery({ queryKey: ['unit', unitId, 'promoter-portal', userId], queryFn: () => getPromoterPortal(unitId, userId), retry: false })
  const [listId, setList] = useRecordParam('list')
  const [registering, setRegistering] = useState<GuestListView | null>(null)
  const view = portal.data
  const lists = (view?.events ?? []).flatMap(({ list }) => (list ? [list] : []))
  const calculatedAt = demoNow()
  const kpi = { status: statusOf(portal), error: loadError('Your figures', portal) }
  const canRegister = may('create', 'promoters')

  return (
    <div data-slot="promoter-portal" className="space-y-6">
      <PageHeader title={labelOf('promoters', 'Promoters')} context={view ? `${view.promoter.name} · your events and lists at ${unitName}` : unitName} loading={portal.isPending} />

      {portal.error instanceof NotFoundError ? (
        <Panel title="Your promoter profile" status="empty" empty={{ title: 'You have no promoter profile here', description: 'The venue sets up a promoter profile with your agreement. Ask the venue manager.' }}>
          {null}
        </Panel>
      ) : (
        <>
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
            <KpiCard label="Names registered" value={view ? formatNumber(view.performance.registrations) : undefined} {...kpi} definition={define('Names you registered on your lists for finished nights.', RECORDED, calculatedAt, FINISHED)} />
            <KpiCard
              label="Your arrivals"
              value={view ? `${formatNumber(view.performance.arrivals)} of ${formatNumber(view.performance.registrations)}` : undefined}
              target={view && view.performance.conversion !== null ? { label: 'Conversion', progress: view.performance.conversion } : undefined}
              {...kpi}
              definition={define('Names on your lists checked in at the door, against the names you registered.', RECORDED, calculatedAt, FINISHED)}
            />
            <KpiCard label="No-show rate" value={view ? percentOrDash(view.performance.noShowRate) : undefined} {...kpi} definition={define('Names on your lists that never arrived, as a share of the names you registered.', RECORDED, calculatedAt, FINISHED)} />
            <KpiCard
              label="Estimated commission"
              value={view ? wholeMoney(view.performance.estimatedCommission) : undefined}
              estimate
              {...kpi}
              definition={define(COMMISSION, RECORDED, calculatedAt, FINISHED)}
              footer={view ? <p className="text-sm text-muted-foreground">{`${formatMoney(view.promoter.commissionPerArrival)} per guest`}</p> : undefined}
            />
          </div>

          <ModuleTabs
            label="Your events and lists"
            tabs={[
              { id: 'events', label: 'My events', content: <MyEvents view={view} query={portal} onOpen={(list) => setList(list.id)} onRegister={canRegister ? setRegistering : undefined} /> },
              { id: 'lists', label: 'My lists', count: view ? lists.length : undefined, content: <MyLists lists={lists} query={portal} onOpen={(list) => setList(list.id)} /> },
            ]}
          />
        </>
      )}

      <PromoterListDrawer listId={listId} onClose={() => setList(null)} onRegister={canRegister ? setRegistering : undefined} />
      {registering ? <AddGuestDialog lists={[registering]} promoterUserId={userId} onClose={() => setRegistering(null)} /> : null}
    </div>
  )
}

function MyEvents({
  view,
  query,
  onOpen,
  onRegister,
}: {
  view?: PromoterPortalView
  query: { isPending: boolean; isError: boolean; refetch: () => unknown }
  onOpen: (list: GuestListView) => void
  onRegister?: (list: GuestListView) => void
}) {
  const events = view?.events ?? []
  return (
    <Panel
      title="My events"
      description="The events you are assigned to, the coming ones first"
      flush
      status={statusOf(query) ?? (events.length === 0 ? 'empty' : undefined)}
      error={loadError('Your events', query)}
      empty={{ title: 'You are not assigned to an event', description: 'Events appear here once the venue assigns you to one.' }}
    >
      <ul data-slot="promoter-events" aria-label="My events" className="divide-y divide-border">
        {events.map(({ event, list }) => (
          <li key={event.id} className="flex flex-wrap items-center justify-between gap-3 px-4 py-3">
            <span className="min-w-0">
              <span className="flex min-w-0 items-center gap-2">
                <span className="truncate font-medium text-foreground">{event.name}</span>
                <StatusChip size="sm" tone={EVENT_STATUS[event.status].tone} label={EVENT_STATUS[event.status].label} />
              </span>
              <span className="block text-sm text-muted-foreground">
                {`${format(event.businessDate, 'EEE')} ${formatDate(event.businessDate)} · doors ${formatTime(event.doorsAt)}`}
                {list ? ` · ${formatNumber(list.registered)} of ${formatNumber(list.capacity)} names · ${formatNumber(list.checkedIn)} arrived` : ' · no list of yours'}
              </span>
            </span>
            {list ? (
              <span className="flex flex-wrap gap-2">
                {list.open && onRegister ? (
                  <Button variant="outline" onClick={() => onRegister(list)} className="max-md:h-11">
                    <UserPlus aria-hidden />
                    Register guest
                  </Button>
                ) : null}
                <Button variant="outline" onClick={() => onOpen(list)} aria-label={`Open your list for ${event.name}`} className="max-md:h-11">
                  <ListChecks aria-hidden />
                  Open list
                </Button>
              </span>
            ) : null}
          </li>
        ))}
      </ul>
    </Panel>
  )
}

/** The promoter's own lists, one for each event they are assigned to. A row opens the list. */
function MyLists({ lists, query, onOpen }: { lists: GuestListView[]; query: { isPending: boolean; isError: boolean; refetch: () => unknown }; onOpen: (list: GuestListView) => void }) {
  const columns: DataTableColumn<GuestListView>[] = [
    {
      id: 'event',
      header: 'Event',
      sortValue: (list) => list.businessDate,
      cell: (list) => (
        <span className="block min-w-0">
          <span className="block truncate font-medium text-foreground">{list.eventName}</span>
          <span className="block truncate text-sm text-muted-foreground">{`${format(list.businessDate, 'EEE')} ${formatDate(list.businessDate)} · ${list.name}`}</span>
        </span>
      ),
    },
    { id: 'names', header: 'Names', align: 'right', sortValue: (list) => list.registered, cell: (list) => `${formatNumber(list.registered)} of ${formatNumber(list.capacity)}` },
    { id: 'arrived', header: 'Arrived', align: 'right', sortValue: (list) => list.checkedIn, cell: (list) => formatNumber(list.checkedIn) },
    { id: 'guests', header: 'Guests in', align: 'right', hideOnPhone: true, sortValue: (list) => list.guests, cell: (list) => formatNumber(list.guests) },
    { id: 'closes', header: 'Closes', hideOnPhone: true, sortValue: (list) => list.closesAt, cell: (list) => <ListClosesChip list={list} /> },
  ]
  return (
    <DataTable
      label="My lists"
      rows={lists}
      columns={columns}
      getRowId={(list) => list.id}
      searchText={(list) => `${format(list.businessDate, 'EEE')} ${formatDate(list.businessDate)} ${list.eventName} ${list.name}`}
      searchPlaceholder="Search your lists or dates"
      filters={[
        {
          id: 'open',
          label: 'Status',
          options: [
            { value: 'open', label: 'Open for names' },
            { value: 'closed', label: 'Closed' },
          ],
          matches: (list, value) => list.open === (value === 'open'),
        },
      ]}
      onRowClick={onOpen}
      status={statusOf(query)}
      error={loadError('Your lists', query)}
      empty={{ title: 'You have no lists yet', description: 'A list of yours appears here once the venue assigns you to an event.' }}
    />
  )
}

/** One of the promoter's own lists. Any other list, by address or otherwise, is not found and shows nothing of it. */
function PromoterListDrawer({ listId, onClose, onRegister }: { listId: string | null; onClose: () => void; onRegister?: (list: GuestListView) => void }) {
  const { userId } = useUnit()
  const query = useQuery({ queryKey: ['promoter-list', listId, userId], queryFn: () => getPromoterList(listId ?? '', { userId }), enabled: listId !== null, retry: false })
  const list = query.data?.list
  const names = (query.data?.entries ?? []).filter((entry) => entry.status !== 'cancelled')
  const missing = query.error instanceof NotFoundError

  return (
    <RecordDrawer
      open={listId !== null}
      onOpenChange={(next) => (next ? undefined : onClose())}
      title={list?.name ?? 'Guest list'}
      subtitle={list ? `${list.eventName} · ${format(list.businessDate, 'EEE')} ${formatDate(list.businessDate)}` : undefined}
      chip={list ? list.open ? <StatusChip tone="good" label="Open" /> : <StatusChip label="Closed" /> : undefined}
      status={query.isPending ? 'loading' : missing ? 'empty' : query.isError ? 'error' : 'ready'}
      error={loadError('The list', query)}
      empty={{ title: 'This list is not in the sample data', description: 'Only your own lists open here.' }}
      summary={
        list ? (
          <SummaryFacts
            facts={[
              { label: 'Type', value: `${LIST_TYPE[list.type]} list` },
              { label: 'Names', value: `${formatNumber(list.registered)} of ${formatNumber(list.capacity)}` },
              { label: 'Arrived', value: `${formatNumber(list.checkedIn)} · ${countOf(list.guests, 'guest')} in` },
              { label: 'Closes', value: formatDateTime(list.closesAt) },
            ]}
          />
        ) : undefined
      }
      tabs={
        list
          ? [
              {
                id: 'names',
                label: 'Names',
                content: (
                  <div className="space-y-3">
                    <NotProofNote />
                    {names.length === 0 ? (
                      <EmptyState size="sm" title="No names on your list yet" description="Register a guest and the name appears here." />
                    ) : (
                      <ul data-slot="list-names" aria-label={`Names on ${list.name}`} className="divide-y divide-border">
                        {names.map((entry) => (
                          <li key={entry.id} className="flex items-center justify-between gap-3 py-2">
                            <span className="min-w-0 truncate text-base text-foreground">{`${entry.name}${entry.plusOnes > 0 ? ` +${entry.plusOnes}` : ''}`}</span>
                            <StatusChip tone={ENTRY_STATUS[entry.status].tone} label={ENTRY_STATUS[entry.status].label} />
                          </li>
                        ))}
                      </ul>
                    )}
                  </div>
                ),
              },
            ]
          : []
      }
      actions={
        list && list.open && onRegister ? (
          <Button onClick={() => onRegister(list)} className="max-md:h-11">
            <UserPlus aria-hidden />
            Register guest
          </Button>
        ) : undefined
      }
    />
  )
}
