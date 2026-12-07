import { useQuery } from '@tanstack/react-query'
import { Link } from 'react-router'

import type { FinanceConfig } from '@/core/packs'
import { formatDate, formatMoney } from '@/core/format'
import { DataTable, StatusChip, type DataTableColumn } from '@/design/patterns'
import { listEventResults, type EventResultView } from '@/data/repositories'

import { NO_VALUE, define, loadError, signedMoney, statusOf, useUnit, wholeMoney } from '../shared'

const SOURCE = 'Bar sales and ticket sales as imported; event costs as entered; beverage cost from recipes; commissions from guest-list arrivals'
const ESTIMATE = 'An estimate for management, not an accounting result. Costs shared across the month (rent, salaried staff) are not spread over the events.'

/**
 * Event profitability (spec 8.3, configured by a pack that runs events): what
 * each night came to against its own costs. Each event leads to
 * its page where the pack has one and the reader may open it.
 */
export function EventProfitability({ config }: { config: NonNullable<FinanceConfig['eventProfitability']> }) {
  const { unitId, access } = useUnit()
  const results = useQuery({ queryKey: ['unit', unitId, 'event-results'], queryFn: () => listEventResults(unitId) })
  const at = results.dataUpdatedAt ? new Date(results.dataUpdatedAt) : undefined
  const hrefOf = (event: EventResultView) => (config.eventPath ? access.hrefFor({ kind: 'unit', path: `${config.eventPath}/${event.id}` }, unitId) : null)

  // Seven columns at most (spec 4.5): the date sits under the name and the column sorts by it.
  const columns: DataTableColumn<EventResultView>[] = [
    {
      id: 'event',
      header: 'Event',
      sortValue: (event) => event.date,
      cell: (event) => {
        const href = hrefOf(event)
        return (
          <span className="block min-w-0">
            {href ? (
              <Link to={href} className="block truncate font-medium text-foreground hover:underline">
                {event.name}
              </Link>
            ) : (
              <span className="block truncate font-medium text-foreground">{event.name}</span>
            )}
            <span className="block truncate text-sm text-muted-foreground">{formatDate(event.date)}</span>
          </span>
        )
      },
    },
    { id: 'attendance', header: 'Guests', align: 'right', hideOnPhone: true, sortValue: (event) => event.attendance, cell: (event) => event.attendance.toLocaleString('en-GB') },
    {
      id: 'revenue',
      header: 'Revenue',
      align: 'right',
      sortValue: (event) => event.revenue,
      cell: (event) => wholeMoney(event.revenue),
      definition: define('Bar sales of the business date and ticket revenue of the event, net of VAT, as imported.', SOURCE, at, 'A night that ends at 05:00 counts on the date it began.'),
    },
    {
      id: 'costs',
      header: 'Event costs',
      align: 'right',
      hideOnPhone: true,
      sortValue: (event) => event.eventCosts,
      cell: (event) => {
        const over = event.eventBudget > 0 ? (event.eventCosts - event.eventBudget) / event.eventBudget : 0
        return over >= 0.05 ? <StatusChip tone="warn" label={`${wholeMoney(event.eventCosts)} · over budget`} /> : wholeMoney(event.eventCosts)
      },
      definition: define('The cost lines entered for the event: artists, production, security, marketing and event staff. Flagged from 5% over their budget.', SOURCE, at, ESTIMATE),
    },
    {
      id: 'contribution',
      header: 'Contribution',
      align: 'right',
      sortValue: (event) => event.contribution,
      cell: (event) => <span className={event.contribution < 0 ? 'font-medium text-bad' : 'font-medium text-foreground'}>{signedMoney(Math.round(event.contribution))}</span>,
      definition: define('Revenue less event costs, the beverage cost of what the bars sold and the promoter commission the arrivals earn.', SOURCE, at, ESTIMATE),
    },
    {
      id: 'per-guest',
      header: 'Revenue per guest',
      align: 'right',
      hideOnPhone: true,
      sortValue: (event) => event.revenuePerAttendee,
      cell: (event) => (event.revenuePerAttendee === null ? NO_VALUE : formatMoney(event.revenuePerAttendee)),
      definition: define('Revenue divided by the guests through the door: tickets scanned, guest-list arrivals with their plus-ones and VIP parties.', SOURCE, at, 'Ticket sales are not attendance: only scans count.'),
    },
    {
      id: 'break-even',
      header: 'Break-even guests',
      align: 'right',
      hideOnPhone: true,
      sortValue: (event) => event.breakEvenAttendance,
      cell: (event) => (event.breakEvenAttendance === null ? NO_VALUE : event.breakEvenAttendance.toLocaleString('en-GB')),
      definition: define('Every cost of the night divided by the revenue per guest it reached: the guests it needed to cover its costs.', SOURCE, at, ESTIMATE),
    },
  ]

  return (
    <div data-slot="event-profitability" className="space-y-2">
      <h2 className="text-base font-semibold text-foreground">{config.label}</h2>
      <DataTable
        label={config.label}
        rows={results.data ?? []}
        columns={columns}
        getRowId={(event) => event.id}
        status={statusOf(results)}
        error={loadError(`The ${config.label.toLowerCase()}`, results)}
        empty={{ title: 'No event is over yet', description: 'An event appears here with its result the morning after it closes.' }}
      />
      <p className="text-sm text-muted-foreground">{ESTIMATE}</p>
    </div>
  )
}
