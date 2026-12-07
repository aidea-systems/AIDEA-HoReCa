import { useQuery } from '@tanstack/react-query'
import { format } from 'date-fns'
import { Link } from 'react-router'

import { demoNow, formatAge, formatDate, formatDayMonth, formatNumber, formatPercent, formatTime } from '@/core/format'
import { EmptyState, ExceptionList, FreshnessChip, KpiCard, PageHeader, StatusChip } from '@/design/patterns'
import { Button } from '@/design/ui/button'
import { getTonight, listIncidents, type TonightView } from '@/data/repositories'
import { BarList, ColumnChart, ImportChip, ImportFreshness, Panel, countOf, define, loadError, statusOf, useUnit, useUnitAttention, wholeMoney } from '@/modules/shared'

import { EVENT_STATUS, LIST_TYPE } from '../lib/labels'

const DOOR = 'Door check-ins recorded here, ticket scans from the ticketing import, VIP arrivals recorded here'
const TICKETS = 'Ticketing import'
const BUSINESS_DAY = 'The business day runs 18:00 to 06:00: hours after midnight count for the night they belong to.'

/**
 * Tonight (spec 8.7): the night of the current business day as it happens.
 * Attendance against capacity, guest-list arrivals against registrations,
 * ticket sales and entry scans as separate figures, VIP arrivals, the bar
 * stock forecast, incidents for those who may see them, and what needs
 * attention. Every imported figure carries its freshness.
 */
export function Tonight() {
  const { unitId, unitName, labelOf, linkTo, sees } = useUnit()
  const tonight = useQuery({ queryKey: ['unit', unitId, 'tonight'], queryFn: () => getTonight(unitId) })
  const { query: attention, items: findings } = useUnitAttention()
  const view = tonight.data
  const event = view?.event ?? null
  const now = demoNow()
  const kpi = { status: statusOf(tonight), error: loadError('The figures of tonight', tonight) }
  const ticketsChip = view ? <FreshnessChip source={TICKETS} updatedAt={view.tickets.importedAt} now={now} status={view.tickets.importedAt ? undefined : 'empty'} /> : undefined
  const guestListsHref = linkTo('guest-lists')
  const eventsHref = linkTo('events')
  const eventHref = event ? linkTo(`events/${event.id}`) : null

  return (
    <div data-slot="nightclub-tonight" className="space-y-6">
      <PageHeader
        title={labelOf('', 'Tonight')}
        context={view ? (event ? `${unitName} · ${event.name} · ${format(event.businessDate, 'EEEE')} ${formatDate(event.businessDate)}` : `${unitName} · nothing on tonight`) : unitName}
        loading={tonight.isPending}
        meta={
          <>
            {event ? <StatusChip tone={EVENT_STATUS[event.status].tone} label={EVENT_STATUS[event.status].label} /> : null}
            <ImportChip unitId={unitId} />
          </>
        }
        primaryAction={
          eventHref ? (
            <Button asChild variant="outline" className="max-md:h-11">
              <Link to={eventHref}>Open the event</Link>
            </Button>
          ) : undefined
        }
      />

      {view && !event ? (
        <Panel title="No event tonight">
          <EmptyState
            title="Nothing is on tonight"
            description={`The venue opens for events from Thursday to Saturday. ${BUSINESS_DAY}`}
            action={
              eventsHref ? (
                <Button asChild variant="outline" className="max-md:h-11">
                  <Link to={eventsHref}>Open the calendar</Link>
                </Button>
              ) : undefined
            }
          />
        </Panel>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          <KpiCard
            label="Attendance"
            value={view ? formatNumber(view.attendance) : undefined}
            target={view && view.capacity > 0 ? { label: `Capacity ${formatNumber(view.capacity)}`, progress: view.attendance / view.capacity } : undefined}
            {...kpi}
            definition={define('Guests through the door so far: tickets scanned at the entrance, guest-list arrivals with their plus-ones, and VIP parties that arrived.', DOOR, view?.calculatedAt, `Tonight only. ${BUSINESS_DAY} Tickets sold but not scanned are not counted.`)}
            footer={ticketsChip}
          />
          <KpiCard
            label="Guest-list arrivals"
            value={view ? `${formatNumber(view.guestList.checkedIn)} of ${formatNumber(view.guestList.registered)}` : undefined}
            target={view && view.guestList.registered > 0 ? { label: `${formatPercent(view.guestList.progress)} of the names on the lists`, progress: view.guestList.progress } : undefined}
            {...kpi}
            definition={define('Names on tonight’s guest lists that were checked in at the door, against the names registered. Cancelled names are left out.', 'Guest lists and door check-ins recorded here', view?.calculatedAt, 'Plus-ones are counted in attendance, not here.')}
            footer={view ? <p className="text-sm text-muted-foreground">{`${formatNumber(view.guestList.guests)} guests with their plus-ones`}</p> : undefined}
          />
          <KpiCard
            label="Tickets sold"
            value={view ? formatNumber(view.tickets.sold) : undefined}
            {...kpi}
            definition={define('Tickets the provider has sold for tonight, every tier and channel. Selling a ticket is not admission: entry scans are a separate figure.', TICKETS, view?.tickets.importedAt, 'As of the last ticketing import.')}
            footer={ticketsChip}
          />
          <KpiCard
            label="Entry scans"
            value={view ? formatNumber(view.tickets.scanned) : undefined}
            {...kpi}
            definition={define('Tickets scanned at the entrance tonight. A scan is a ticket holder through the door; it is never inferred from sales.', TICKETS, view?.tickets.importedAt, 'As of the last ticketing import.')}
            footer={ticketsChip}
          />
          <KpiCard
            label="VIP arrivals"
            value={view ? `${formatNumber(view.vip.arrived)} of ${formatNumber(view.vip.reserved)}` : undefined}
            {...kpi}
            definition={define('VIP reservations of tonight whose party has arrived, against the reservations that are not cancelled.', 'VIP reservations recorded here', view?.calculatedAt, `${countOf(view?.vip.tables ?? 0, 'table')} on the VIP floor.`)}
          />
          {sees('financial') ? (
            <KpiCard
              label="Bar sales"
              value={view?.bar ? wholeMoney(view.bar.revenue) : undefined}
              {...kpi}
              empty={{ title: 'No bar sales are imported here' }}
              definition={define('What the bars have sold on tonight’s business date, net of VAT, as the POS import has delivered it so far.', 'POS import', view?.bar?.import?.updatedAt, BUSINESS_DAY)}
              footer={view?.bar ? <ImportFreshness source={view.bar.import} /> : undefined}
            />
          ) : null}
        </div>
      )}

      <div className="grid gap-4 xl:grid-cols-3">
        {event ? (
          <Panel
            title="Arrivals by hour"
            description="Guests through the door in each hour of the night"
            className="xl:col-span-2"
            status={statusOf(tonight)}
            error={loadError('The arrivals', tonight)}
            aside={ticketsChip}
          >
            <ColumnChart
              label="Arrivals by hour of the night"
              data={(view?.byHour ?? []).map((row) => ({ key: String(row.hour), label: `${String(row.hour).padStart(2, '0')}:00`, value: row.tickets, compare: row.lists }))}
              valueLabel="Ticket scans"
              compareLabel="Guest-list arrivals"
              format={(value) => formatNumber(value)}
            />
          </Panel>
        ) : null}

        <Panel title="Needs attention" description="Findings, incidents and faults that are open" flush>
          <ExceptionList
            label="What needs attention"
            items={findings}
            status={statusOf(attention)}
            error={loadError('The list', attention)}
            empty={{ title: 'Nothing needs attention', description: 'Stock forecast to run out, event stock not reconciled, promoters with many no-shows and incidents appear here.' }}
          />
        </Panel>

        {event ? (
          <Panel
            title="Guest lists tonight"
            description={view ? `${formatNumber(view.guestList.checkedIn)} of ${countOf(view.guestList.registered, 'name')} checked in` : undefined}
            status={statusOf(tonight) ?? (view?.lists.length === 0 ? 'empty' : undefined)}
            empty={{ title: 'No guest lists tonight', description: 'Lists appear here once they are opened for the night.' }}
            error={loadError('The guest lists', tonight)}
            aside={
              guestListsHref ? (
                <Link to={guestListsHref} className="text-sm font-medium text-primary hover:underline">
                  Open guest lists
                </Link>
              ) : undefined
            }
          >
            <BarList
              label="Guest-list arrivals by list"
              rows={(view?.lists ?? []).map((list) => ({ id: list.id, label: list.name, value: list.checkedIn, note: `${list.checkedIn} of ${list.registered} arrived · ${list.promoterName ?? LIST_TYPE[list.type]}` }))}
              format={(value) => formatNumber(value)}
              max={Math.max(1, ...(view?.lists ?? []).map((list) => list.registered))}
            />
          </Panel>
        ) : null}

        <StockForecast stock={view?.stock ?? null} query={tonight} />

        {event && sees('security-incident') ? <IncidentsTonight unitId={unitId} eventId={event.id} /> : null}
      </div>
    </div>
  )
}

/** The bar stock the coming events are forecast to pour, shortest first. An estimate. */
function StockForecast({ stock, query }: { stock: TonightView['stock']; query: { isPending: boolean; isError: boolean; refetch: () => unknown } }) {
  const { linkTo } = useUnit()
  const inventory = linkTo('inventory', { tab: 'alerts' })
  const until = stock ? (stock.tonight ? 'tonight' : `${format(stock.until, 'EEEE')} ${formatDayMonth(stock.until)}`) : ''
  return (
    <Panel
      title="Bar stock forecast"
      description={stock ? `Stock on hand against the forecast pours up to ${until}` : undefined}
      status={statusOf(query) ?? (!stock || stock.rows.length === 0 ? 'empty' : undefined)}
      empty={{ title: 'Every product covers the coming events', description: 'Products forecast to run short of the pours up to Saturday appear here.' }}
      error={loadError('The stock forecast', query)}
      aside={
        inventory ? (
          <Link to={inventory} className="text-sm font-medium text-primary hover:underline">
            Open stock alerts
          </Link>
        ) : undefined
      }
    >
      {stock ? (
        <div className="space-y-3">
          <ul data-slot="stock-forecast" className="divide-y divide-border">
            {stock.rows.map((row) => (
              <li key={row.itemId} className="flex items-start justify-between gap-3 py-2">
                <span className="min-w-0">
                  <span className="block truncate text-base font-medium text-foreground">{row.name}</span>
                  <span className="block text-sm text-muted-foreground">{`${formatNumber(row.onHand)} ${row.unit} on hand, about ${formatNumber(Math.ceil(row.need))} ${row.unit} needed`}</span>
                </span>
                {row.cover < 1 ? <StatusChip tone="bad" label={stock.tonight ? 'Runs out tonight' : 'Runs out before Saturday'} /> : <StatusChip tone="warn" label="Tight" />}
              </li>
            ))}
          </ul>
          <p className="text-sm text-muted-foreground">{`Estimate. Use per guest of the nights already served, times the guests expected at ${stock.horizon}.`}</p>
        </div>
      ) : null}
    </Panel>
  )
}

/** Incidents of tonight's event. Only for roles that may see security incidents. */
function IncidentsTonight({ unitId, eventId }: { unitId: string; eventId: string }) {
  const { linkTo } = useUnit()
  const incidents = useQuery({ queryKey: ['unit', unitId, 'incidents', true], queryFn: () => listIncidents(unitId, { includeRestricted: true }) })
  const rows = (incidents.data ?? []).filter((incident) => incident.eventId === eventId)
  const security = linkTo('security')
  const now = demoNow()
  return (
    <Panel
      title="Incidents tonight"
      description={incidents.data ? countOf(rows.length, 'incident') : undefined}
      flush
      aside={
        security ? (
          <Link to={security} className="text-sm font-medium text-primary hover:underline">
            Open security
          </Link>
        ) : undefined
      }
    >
      <ExceptionList
        label="Incidents of tonight"
        items={rows.map((incident) => ({
          id: incident.id,
          severity: incident.severity === 'high' ? 'critical' : incident.severity === 'medium' ? 'warning' : 'info',
          sentence: incident.title,
          location: [incident.category, incident.zone].filter(Boolean).join(' · '),
          age: `${formatTime(incident.reportedAt)} · ${formatAge(incident.reportedAt, now)}`,
          href: security ? `${security}?tab=incidents&incident=${encodeURIComponent(incident.id)}` : undefined,
        }))}
        status={statusOf(incidents)}
        error={loadError('The incidents', incidents)}
        empty={{ title: 'No incident tonight', description: 'Incidents logged by the door and security teams appear here.' }}
      />
    </Panel>
  )
}
