import { useQuery } from '@tanstack/react-query'
import { format } from 'date-fns'
import { ArrowRight } from 'lucide-react'
import { Link } from 'react-router'

import { unitHref } from '@/core/access'
import { amountChange, demoNow, formatDate, formatDayMonth, formatMoney, formatNumber, formatPercent, formatTime, shareChange } from '@/core/format'
import { ExceptionList, KpiCard, PageHeader, StatusChip } from '@/design/patterns'
import { getHotelToday, getTradingDay } from '@/data/repositories'
import { BarList, ImportChip, ImportFreshness, Panel, countOf, define, loadError, statusOf, useUnit, useUnitAttention, wholeMoney } from '@/modules/shared'

import { ROOM_STATUS, TASK_STATUS } from '../lib/labels'

const SOURCE = 'PMS import: reservations and guest bills'

/**
 * Hotel Today (spec 8.4): occupancy, ADR and RevPAR for tonight, arrivals,
 * departures and guests in the house, rooms by status, how far housekeeping
 * is, what needs attention, and the outlets with their sales of today. A block
 * whose screen the reader may not open is absent.
 */
export function Today() {
  const { unitId, unitName, labelOf, linkTo, sees, access, pack } = useUnit()
  const today = useQuery({ queryKey: ['unit', unitId, 'hotel-today'], queryFn: () => getHotelToday(unitId) })
  const { query: attention, items: findings } = useUnitAttention()
  const view = today.data
  const money = sees('financial')
  const roomsHref = linkTo('rooms')
  const housekeepingHref = linkTo('housekeeping')
  const frontDeskHref = linkTo('front-desk')
  const outlets = access.outletsOf(unitId)
  const kpi = { status: statusOf(today), error: loadError('The figures of today', today) }
  const nameOf = (id: string, fallback: string) => pack.metrics.find((metric) => metric.id === id)?.label ?? fallback
  const meaningOf = (id: string, fallback: string) => pack.metrics.find((metric) => metric.id === id)?.definition ?? fallback
  const comparison = 'vs last night'
  const tonight = 'Tonight, from what is on the books: guests in the house who stay and arrivals still expected. A no-show or a walk-in changes it.'
  const cleaned = view ? view.housekeeping.done + view.housekeeping.inspected : 0

  return (
    <div data-slot="hotel-today" className="space-y-6">
      <PageHeader title={labelOf('', 'Today')} context={`${unitName} · ${format(view?.date ?? demoNow(), 'EEEE')} ${formatDate(view?.date ?? demoNow())}`} meta={<ImportChip unitId={unitId} />} />

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
        <KpiCard
          label={nameOf('occupancy', 'Occupancy')}
          value={view ? formatPercent(view.tonight.occupancy) : undefined}
          change={view ? shareChange(view.tonight.occupancy, view.lastNight.occupancy, comparison, 'up') : undefined}
          {...kpi}
          definition={define(meaningOf('occupancy', 'Rooms sold as a share of the rooms available.'), SOURCE, view?.calculatedAt, tonight)}
          footer={view ? <p className="text-sm text-muted-foreground">{`${view.tonight.roomsSold} of ${view.tonight.available} rooms sold for tonight`}</p> : undefined}
        />
        {money ? (
          <KpiCard
            label={nameOf('adr', 'ADR')}
            value={view ? formatMoney(view.tonight.adr) : undefined}
            change={view && view.lastNight.adr > 0 ? amountChange(view.tonight.adr, view.lastNight.adr, comparison) : undefined}
            {...kpi}
            definition={define(meaningOf('adr', 'Room revenue divided by the rooms sold.'), SOURCE, view?.calculatedAt, tonight)}
            footer={view ? <p className="text-sm text-muted-foreground">{`${wholeMoney(view.tonight.roomRevenue)} room revenue on the books`}</p> : undefined}
          />
        ) : null}
        {money ? (
          <KpiCard
            label={nameOf('revpar', 'RevPAR')}
            value={view ? formatMoney(view.tonight.revpar) : undefined}
            change={view && view.lastNight.revpar > 0 ? amountChange(view.tonight.revpar, view.lastNight.revpar, comparison) : undefined}
            {...kpi}
            definition={define(meaningOf('revpar', 'Room revenue divided by the rooms available.'), SOURCE, view?.calculatedAt, tonight)}
            footer={view ? <p className="text-sm text-muted-foreground">{`Last night ${formatMoney(view.lastNight.revpar)}`}</p> : undefined}
          />
        ) : null}
        <KpiCard
          label="Arrivals"
          value={view ? formatNumber(view.arrivals.expected + view.arrivals.arrived) : undefined}
          {...kpi}
          definition={define('Reservations that arrive today and are not cancelled: those already checked in and those still expected.', SOURCE, view?.calculatedAt, 'Every booking channel. A walk-in counts once it is checked in.')}
          footer={view ? <p className="text-sm text-muted-foreground">{`${view.arrivals.arrived} checked in · ${view.arrivals.expected} still expected`}</p> : undefined}
        />
        <KpiCard
          label="Departures"
          value={view ? formatNumber(view.departures.due + view.departures.departed) : undefined}
          {...kpi}
          definition={define('Stays that end today: guests who have checked out and guests still in the house who are due out.', SOURCE, view?.calculatedAt, 'A guest who extends the stay leaves this count.')}
          footer={view ? <p className="text-sm text-muted-foreground">{`${view.departures.departed} checked out · ${view.departures.due} still to leave`}</p> : undefined}
        />
        <KpiCard
          label="In-house guests"
          value={view ? formatNumber(view.inHouse.guests) : undefined}
          {...kpi}
          definition={define('Guests checked in and not yet checked out, adults and children.', SOURCE, view?.calculatedAt, 'As of now. Arrivals of today count once they are checked in.')}
          footer={view ? <p className="text-sm text-muted-foreground">{`in ${countOf(view.inHouse.rooms, 'room')}`}</p> : undefined}
        />
      </div>

      <div className="grid gap-4 xl:grid-cols-3">
        <Panel
          title="Rooms by status"
          description={view ? `${countOf(view.tonight.available, 'room')} can be sold tonight` : undefined}
          status={statusOf(today)}
          error={loadError('The rooms', today)}
          aside={
            roomsHref ? (
              <Link to={roomsHref} className="text-sm font-medium text-primary hover:underline">
                Open rooms
              </Link>
            ) : undefined
          }
        >
          <BarList
            label="Rooms by status"
            rows={(view?.roomsByStatus ?? []).map((row) => ({ id: row.status, label: ROOM_STATUS[row.status].label, value: row.count, note: ROOM_STATUS[row.status].hint }))}
            format={(value) => formatNumber(value)}
            max={view?.roomsByStatus.reduce((total, row) => total + row.count, 0)}
          />
        </Panel>

        <Panel
          title="Housekeeping progress"
          description={view ? `${cleaned} of ${countOf(view.housekeeping.total, 'room')} cleaned today` : undefined}
          status={statusOf(today) ?? (view?.housekeeping.total === 0 ? 'empty' : undefined)}
          empty={{ title: 'No rooms to clean today', description: 'Rooms appear here once the day has its cleaning list.' }}
          error={loadError('Housekeeping', today)}
          aside={
            housekeepingHref ? (
              <Link to={housekeepingHref} className="text-sm font-medium text-primary hover:underline">
                Open housekeeping
              </Link>
            ) : undefined
          }
        >
          <div className="space-y-3">
            <BarList
              label="Rooms to clean today by status"
              rows={
                view
                  ? [
                      { id: 'pending', label: TASK_STATUS.pending.label, value: view.housekeeping.pending },
                      { id: 'in-progress', label: TASK_STATUS['in-progress'].label, value: view.housekeeping.inProgress },
                      { id: 'done', label: TASK_STATUS.done.label, value: view.housekeeping.done },
                      { id: 'inspected', label: TASK_STATUS.inspected.label, value: view.housekeeping.inspected },
                    ]
                  : []
              }
              format={(value) => formatNumber(value)}
              max={view?.housekeeping.total}
            />
            {view && view.housekeeping.priority > 0 ? <StatusChip tone="warn" label={`${countOf(view.housekeeping.priority, 'room')} to clean before an arrival of today`} /> : null}
          </div>
        </Panel>

        <Panel title="Needs attention" description="Findings, incidents and faults that are open" flush>
          <ExceptionList
            label="What needs attention"
            items={findings}
            status={statusOf(attention)}
            error={loadError('The list', attention)}
            empty={{ title: 'Nothing needs attention', description: 'Rooms out of order, consumption above standard, overdue maintenance and incidents of the last day appear here.' }}
          />
        </Panel>

        {outlets.length > 0 ? (
          <Panel title="Outlets" description="Food and drink are sold by the outlets, each in its own application. Sales of today so far." className="xl:col-span-3">
            <ul className="grid gap-3 md:grid-cols-2">
              {outlets.map((outlet) => (
                <li key={outlet.id} className="min-w-0">
                  <OutletCard unitId={outlet.id} name={outlet.name} href={access.canOpenUnitPath(outlet.id, '') ? unitHref(outlet.id, '') : null} showSales={money} />
                </li>
              ))}
            </ul>
          </Panel>
        ) : null}
      </div>

      {frontDeskHref && view && view.arrivals.expected + view.departures.due > 0 ? (
        <p className="text-sm text-muted-foreground">
          {`${countOf(view.arrivals.expected, 'arrival')} and ${countOf(view.departures.due, 'departure')} are still open at the front desk. `}
          <Link to={frontDeskHref} className="font-medium text-primary hover:underline">
            Open the front desk
          </Link>
        </p>
      ) : null}
    </div>
  )
}

/** One outlet: what it has sold today, read from its own sales import, and the way into its application. */
function OutletCard({ unitId, name, href, showSales }: { unitId: string; name: string; href: string | null; showSales: boolean }) {
  const day = useQuery({ queryKey: ['unit', unitId, 'trading-day'], queryFn: () => getTradingDay(unitId), enabled: showSales })
  const view = day.data
  const change = view && view.comparableSoFar.revenue > 0 ? (view.today.revenue - view.comparableSoFar.revenue) / view.comparableSoFar.revenue : null
  return (
    <div data-slot="outlet-card" className="flex h-full flex-col gap-3 rounded-md border border-border bg-surface p-4">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <p className="min-w-0 truncate text-base font-semibold text-foreground">{name}</p>
        {showSales ? <ImportFreshness source={view?.import} /> : null}
      </div>
      {showSales ? (
        day.isPending ? (
          <p className="text-sm text-muted-foreground">Loading the sales of today…</p>
        ) : day.isError ? (
          <p className="text-sm text-muted-foreground">The sales of today could not be loaded.</p>
        ) : view ? (
          <div>
            <p className="text-2xl font-semibold text-foreground" data-slot="outlet-sales">
              {wholeMoney(view.today.revenue)}
            </p>
            <p className="text-sm text-muted-foreground">
              {`${countOf(view.today.transactions, 'transaction')} · imported up to ${formatTime(view.importedThrough)}`}
              {change === null ? '' : ` · ${change >= 0 ? '+' : ''}${formatPercent(change)} on ${format(view.comparableDate, 'EEEE')} ${formatDayMonth(view.comparableDate)} by this hour`}
            </p>
          </div>
        ) : (
          <p className="text-sm text-muted-foreground">No sales are imported for this outlet.</p>
        )
      ) : null}
      {href ? (
        <Link to={href} className="mt-auto inline-flex items-center gap-1 text-sm font-medium text-primary hover:underline max-md:min-h-11">
          Open {name}
          <ArrowRight aria-hidden className="size-4" />
        </Link>
      ) : null}
    </div>
  )
}
