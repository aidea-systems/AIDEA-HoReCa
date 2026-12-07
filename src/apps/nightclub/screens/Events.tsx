import { useQuery } from '@tanstack/react-query'
import { addDays, addWeeks, format, startOfWeek } from 'date-fns'
import { Star } from 'lucide-react'
import { useState } from 'react'
import { useNavigate } from 'react-router'

import { demoNow, formatDate, formatDayMonth, formatNumber } from '@/core/format'
import { DataTable, FreshnessChip, PageHeader, SchedulerGrid, StatusChip, type DataTableColumn } from '@/design/patterns'
import { Label } from '@/design/ui/label'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/design/ui/select'
import { listEvents, type EventListItemView } from '@/data/repositories'
import { ModuleTabs, NO_VALUE, countOf, loadError, statusOf, useUnit, wholeMoney } from '@/modules/shared'

import { EVENT_STATUS } from '../lib/labels'

const CALENDAR_DAYS = 21
const WEEK = { weekStartsOn: 1 } as const
const DATE_PARAM = 'yyyy-MM-dd'
/** The kinds of night, in the order the calendar lists them. A kind not named here follows. */
const TYPE_ORDER = ['Headline night', 'House night', 'Student night', 'Special event']

/**
 * Events (spec 8.7, Nightclub PRD 5.3): the calendar of nights on the shared
 * SchedulerGrid and the list of events. Each night sits on its business date,
 * so a night that ends at 05:00 is one night. An event opens its own page.
 */
export function Events() {
  const { unitId, unitName, labelOf, linkTo, sees } = useUnit()
  const navigate = useNavigate()
  const events = useQuery({ queryKey: ['unit', unitId, 'events'], queryFn: () => listEvents(unitId) })
  const rows = events.data ?? []
  const today = demoNow()
  const thisWeek = startOfWeek(today, WEEK)
  const [from, setFrom] = useState(() => format(addWeeks(thisWeek, -1), DATE_PARAM))
  const open = (event: EventListItemView) => {
    const href = linkTo(`events/${event.id}`)
    if (href) void navigate(href)
  }

  // The weeks the calendar can start on: from the first event kept to the last.
  const first = rows.length > 0 ? startOfWeek(rows[0].businessDate, WEEK) : addWeeks(thisWeek, -8)
  const last = rows.length > 0 ? startOfWeek(rows[rows.length - 1].businessDate, WEEK) : addWeeks(thisWeek, 4)
  const starts: Date[] = []
  for (let week = first; week <= last; week = addWeeks(week, 1)) starts.push(week)
  const start = starts.find((week) => format(week, DATE_PARAM) === from) ?? addWeeks(thisWeek, -1)
  const end = addDays(start, CALENDAR_DAYS)
  const shown = rows.filter((event) => event.businessDate >= start && event.businessDate < end)
  const types = [...new Set(rows.map((event) => event.type))].sort((a, b) => rank(a) - rank(b) || a.localeCompare(b))
  const importedAt = rows.reduce<Date | undefined>((latest, event) => (event.tickets.importedAt && (!latest || event.tickets.importedAt > latest) ? event.tickets.importedAt : latest), undefined)

  const calendar = (
    <div className="space-y-3">
      <div className="flex flex-wrap items-end gap-3">
        <div className="grid gap-1.5">
          <Label htmlFor="calendar-from">Week from</Label>
          <Select value={format(start, DATE_PARAM)} onValueChange={setFrom}>
            <SelectTrigger id="calendar-from" className="min-w-48 max-md:h-11">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {starts.map((week) => (
                <SelectItem key={week.getTime()} value={format(week, DATE_PARAM)}>
                  {`Monday ${formatDate(week)}`}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        <p className="text-sm text-muted-foreground">{`${formatDayMonth(start)} to ${formatDayMonth(addDays(end, -1))} · ${countOf(shown.length, 'event')}. A night is shown on its business date: doors 20:00, close 05:00.`}</p>
      </div>
      <SchedulerGrid
        label={`Event calendar from ${formatDate(start)}: kinds of night by business date`}
        resourceHeader="Kind of night"
        resources={types.map((type) => ({ id: type, label: type }))}
        items={shown.map((event) => ({
          id: event.id,
          resourceId: event.type,
          start: event.businessDate,
          end: addDays(event.businessDate, 1),
          label: event.name,
          statusLabel: EVENT_STATUS[event.status].label,
          tone: EVENT_STATUS[event.status].tone,
          icon: event.special ? Star : undefined,
        }))}
        start={start}
        columns={CALENDAR_DAYS}
        step="day"
        now={today >= start && today < end ? today : undefined}
        legend={(['on sale', 'live', 'closed'] as const).map((status) => ({ label: EVENT_STATUS[status].label, tone: EVENT_STATUS[status].tone }))}
        onItemSelect={(item) => {
          const event = rows.find((entry) => entry.id === item.id)
          if (event) open(event)
        }}
        status={statusOf(events) ?? (types.length === 0 ? 'empty' : undefined)}
        error={loadError('The event calendar', events)}
        empty={{ title: 'No events are planned', description: 'Events appear on the calendar once they are planned.' }}
      />
    </div>
  )

  // Seven columns at most (spec 4.5): the date sits under the name and the column sorts by it.
  const columns: DataTableColumn<EventListItemView>[] = [
    {
      id: 'event',
      header: 'Event',
      sortValue: (event) => event.businessDate,
      cell: (event) => (
        <span className="block min-w-0">
          <span className="block truncate font-medium text-foreground">{event.name}</span>
          <span className="block truncate text-sm text-muted-foreground">{[`${format(event.businessDate, 'EEE')} ${formatDate(event.businessDate)}`, event.type, event.performers.join(', ')].filter(Boolean).join(' · ')}</span>
        </span>
      ),
    },
    { id: 'status', header: 'Status', sortValue: (event) => event.status, cell: (event) => <StatusChip tone={EVENT_STATUS[event.status].tone} label={EVENT_STATUS[event.status].label} /> },
    {
      id: 'attendance',
      header: 'Attendance',
      align: 'right',
      sortValue: (event) => event.attendance,
      cell: (event) => (event.status === 'live' || event.status === 'closed' || event.status === 'reviewed' ? `${formatNumber(event.attendance)} of ${formatNumber(event.capacity)}` : NO_VALUE),
    },
    { id: 'sold', header: 'Tickets sold', align: 'right', hideOnPhone: true, sortValue: (event) => event.tickets.sold, cell: (event) => formatNumber(event.tickets.sold) },
    { id: 'scanned', header: 'Entry scans', align: 'right', hideOnPhone: true, sortValue: (event) => event.tickets.scanned, cell: (event) => formatNumber(event.tickets.scanned) },
    { id: 'lists', header: 'Guest list', align: 'right', hideOnPhone: true, sortValue: (event) => event.guestList.arrived, cell: (event) => `${formatNumber(event.guestList.arrived)} of ${formatNumber(event.guestList.registered)}` },
    ...(sees('financial') ? [{ id: 'revenue', header: 'Revenue', align: 'right' as const, hideOnPhone: true, sortValue: (event: EventListItemView) => event.revenue, cell: (event: EventListItemView) => (event.revenue > 0 ? wholeMoney(event.revenue) : NO_VALUE) }] : []),
  ]

  const list = (
    <DataTable
      label="Events"
      rows={[...rows].reverse()}
      columns={columns}
      getRowId={(event) => event.id}
      searchText={(event) => `${format(event.businessDate, 'EEE')} ${formatDate(event.businessDate)} ${event.name} ${event.type} ${event.performers.join(' ')} ${event.promoters.map((promoter) => promoter.name).join(' ')}`}
      searchPlaceholder="Search events or dates"
      filters={[
        { id: 'status', label: 'Status', options: Object.entries(EVENT_STATUS).map(([value, entry]) => ({ value, label: entry.label })), matches: (event, value) => event.status === value },
        { id: 'type', label: 'Kind of night', options: types.map((type) => ({ value: type, label: type })), matches: (event, value) => event.type === value },
      ]}
      onRowClick={open}
      status={statusOf(events)}
      error={loadError('The events', events)}
      empty={{ title: 'No events are planned', description: 'Events appear here once they are planned.' }}
    />
  )

  return (
    <div data-slot="nightclub-events" className="space-y-6">
      <PageHeader
        title={labelOf('events', 'Events')}
        context={`${unitName} · ${countOf(rows.length, 'event')} from eight weeks back to four weeks ahead`}
        meta={<FreshnessChip source="Ticketing import" updatedAt={importedAt} now={today} status={events.isPending ? 'loading' : importedAt ? undefined : 'empty'} />}
      />
      <ModuleTabs
        label="Event views"
        tabs={[
          { id: 'calendar', label: 'Calendar', content: calendar },
          { id: 'list', label: 'List', count: rows.length, content: list },
        ]}
      />
      <p className="text-sm text-muted-foreground">Ticket sales and entry scans are separate figures: a ticket sold is not a guest through the door. Attendance counts scans, guest-list arrivals and VIP parties.</p>
    </div>
  )
}

const rank = (type: string) => {
  const index = TYPE_ORDER.indexOf(type)
  return index === -1 ? TYPE_ORDER.length : index
}
