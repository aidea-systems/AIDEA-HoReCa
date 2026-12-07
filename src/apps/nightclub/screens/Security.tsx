import { useQuery } from '@tanstack/react-query'
import { addDays, format, isSameDay } from 'date-fns'
import { ShieldAlert } from 'lucide-react'
import { useState } from 'react'
import { Link } from 'react-router'

import { NIGHT_BUSINESS_DAY, businessDateOf, demoNow, formatDate, formatDayMonth, formatNumber } from '@/core/format'
import { DataTable, KpiCard, PageHeader, StatusChip, type DataTableColumn } from '@/design/patterns'
import { Button } from '@/design/ui/button'
import { listEvents, listIncidents, type EventListItemView, type IncidentView } from '@/data/repositories'
import { BarList, ColumnChart, ModuleTabs, NO_VALUE, Panel, countOf, define, loadError, statusOfAll, useUnit } from '@/modules/shared'
import { IncidentDialog, Incidents } from '@/modules/tasks/Incidents'

import { NIGHTCLUB_TASKS, VENUE_ZONES } from '../config'

const SOURCE = 'Incidents logged here by the door, security and floor teams'
/** The analysis looks back four weeks of business days. */
const WEEKS = 4
/** The hours of a night, in the order they happen: the business day runs 18:00 to 06:00. */
const NIGHT_HOURS = [18, 19, 20, 21, 22, 23, 0, 1, 2, 3, 4, 5]

interface NightRow {
  id: string
  date: Date
  event?: EventListItemView
  incidents: IncidentView[]
}

/**
 * Security and incidents (spec 8.7, Nightclub PRD 17): the incident log on the
 * shared Incidents list with the venue's zones, and an analysis by severity,
 * category, zone, hour of the night and night. Only roles that may see
 * security incidents reach this screen. Nights are business days, 18:00 to
 * 06:00: an incident at 02:00 belongs to the night before.
 */
export function Security() {
  const { unitId, unitName, labelOf, may, sees } = useUnit()
  const [reporting, setReporting] = useState(false)
  const includeRestricted = sees('security-incident')
  const incidents = useQuery({ queryKey: ['unit', unitId, 'incidents', includeRestricted], queryFn: () => listIncidents(unitId, { includeRestricted }) })
  const open = (incidents.data ?? []).filter((incident) => incident.status !== 'closed')
  const canReport = may('create', 'security') || may('edit', 'security')

  return (
    <div data-slot="nightclub-security" className="space-y-6">
      <PageHeader
        title={labelOf('security', 'Security and incidents')}
        context={`${unitName} · ${countOf(open.length, 'open incident')}`}
        loading={incidents.isPending}
        primaryAction={
          canReport ? (
            <Button onClick={() => setReporting(true)} className="max-md:h-11">
              <ShieldAlert aria-hidden />
              Report incident
            </Button>
          ) : undefined
        }
      />
      <ModuleTabs
        label="Security views"
        tabs={[
          { id: 'incidents', label: 'Incidents', count: open.length, content: <Incidents incidents={incidents} restricted={NIGHTCLUB_TASKS.restrictedCategories} /> },
          { id: 'analysis', label: 'Analysis', content: <Analysis incidents={incidents} /> },
        ]}
      />
      {canReport ? <IncidentDialog open={reporting} config={NIGHTCLUB_TASKS} zones={VENUE_ZONES} onOpenChange={setReporting} /> : null}
    </div>
  )
}

function Analysis({ incidents }: { incidents: { data?: IncidentView[]; isPending: boolean; isError: boolean; refetch: () => unknown } }) {
  const { unitId, linkTo } = useUnit()
  const events = useQuery({ queryKey: ['unit', unitId, 'events'], queryFn: () => listEvents(unitId) })
  const now = demoNow()
  const today = businessDateOf(now, NIGHT_BUSINESS_DAY)
  const since = addDays(today, -(WEEKS * 7 - 1))
  const nightOf = (incident: IncidentView) => businessDateOf(incident.reportedAt, NIGHT_BUSINESS_DAY)
  const rows = (incidents.data ?? []).filter((incident) => nightOf(incident) >= since)
  const high = rows.filter((incident) => incident.severity === 'high')
  const open = rows.filter((incident) => incident.status !== 'closed')
  const status = statusOfAll(incidents, events)
  const failed = loadError('The incident analysis', incidents, events)
  const kpi = { status, error: failed }
  const period = `The last ${WEEKS} weeks of business days, ${formatDayMonth(since)} to ${formatDayMonth(today)}. A business day runs 18:00 to 06:00.`

  // One row per night with incidents: the event of that business date when there was one.
  const byNight = new Map<number, NightRow>()
  for (const incident of rows) {
    const date = nightOf(incident)
    const row = byNight.get(date.getTime()) ?? { id: String(date.getTime()), date, event: (events.data ?? []).find((event) => (incident.eventId ? event.id === incident.eventId : isSameDay(event.businessDate, date))), incidents: [] }
    row.incidents.push(incident)
    byNight.set(date.getTime(), row)
  }
  const nights = [...byNight.values()].sort((a, b) => b.date.getTime() - a.date.getTime())
  const evenings = nights.filter((night) => night.event).length

  const count = (key: (incident: IncidentView) => string | undefined) => {
    const counts = new Map<string, number>()
    for (const incident of rows) {
      const value = key(incident)
      if (value) counts.set(value, (counts.get(value) ?? 0) + 1)
    }
    return [...counts].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])).map(([label, value]) => ({ id: label, label, value }))
  }
  const byCategory = count((incident) => incident.category)
  const byZone = count((incident) => incident.zone ?? 'Zone not recorded')
  const daytime = rows.filter((incident) => !NIGHT_HOURS.includes(incident.reportedAt.getHours())).length
  const byHour = NIGHT_HOURS.map((hour) => ({
    key: String(hour),
    label: `${String(hour).padStart(2, '0')}:00`,
    value: rows.filter((incident) => incident.reportedAt.getHours() === hour).length,
    compare: rows.filter((incident) => incident.reportedAt.getHours() === hour && incident.severity === 'high').length,
  }))

  const columns: DataTableColumn<NightRow>[] = [
    {
      id: 'night',
      header: 'Night',
      sortValue: (row) => row.date,
      cell: (row) => {
        const href = row.event ? linkTo(`events/${row.event.id}`) : null
        return (
          <span className="block min-w-0">
            {row.event && href ? (
              <Link to={href} onClick={(click) => click.stopPropagation()} className="block truncate font-medium text-primary hover:underline">
                {row.event.name}
              </Link>
            ) : (
              <span className="block truncate font-medium text-foreground">{row.event?.name ?? 'No event'}</span>
            )}
            <span className="block text-sm text-muted-foreground">{`${format(row.date, 'EEE')} ${formatDate(row.date)}`}</span>
          </span>
        )
      },
    },
    { id: 'incidents', header: 'Incidents', align: 'right', sortValue: (row) => row.incidents.length, cell: (row) => formatNumber(row.incidents.length) },
    { id: 'high', header: 'High severity', align: 'right', sortValue: (row) => row.incidents.filter((incident) => incident.severity === 'high').length, cell: (row) => formatNumber(row.incidents.filter((incident) => incident.severity === 'high').length) },
    {
      id: 'attendance',
      header: 'Per 1,000 guests',
      align: 'right',
      hideOnPhone: true,
      definition: define('Incidents of the night for every thousand guests through the door.', `${SOURCE}; attendance from door check-ins and ticket scans`, now, 'Nights with an event only.'),
      sortValue: (row) => (row.event && row.event.attendance > 0 ? row.incidents.length / row.event.attendance : null),
      cell: (row) => (row.event && row.event.attendance > 0 ? formatNumber((row.incidents.length / row.event.attendance) * 1000, 1) : NO_VALUE),
    },
    {
      id: 'open',
      header: 'Still open',
      hideOnPhone: true,
      sortValue: (row) => row.incidents.filter((incident) => incident.status !== 'closed').length,
      cell: (row) => {
        const left = row.incidents.filter((incident) => incident.status !== 'closed').length
        return left > 0 ? <StatusChip tone="warn" label={`${left} open`} /> : <StatusChip tone="good" label="All closed" />
      },
    },
  ]

  return (
    <div className="space-y-4">
      <p className="text-sm text-muted-foreground">{period}</p>
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <KpiCard label="Incidents" value={incidents.data ? formatNumber(rows.length) : undefined} {...kpi} definition={define('Incidents logged in the period, every category and severity.', SOURCE, now, period)} />
        <KpiCard label="High severity" value={incidents.data ? formatNumber(high.length) : undefined} {...kpi} definition={define('Incidents logged as high severity in the period.', SOURCE, now, period)} />
        <KpiCard
          label="Nights with an incident"
          value={incidents.data && events.data ? `${formatNumber(evenings)} of ${formatNumber((events.data ?? []).filter((event) => event.businessDate >= since && event.businessDate <= today && event.endsAt <= now).length)}` : undefined}
          {...kpi}
          definition={define('Event nights in the period with at least one incident, against the event nights that have finished.', SOURCE, now, `${period} Incidents outside an event night are left out of this figure.`)}
        />
        <KpiCard label="Still open" value={incidents.data ? formatNumber(open.length) : undefined} {...kpi} definition={define('Incidents of the period that are open or under review.', SOURCE, now, period)} />
      </div>

      <div className="grid gap-4 xl:grid-cols-2">
        <Panel title="By hour of the night" description="Incidents logged in each hour, doors to close" status={status ?? (rows.length === 0 ? 'empty' : undefined)} error={failed} empty={{ title: 'No incidents in the period' }}>
          <div className="space-y-2">
            <ColumnChart label="Incidents by hour of the night" data={byHour} valueLabel="All incidents" compareLabel="High severity" format={(value) => formatNumber(value)} />
            {daytime > 0 ? <p className="text-sm text-muted-foreground">{`${countOf(daytime, 'incident')} logged outside the night hours ${daytime === 1 ? 'is' : 'are'} not in the chart.`}</p> : null}
          </div>
        </Panel>
        <Panel title="By category" description="Incidents of the period by category" status={status ?? (rows.length === 0 ? 'empty' : undefined)} error={failed} empty={{ title: 'No incidents in the period' }}>
          <BarList label="Incidents by category" rows={byCategory} format={(value) => formatNumber(value)} />
        </Panel>
        <Panel title="By zone" description="Where in the venue incidents happened" status={status ?? (rows.length === 0 ? 'empty' : undefined)} error={failed} empty={{ title: 'No incidents in the period' }}>
          <BarList label="Incidents by zone" rows={byZone} format={(value) => formatNumber(value)} />
        </Panel>
        <Panel title="By severity" description="Incidents of the period by severity" status={status ?? (rows.length === 0 ? 'empty' : undefined)} error={failed} empty={{ title: 'No incidents in the period' }}>
          <BarList
            label="Incidents by severity"
            rows={(['high', 'medium', 'low'] as const).map((severity) => ({ id: severity, label: severity === 'high' ? 'High' : severity === 'medium' ? 'Medium' : 'Low', value: rows.filter((incident) => incident.severity === severity).length }))}
            format={(value) => formatNumber(value)}
          />
        </Panel>
      </div>

      <DataTable
        label="Incidents by night"
        rows={nights}
        columns={columns}
        getRowId={(row) => row.id}
        searchText={(row) => `${row.event?.name ?? ''} ${row.incidents.map((incident) => `${incident.title} ${incident.category}`).join(' ')}`}
        searchPlaceholder="Search nights"
        status={status}
        error={failed}
        empty={{ title: 'No incidents in the period', description: 'Nights with incidents appear here, the latest first.' }}
      />
    </div>
  )
}
