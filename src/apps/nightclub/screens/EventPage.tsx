import { useQuery } from '@tanstack/react-query'
import { format } from 'date-fns'
import { ArrowLeft, Star } from 'lucide-react'
import type { ReactNode } from 'react'
import { Link, useParams } from 'react-router'

import { demoNow, formatDate, formatDateTime, formatMoney, formatNumber, formatPercent, formatTime } from '@/core/format'
import { DataTable, EmptyState, ErrorState, FreshnessChip, KpiCard, PageHeader, StatusChip, type DataTableColumn } from '@/design/patterns'
import { NotFoundError, getEvent, listIncidents, type EventDetailView, type EventPromoterView, type GuestListView, type VipReservationView } from '@/data/repositories'
import { Facts, ImportFreshness, ModuleTabs, NO_VALUE, Panel, countOf, define, loadError, percentOrDash, signedMoney, statusOf, useUnit, wholeMoney } from '@/modules/shared'

import { EVENT_STATUS, LIST_TYPE, VIP_STATUS } from '../lib/labels'

const TICKETS = 'Ticketing import'
const DOOR = 'Door check-ins and VIP arrivals recorded here, ticket scans from the ticketing import'
const MONEY = 'Bar sales from the POS import, ticket revenue from the ticketing import, event costs as entered'
const ESTIMATE = 'An estimate for management, not an accounting result. Costs shared across the month are not spread over the events.'

/**
 * One event (spec 8.7, Nightclub PRD 5.1 to 5.6): Overview, Guest lists, VIP,
 * Promoters, Budget and Review. Every figure belongs to the event's business
 * date. Money is shown to those who may see financial data; the incidents of
 * the night to those who may see security incidents.
 */
export function EventPage() {
  const { eventId = '' } = useParams()
  const { unitId, linkTo, sees } = useUnit()
  const query = useQuery({ queryKey: ['event', eventId], queryFn: () => getEvent(eventId), retry: false })
  const back = linkTo('events')
  const missing = query.error instanceof NotFoundError

  // An event of another venue is answered as not found, the same as one that does not exist.
  if (missing || (query.data && query.data.unitId !== unitId)) {
    return (
      <div data-slot="nightclub-event" className="space-y-6">
        {back ? <BackLink href={back} /> : null}
        <ErrorState title="This event is not in the sample data" message="It may belong to another venue, or the link is out of date." />
      </div>
    )
  }

  const detail = query.data
  const event = detail?.event
  const money = sees('financial')

  return (
    <div data-slot="nightclub-event" className="space-y-6">
      {back ? <BackLink href={back} /> : null}
      <PageHeader
        title={event?.name ?? 'Event'}
        loading={query.isPending}
        context={event ? `${format(event.businessDate, 'EEEE')} ${formatDate(event.businessDate)} · doors ${formatTime(event.doorsAt)}, close ${formatTime(event.endsAt)} · ${event.type}` : undefined}
        meta={
          event ? (
            <>
              <StatusChip tone={EVENT_STATUS[event.status].tone} label={EVENT_STATUS[event.status].label} />
              {event.special ? <StatusChip icon={Star} label="Special event" /> : null}
            </>
          ) : undefined
        }
      />
      {query.isError && !missing ? <ErrorState {...loadError('The event', query)} /> : null}
      {detail ? (
        <ModuleTabs
          label="Event views"
          tabs={[
            { id: 'overview', label: 'Overview', content: <Overview detail={detail} /> },
            { id: 'lists', label: 'Guest lists', count: detail.lists.length, content: <Lists detail={detail} /> },
            { id: 'vip', label: 'VIP', count: detail.vip.filter((entry) => entry.status !== 'cancelled').length, content: <Vip detail={detail} /> },
            { id: 'promoters', label: 'Promoters', count: detail.promoters.length, content: <Promoters detail={detail} /> },
            ...(money ? [{ id: 'budget', label: 'Budget', content: <Budget detail={detail} /> }] : []),
            { id: 'review', label: 'Review', content: <Review detail={detail} /> },
          ]}
        />
      ) : null}
    </div>
  )
}

function BackLink({ href }: { href: string }) {
  return (
    <Link to={href} className="inline-flex items-center gap-1 text-sm font-medium text-primary hover:underline max-md:min-h-11">
      <ArrowLeft aria-hidden className="size-4" />
      All events
    </Link>
  )
}

function Overview({ detail }: { detail: EventDetailView }) {
  const { sees } = useUnit()
  const { event, figures } = detail
  const now = demoNow()
  const ticketsChip = <FreshnessChip source={TICKETS} updatedAt={detail.ticketsImportedAt} now={now} status={detail.ticketsImportedAt ? undefined : 'empty'} />
  const night = figures.finished ? 'The whole night.' : figures.started ? 'So far tonight.' : 'The night has not started.'
  return (
    <div className="space-y-6">
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
        <KpiCard
          label="Attendance"
          value={figures.started ? formatNumber(figures.attendance) : undefined}
          empty={{ title: 'Doors not open yet', description: `Expected: ${formatNumber(event.expectedAttendance)}` }}
          target={figures.started ? { label: `Capacity ${formatNumber(event.capacity)} · expected ${formatNumber(event.expectedAttendance)}`, progress: figures.attendance / Math.max(1, event.capacity) } : undefined}
          definition={define('Guests through the door: tickets scanned, guest-list arrivals with their plus-ones, and VIP parties that arrived.', DOOR, detail.calculatedAt, `${night} Tickets sold but not scanned are not counted.`)}
          footer={ticketsChip}
        />
        <KpiCard
          label="Tickets sold"
          value={formatNumber(figures.tickets.sold)}
          definition={define('Tickets the provider sold for the event, every tier and channel. A sale is not an entry.', TICKETS, detail.ticketsImportedAt, 'As of the last ticketing import.')}
          footer={ticketsChip}
        />
        <KpiCard
          label="Entry scans"
          value={formatNumber(figures.tickets.scanned)}
          definition={define('Tickets scanned at the entrance. Always counted on its own, never inferred from sales.', TICKETS, detail.ticketsImportedAt, 'As of the last ticketing import.')}
          footer={ticketsChip}
        />
        <KpiCard
          label="Guest-list arrivals"
          value={`${formatNumber(figures.guestList.arrived)} of ${formatNumber(figures.guestList.registered)}`}
          definition={define('Names on the event’s guest lists checked in at the door, against the names registered. Cancelled names are left out.', 'Guest lists and door check-ins recorded here', detail.calculatedAt, `${formatNumber(figures.guestList.guests)} guests with their plus-ones.`)}
        />
        <KpiCard
          label="VIP tables"
          value={`${formatNumber(figures.vip.arrived)} of ${formatNumber(figures.vip.reserved)} arrived`}
          definition={define('VIP reservations of the event whose party arrived, against the reservations that are not cancelled.', 'VIP reservations recorded here', detail.calculatedAt, `${countOf(figures.vip.tables, 'table')} on the VIP floor. Minimum spend is a reference figure only.`)}
        />
        {sees('financial') ? (
          <KpiCard
            label="Revenue"
            value={figures.started ? wholeMoney(figures.revenue) : undefined}
            empty={{ title: 'Nothing sold yet' }}
            definition={define('Bar sales of the business date and ticket revenue of the event, net of VAT.', MONEY, detail.barImport?.updatedAt, 'A night that ends at 05:00 counts on the date it began.')}
            footer={<ImportFreshness source={detail.barImport} />}
          />
        ) : null}
      </div>
      <Panel title="The event">
        <Facts
          facts={[
            { label: 'Business date', value: `${format(event.businessDate, 'EEEE')} ${formatDate(event.businessDate)}` },
            { label: 'Doors and close', value: `${formatTime(event.doorsAt)} to ${formatTime(event.endsAt)}` },
            { label: 'Kind of night', value: event.type },
            { label: 'Performers', value: event.performers.length > 0 ? event.performers.join(', ') : NO_VALUE },
            { label: 'Promoters', value: detail.promoters.length > 0 ? detail.promoters.map((promoter) => promoter.name).join(', ') : NO_VALUE },
            { label: 'Capacity', value: formatNumber(event.capacity) },
          ]}
        />
      </Panel>
    </div>
  )
}

function Lists({ detail }: { detail: EventDetailView }) {
  const { linkTo } = useUnit()
  const columns: DataTableColumn<GuestListView>[] = [
    {
      id: 'list',
      header: 'List',
      sortValue: (list) => list.name,
      cell: (list) => {
        const href = linkTo('guest-lists', { event: detail.event.id, list: list.id })
        return (
          <span className="block min-w-0">
            {href ? (
              <Link to={href} className="block truncate font-medium text-foreground hover:underline">
                {list.name}
              </Link>
            ) : (
              <span className="block truncate font-medium text-foreground">{list.name}</span>
            )}
            <span className="block truncate text-sm text-muted-foreground">{list.promoterName ?? LIST_TYPE[list.type]}</span>
          </span>
        )
      },
    },
    { id: 'registered', header: 'Registered', align: 'right', sortValue: (list) => list.registered, cell: (list) => `${formatNumber(list.registered)} of ${formatNumber(list.capacity)}` },
    { id: 'arrived', header: 'Checked in', align: 'right', sortValue: (list) => list.checkedIn, cell: (list) => formatNumber(list.checkedIn) },
    { id: 'no-shows', header: 'No-shows', align: 'right', hideOnPhone: true, sortValue: (list) => list.noShows, cell: (list) => formatNumber(list.noShows) },
    { id: 'closes', header: 'Closes', hideOnPhone: true, sortValue: (list) => list.closesAt, cell: (list) => formatDateTime(list.closesAt) },
    { id: 'state', header: 'State', cell: (list) => (list.open ? <StatusChip tone="accent" label="Open" /> : <StatusChip label="Closed" />) },
  ]
  return (
    <DataTable
      label="Guest lists of the event"
      rows={detail.lists}
      columns={columns}
      getRowId={(list) => list.id}
      empty={{ title: 'No guest lists for this event', description: 'Lists appear here once they are opened for the night.' }}
    />
  )
}

function Vip({ detail }: { detail: EventDetailView }) {
  const { linkTo } = useUnit()
  const floor = linkTo('vip', { event: detail.event.id })
  const columns: DataTableColumn<VipReservationView>[] = [
    { id: 'code', header: 'Reservation', sortValue: (entry) => entry.code, cell: (entry) => <span className="font-medium text-foreground">{`${entry.hostName}, ${entry.code}`}</span> },
    { id: 'table', header: 'Table', sortValue: (entry) => entry.tableLabel, cell: (entry) => `${entry.tableLabel} · ${entry.areaName}` },
    { id: 'party', header: 'Party', align: 'right', hideOnPhone: true, sortValue: (entry) => entry.partySize, cell: (entry) => formatNumber(entry.partySize) },
    { id: 'package', header: 'Package', hideOnPhone: true, sortValue: (entry) => entry.package.name, cell: (entry) => entry.package.name },
    { id: 'status', header: 'Status', sortValue: (entry) => entry.status, cell: (entry) => <StatusChip tone={VIP_STATUS[entry.status].tone} label={VIP_STATUS[entry.status].label} /> },
  ]
  return (
    <div className="space-y-2">
      <DataTable
        label="VIP reservations of the event"
        rows={detail.vip}
        columns={columns}
        getRowId={(entry) => entry.id}
        empty={{ title: 'No VIP tables are reserved', description: 'Reservations for this night appear here.' }}
      />
      {floor ? (
        <Link to={floor} className="inline-flex text-sm font-medium text-primary hover:underline max-md:min-h-11 max-md:items-center">
          Open the VIP floor of this night
        </Link>
      ) : null}
    </div>
  )
}

function Promoters({ detail }: { detail: EventDetailView }) {
  const columns: DataTableColumn<EventPromoterView>[] = [
    { id: 'name', header: 'Promoter', sortValue: (promoter) => promoter.name, cell: (promoter) => <span className="font-medium text-foreground">{promoter.name}</span> },
    { id: 'registered', header: 'Registered', align: 'right', sortValue: (promoter) => promoter.registered, cell: (promoter) => `${formatNumber(promoter.registered)} of ${formatNumber(promoter.capacity)}` },
    { id: 'arrived', header: 'Checked in', align: 'right', sortValue: (promoter) => promoter.arrived, cell: (promoter) => formatNumber(promoter.arrived) },
    { id: 'no-shows', header: 'No-shows', align: 'right', hideOnPhone: true, sortValue: (promoter) => promoter.noShows, cell: (promoter) => formatNumber(promoter.noShows) },
    { id: 'guests', header: 'Guests in', align: 'right', hideOnPhone: true, sortValue: (promoter) => promoter.guests, cell: (promoter) => formatNumber(promoter.guests) },
    {
      id: 'commission',
      header: 'Commission (estimate)',
      align: 'right',
      sortValue: (promoter) => promoter.estimatedCommission,
      cell: (promoter) => formatMoney(promoter.estimatedCommission),
      definition: define('Guests the promoter’s lists brought through the door, plus-ones included, times the promoter’s rate per arrival.', 'Guest lists and promoter agreements recorded here', detail.calculatedAt, 'An estimate, never a payable amount: payouts belong to accounting.'),
    },
  ]
  return (
    <DataTable
      label="Promoters of the event"
      rows={detail.promoters}
      columns={columns}
      getRowId={(promoter) => promoter.id}
      empty={{ title: 'No promoter works this night', description: 'Promoters assigned to the event appear here with their lists.' }}
    />
  )
}

interface BudgetRow {
  id: string
  label: string
  budget: number
  actual: number
}

function Budget({ detail }: { detail: EventDetailView }) {
  const { figures } = detail
  const rows: BudgetRow[] = figures.costs.lines.map((line) => ({ id: line.category, label: line.category, budget: line.budget, actual: line.actual }))
  const columns: DataTableColumn<BudgetRow>[] = [
    { id: 'category', header: 'Cost', sortValue: (row) => row.label, cell: (row) => <span className="font-medium text-foreground">{row.label}</span> },
    { id: 'budget', header: 'Budget', align: 'right', sortValue: (row) => row.budget, cell: (row) => wholeMoney(row.budget) },
    { id: 'actual', header: 'Actual', align: 'right', sortValue: (row) => row.actual, cell: (row) => (figures.started ? wholeMoney(row.actual) : NO_VALUE) },
    {
      id: 'variance',
      header: 'Against budget',
      align: 'right',
      sortValue: (row) => row.actual - row.budget,
      cell: (row) => {
        if (!figures.finished) return <span className="text-muted-foreground">{figures.started ? 'Night still running' : 'Not started'}</span>
        const over = row.budget > 0 ? (row.actual - row.budget) / row.budget : 0
        const text = signedMoney(Math.round(row.actual - row.budget))
        return over >= 0.05 ? <StatusChip tone="warn" label={`${text} · over budget`} /> : <span className="text-muted-foreground">{text}</span>
      },
      definition: define('Actual cost of the line less its budget. Flagged from 5% over budget.', 'Event budget as entered', detail.calculatedAt, 'Lines are complete once the night is over and the invoices are entered.'),
    },
  ]
  return (
    <div className="space-y-4">
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <KpiCard label="Event budget" value={wholeMoney(figures.costs.budget)} definition={define('Every cost line budgeted for the event.', 'Event budget as entered', detail.calculatedAt, 'Artists, production, security, marketing and event staff.')} />
        <KpiCard
          label="Event costs"
          value={figures.started ? wholeMoney(figures.costs.actual) : undefined}
          empty={{ title: 'Nothing spent yet' }}
          target={figures.costs.budget > 0 && figures.started ? { label: `Budget ${wholeMoney(figures.costs.budget)}`, progress: figures.costs.actual / figures.costs.budget } : undefined}
          definition={define('The cost lines entered for the event so far.', 'Event budget as entered', detail.calculatedAt, 'Lines are complete once the invoices are entered.')}
        />
        <KpiCard label="Beverage cost" value={wholeMoney(figures.bar.beverageCost)} estimate definition={define('The pour cost of what the bars sold on the business date, from the drink recipes and current supplier prices.', 'POS import, drink recipes and supplier prices', detail.calculatedAt, 'Spillage and comps are not in it.')} />
        <KpiCard
          label="Promoter commission"
          value={formatMoney(figures.costs.commissions)}
          estimate
          definition={define('Guest-list arrivals brought by promoters, plus-ones included, times each promoter’s rate per arrival.', 'Guest lists and promoter agreements recorded here', detail.calculatedAt, 'An estimate, never a payable amount.')}
        />
      </div>
      <DataTable label="Event budget against actual" rows={rows} columns={columns} getRowId={(row) => row.id} empty={{ title: 'No budget for this event', description: 'Budget lines appear here once the event is planned.' }} />
    </div>
  )
}

function Review({ detail }: { detail: EventDetailView }) {
  const { linkTo, sees } = useUnit()
  const { figures, event } = detail
  if (!figures.finished) {
    return <EmptyState title="The review opens once the night is over" description={`${event.name} closes at ${formatTime(event.endsAt)} on ${formatDate(new Date(event.endsAt))}. Attendance, revenue per guest, stock and staffing are reviewed the morning after.`} />
  }
  const money = sees('financial')
  const allocation = detail.stock ? linkTo('inventory', { tab: 'allocation', allocation: event.id }) : null
  const facts: { label: string; value: ReactNode }[] = [
    { label: 'Attendance against expected', value: `${formatNumber(figures.attendance)} of ${formatNumber(event.expectedAttendance)} (${formatPercent(figures.attendance / Math.max(1, event.expectedAttendance))})` },
    { label: 'Capacity used', value: formatPercent(figures.attendance / Math.max(1, event.capacity)) },
    { label: 'Ticket scan-through', value: percentOrDash(figures.tickets.sold > 0 ? figures.tickets.scanned / figures.tickets.sold : null) },
    { label: 'Guest-list no-shows', value: `${formatNumber(figures.guestList.noShows)} of ${formatNumber(figures.guestList.registered)}` },
    { label: 'VIP no-shows', value: `${formatNumber(figures.vip.noShows)} of ${formatNumber(figures.vip.reserved)}` },
    { label: 'Staffing', value: `${countOf(detail.staffing.people, 'person', 'people')}, ${formatNumber(Math.round(detail.staffing.hours))} hours` },
  ]
  return (
    <div className="space-y-6">
      {money ? (
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          <KpiCard label="Contribution" value={signedMoney(Math.round(figures.contribution))} estimate definition={define('Revenue less event costs, the beverage cost of what the bars sold and the promoter commission of the arrivals.', MONEY, detail.calculatedAt, ESTIMATE)} />
          <KpiCard label="Revenue per guest" value={figures.revenuePerAttendee === null ? undefined : formatMoney(figures.revenuePerAttendee)} empty={{ title: 'No guests recorded' }} definition={define('Revenue divided by the guests through the door.', MONEY, detail.calculatedAt, 'Guests are scans, guest-list arrivals and VIP parties, never tickets sold.')} />
          <KpiCard label="Cost per guest" value={figures.costPerAttendee === null ? undefined : formatMoney(figures.costPerAttendee)} empty={{ title: 'No guests recorded' }} estimate definition={define('Event costs, beverage cost and commissions divided by the guests through the door.', MONEY, detail.calculatedAt, ESTIMATE)} />
          <KpiCard
            label="Break-even guests"
            value={figures.breakEvenAttendance === null ? undefined : formatNumber(figures.breakEvenAttendance)}
            empty={{ title: 'Not enough data' }}
            estimate
            definition={define('Every cost of the night divided by the revenue per guest it reached: the guests it needed to cover its costs.', MONEY, detail.calculatedAt, ESTIMATE)}
          />
        </div>
      ) : null}

      <div className="grid gap-4 xl:grid-cols-2">
        <Panel title="How the night went">
          <Facts facts={facts} />
        </Panel>

        <Panel
          title="Stock reconciliation"
          description="Stock handed to the bars for the night and counted back at close"
          aside={
            allocation ? (
              <Link to={allocation} className="text-sm font-medium text-primary hover:underline">
                Open the allocation
              </Link>
            ) : undefined
          }
        >
          {detail.stock ? (
            <div className="space-y-2" data-slot="event-stock">
              {detail.stock.status === 'not reconciled' ? (
                <StatusChip tone="warn" label="Event stock is not reconciled" />
              ) : detail.stock.status === 'reconciled' ? (
                <StatusChip tone="good" label={`Reconciled ${detail.stock.reconciledAt ? formatDateTime(detail.stock.reconciledAt) : ''}`.trim()} />
              ) : (
                <StatusChip tone="accent" label="Handed out" />
              )}
              <p className="text-sm text-muted-foreground">
                {detail.stock.status === 'not reconciled'
                  ? `${countOf(detail.stock.lines, 'line')} were handed to the bars and never counted back, so what the night used is not known.`
                  : `${countOf(detail.stock.lines, 'line')} handed to the bars.`}
              </p>
            </div>
          ) : (
            <EmptyState size="sm" title="No stock was allocated" description="Nights older than a month are not kept with their allocation." />
          )}
        </Panel>

        {money ? (
          <Panel title="Against similar nights" description={`${event.name} on the other dates kept`}>
            {detail.similar ? (
              <Facts
                facts={[
                  { label: 'Nights compared', value: String(detail.similar.events) },
                  { label: 'Average attendance', value: `${formatNumber(Math.round(detail.similar.attendance))} (this night ${formatNumber(figures.attendance)})` },
                  { label: 'Revenue per guest', value: `${detail.similar.revenuePerAttendee === null ? NO_VALUE : formatMoney(detail.similar.revenuePerAttendee)} (this night ${figures.revenuePerAttendee === null ? NO_VALUE : formatMoney(figures.revenuePerAttendee)})` },
                  { label: 'Average contribution', value: `${signedMoney(Math.round(detail.similar.contribution))} (this night ${signedMoney(Math.round(figures.contribution))})` },
                ]}
              />
            ) : (
              <EmptyState size="sm" title="Nothing to compare with" description="No other night of this series is over yet." />
            )}
          </Panel>
        ) : null}

        {sees('security-incident') ? <IncidentsOfNight eventId={event.id} /> : null}
      </div>
    </div>
  )
}

/** The incidents logged during the night. Only for roles that may see security incidents. */
function IncidentsOfNight({ eventId }: { eventId: string }) {
  const { unitId, linkTo } = useUnit()
  const incidents = useQuery({ queryKey: ['unit', unitId, 'incidents', true], queryFn: () => listIncidents(unitId, { includeRestricted: true }) })
  const rows = (incidents.data ?? []).filter((incident) => incident.eventId === eventId)
  const security = linkTo('security')
  return (
    <Panel
      title="Incidents of the night"
      status={statusOf(incidents) ?? (rows.length === 0 ? 'empty' : undefined)}
      error={loadError('The incidents', incidents)}
      empty={{ title: 'No incident was logged', description: 'Incidents the door and security teams logged during the night appear here.' }}
    >
      <ul className="divide-y divide-border">
        {rows.map((incident) => (
          <li key={incident.id} className="flex items-start justify-between gap-3 py-2">
            <span className="min-w-0">
              {security ? (
                <Link to={`${security}?tab=incidents&incident=${encodeURIComponent(incident.id)}`} className="block truncate text-base font-medium text-foreground hover:underline">
                  {incident.title}
                </Link>
              ) : (
                <span className="block truncate text-base font-medium text-foreground">{incident.title}</span>
              )}
              <span className="block text-sm text-muted-foreground">{[incident.category, incident.zone, formatTime(incident.reportedAt)].filter(Boolean).join(' · ')}</span>
            </span>
            <StatusChip tone={incident.severity === 'high' ? 'bad' : incident.severity === 'medium' ? 'warn' : 'neutral'} label={incident.severity === 'high' ? 'High' : incident.severity === 'medium' ? 'Medium' : 'Low'} />
          </li>
        ))}
      </ul>
    </Panel>
  )
}
