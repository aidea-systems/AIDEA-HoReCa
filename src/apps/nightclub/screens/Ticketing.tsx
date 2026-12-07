import { useQuery } from '@tanstack/react-query'
import { format } from 'date-fns'
import { useSearchParams } from 'react-router'

import { demoNow, formatDate, formatDayMonth, formatMoney, formatNumber, formatPercent } from '@/core/format'
import { DataTable, FreshnessChip, KpiCard, PageHeader, StatusChip, type DataTableColumn } from '@/design/patterns'
import { getEventTicketing, listTicketedEvents, type TicketTierView, type TicketedEventView } from '@/data/repositories'
import { BarList, ColumnChart, NO_VALUE, Panel, countOf, define, loadError, percentOrDash, statusOf, statusOfAll, useParamsUpdate, useUnit, wholeMoney } from '@/modules/shared'

import { EventSelect } from '../components/EventSelect'
import { chooseEvent, nightOf } from '../lib/events'
import { EVENT_STATUS } from '../lib/labels'

const SOURCE = 'Ticketing import'
const SEPARATE = 'Ticket sales and entry scans are separate figures: a ticket sold is not a guest through the door.'

/**
 * Ticketing (spec 8.7, Nightclub PRD 12): ticket sales and entry scans of one
 * event, as the ticketing provider delivers them, by tier, channel, sale date
 * and hour of the night; and every ticketed event side by side. Sales and
 * scans are never merged. Every figure is imported and carries its freshness.
 */
export function Ticketing() {
  const { unitId, unitName, labelOf, sees } = useUnit()
  const ticketed = useQuery({ queryKey: ['unit', unitId, 'ticketed-events'], queryFn: () => listTicketedEvents(unitId) })
  const [params] = useSearchParams()
  const updateParams = useParamsUpdate()
  const rows = ticketed.data ?? []
  const now = demoNow()
  const event = chooseEvent(
    rows.map((row) => row.event),
    params.get('event'),
    now,
  )
  const eventId = event?.id
  const detail = useQuery({
    queryKey: ['event', eventId, 'ticketing'],
    queryFn: () => (eventId ? getEventTicketing(eventId) : Promise.reject(new Error('No event'))),
    enabled: Boolean(eventId),
  })
  const view = detail.data
  const financial = sees('financial')
  const status = statusOfAll(ticketed, ...(eventId ? [detail] : []))
  const failed = loadError('The ticket data', ticketed, detail)
  const kpi = { status, error: failed }
  const chip = view ? <FreshnessChip source={SOURCE} updatedAt={view.importedAt} now={now} /> : undefined
  const finished = event ? event.endsAt <= now : false
  const latestImport = rows.reduce<Date | undefined>((latest, row) => (!latest || row.importedAt > latest ? row.importedAt : latest), undefined)

  const tierColumns: DataTableColumn<TicketTierView>[] = [
    { id: 'tier', header: 'Tier', sortValue: (tier) => tier.name, cell: (tier) => <span className="font-medium text-foreground">{tier.name}</span> },
    { id: 'price', header: 'Price', align: 'right', sortValue: (tier) => tier.price, cell: (tier) => formatMoney(tier.price) },
    { id: 'sold', header: 'Sold', align: 'right', sortValue: (tier) => tier.sold, cell: (tier) => `${formatNumber(tier.sold)} of ${formatNumber(tier.allocation)}` },
    { id: 'scanned', header: 'Scanned', align: 'right', sortValue: (tier) => tier.scanned, cell: (tier) => formatNumber(tier.scanned) },
    { id: 'through', header: 'Scan-through', align: 'right', hideOnPhone: true, sortValue: (tier) => (tier.sold > 0 ? tier.scanned / tier.sold : null), cell: (tier) => percentOrDash(tier.sold > 0 ? tier.scanned / tier.sold : null) },
    ...(financial ? [{ id: 'revenue', header: 'Revenue', align: 'right' as const, hideOnPhone: true, sortValue: (tier: TicketTierView) => tier.revenue, cell: (tier: TicketTierView) => wholeMoney(tier.revenue) }] : []),
  ]

  const eventColumns: DataTableColumn<TicketedEventView>[] = [
    {
      id: 'event',
      header: 'Event',
      sortValue: (row) => row.event.businessDate,
      cell: (row) => (
        <span className="block min-w-0">
          <span className="block truncate font-medium text-foreground">{row.event.name}</span>
          <span className="block text-sm text-muted-foreground">{`${format(row.event.businessDate, 'EEE')} ${formatDate(row.event.businessDate)}`}</span>
        </span>
      ),
    },
    { id: 'status', header: 'Status', hideOnPhone: true, sortValue: (row) => row.event.status, cell: (row) => <StatusChip tone={EVENT_STATUS[row.event.status].tone} label={EVENT_STATUS[row.event.status].label} /> },
    { id: 'sold', header: 'Tickets sold', align: 'right', sortValue: (row) => row.sold, cell: (row) => `${formatNumber(row.sold)} of ${formatNumber(row.allocation)}` },
    { id: 'scanned', header: 'Entry scans', align: 'right', sortValue: (row) => row.scanned, cell: (row) => (row.event.doorsAt <= now ? formatNumber(row.scanned) : NO_VALUE) },
    { id: 'through', header: 'Scan-through', align: 'right', hideOnPhone: true, sortValue: (row) => (row.sold > 0 ? row.scanned / row.sold : null), cell: (row) => (row.event.doorsAt <= now ? percentOrDash(row.sold > 0 ? row.scanned / row.sold : null) : NO_VALUE) },
    ...(financial ? [{ id: 'revenue', header: 'Revenue', align: 'right' as const, hideOnPhone: true, sortValue: (row: TicketedEventView) => row.revenue, cell: (row: TicketedEventView) => wholeMoney(row.revenue) }] : []),
  ]

  return (
    <div data-slot="nightclub-ticketing" className="space-y-6">
      <PageHeader
        title={labelOf('ticketing', 'Ticketing')}
        context={event ? `${unitName} · ${nightOf(event)}` : unitName}
        loading={ticketed.isPending}
        meta={<FreshnessChip source={SOURCE} updatedAt={latestImport} now={now} status={ticketed.isPending ? 'loading' : latestImport ? undefined : 'empty'} />}
      />

      {ticketed.isSuccess && rows.length === 0 ? (
        <Panel title="Ticket sales" status="empty" empty={{ title: 'No ticket data is imported', description: 'Sales and scans appear here once the ticketing provider delivers them.' }}>
          {null}
        </Panel>
      ) : (
        <>
          <EventSelect events={rows.map((row) => row.event)} value={eventId} onChange={(value) => updateParams({ event: value })} />

          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
            <KpiCard
              label="Tickets sold"
              value={view ? formatNumber(view.sold) : undefined}
              target={view && view.allocation > 0 ? { label: `Allocation ${formatNumber(view.allocation)}`, progress: view.sold / view.allocation } : undefined}
              {...kpi}
              definition={define('Tickets the provider sold for the event, every tier and channel.', SOURCE, view?.importedAt, `As of the last ticketing import. ${SEPARATE}`)}
              footer={chip}
            />
            <KpiCard
              label="Entry scans"
              value={view ? formatNumber(view.scanned) : undefined}
              {...kpi}
              definition={define('Tickets scanned at the entrance. A scan is a ticket holder through the door; it is never inferred from sales.', SOURCE, view?.importedAt, `As of the last ticketing import. ${SEPARATE}`)}
              footer={chip}
            />
            <KpiCard
              label="Scan-through"
              value={view ? percentOrDash(view.scanThrough) : undefined}
              {...kpi}
              definition={define('Entry scans as a share of tickets sold.', SOURCE, view?.importedAt, 'Before the doors open the figure is zero; it grows through the night.')}
              footer={chip}
            />
            <KpiCard
              label="Ticket no-shows"
              value={view ? (view.noShowRate === null ? NO_VALUE : formatPercent(view.noShowRate)) : undefined}
              {...kpi}
              definition={define('Tickets sold and never scanned, as a share of tickets sold.', SOURCE, view?.importedAt, 'Counted once the night is over. Until then the figure is a dash.')}
              footer={
                view ? (
                  <div className="space-y-1">
                    <p className="text-sm text-muted-foreground">{finished ? `${countOf(Math.max(0, view.sold - view.scanned), 'ticket')} not scanned` : 'Known when the night is over'}</p>
                    {chip}
                  </div>
                ) : undefined
              }
            />
            {financial ? (
              <KpiCard
                label="Ticket revenue"
                value={view ? wholeMoney(view.revenue) : undefined}
                {...kpi}
                definition={define('Tickets sold times the price of their tier, as the provider reports it.', SOURCE, view?.importedAt, 'Provider fees and refunds are not in the import.')}
                footer={chip}
              />
            ) : null}
          </div>

          <div className="grid gap-4 xl:grid-cols-2">
            <Panel title="Sales by sale date" description="Tickets sold on each day before the event" status={status ?? (view && view.velocity.length === 0 ? 'empty' : undefined)} error={failed} empty={{ title: 'No ticket sold yet' }} aside={chip}>
              <ColumnChart label="Tickets sold by sale date" data={(view?.velocity ?? []).map((day) => ({ key: String(day.day.getTime()), label: formatDayMonth(day.day), value: day.sold }))} valueLabel="Tickets sold" format={(value) => formatNumber(value)} />
            </Panel>
            <Panel title="Entry scans by hour" description="Ticket holders through the door in each hour of the night" status={status ?? (view && view.scanned === 0 ? 'empty' : undefined)} error={failed} empty={{ title: 'No ticket scanned yet', description: 'Scans arrive with the ticketing import once the doors open.' }} aside={chip}>
              <ColumnChart label="Entry scans by hour of the night" data={(view?.scansByHour ?? []).map((row, index) => ({ key: `${index}-${row.hour}`, label: `${String(row.hour).padStart(2, '0')}:00`, value: row.scans }))} valueLabel="Entry scans" format={(value) => formatNumber(value)} />
            </Panel>
            <Panel title="Sales by channel" description="Where the tickets were sold" status={status ?? (view && view.channels.length === 0 ? 'empty' : undefined)} error={failed} empty={{ title: 'No ticket sold yet' }} aside={chip}>
              <BarList
                label="Tickets sold by channel"
                rows={(view?.channels ?? []).map((channel) => ({ id: channel.channel, label: channel.channel, value: channel.sold, note: financial ? wholeMoney(channel.revenue) : undefined }))}
                format={(value) => formatNumber(value)}
              />
            </Panel>
            <Panel title="Tiers" description="Each ticket tier: sold against its allocation, and scanned" flush status={status} error={failed}>
              <DataTable label="Ticket tiers" rows={view?.tiers ?? []} columns={tierColumns} getRowId={(tier) => tier.id} status={status} error={failed} empty={{ title: 'No ticket tiers for this event' }} />
            </Panel>
          </div>

          <DataTable
            label="Ticketed events"
            rows={[...rows].reverse()}
            columns={eventColumns}
            getRowId={(row) => row.event.id}
            searchText={(row) => `${row.event.name} ${row.event.type}`}
            searchPlaceholder="Search events"
            onRowClick={(row) => updateParams({ event: row.event.id })}
            selectedRowId={eventId}
            status={statusOf(ticketed)}
            error={loadError('The ticketed events', ticketed)}
            empty={{ title: 'No ticketed events' }}
          />
          <p className="text-sm text-muted-foreground">{SEPARATE} Payments, refunds and payouts stay with the ticketing provider.</p>
        </>
      )}
    </div>
  )
}
