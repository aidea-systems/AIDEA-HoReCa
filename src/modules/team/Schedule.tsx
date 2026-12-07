import { useQuery } from '@tanstack/react-query'
import { addDays, startOfDay } from 'date-fns'
import { ChevronLeft, ChevronRight } from 'lucide-react'
import { useState } from 'react'

import type { TeamConfig } from '@/core/packs'
import { demoNow, formatDate, formatDayMonth, formatNumber, formatTime, weekStart } from '@/core/format'
import { KpiCard, PageHeader, RecordDrawer, SchedulerGrid, StatusChip, SummaryFacts, type SchedulerItem } from '@/design/patterns'
import { Button } from '@/design/ui/button'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/design/ui/select'
import { getSchedule } from '@/data/repositories'

import { BarList, Panel, countOf, define, loadError, statusOf, useUnit, wholeMoney } from '../shared'
import { SHIFT_STATUS, departmentOrder } from './labels'

const ALL = '__all'
const SOURCE = 'The schedule entered here'

/**
 * The weekly schedule (spec 8.3) on the shared SchedulerGrid: employees by
 * days, Monday first. Departments, stations and whether shifts belong to
 * events come from the pack.
 */
export function Schedule({ config }: { config: TeamConfig }) {
  const { unitId, unitName, labelOf, sees } = useUnit()
  const now = demoNow()
  const [week, setWeek] = useState(() => weekStart(now))
  const [department, setDepartment] = useState(ALL)
  const [station, setStation] = useState(ALL)
  const [shiftId, setShiftId] = useState<string | null>(null)
  const schedule = useQuery({ queryKey: ['unit', unitId, 'schedule', week.getTime()], queryFn: () => getSchedule(unitId, week) })
  const view = schedule.data

  const order = departmentOrder(config, (view?.employees ?? []).map((employee) => employee.department))
  // Two departments may work the same station (security and floor staff on the main floor): each is offered once.
  const stations = [...new Set(config.departments.filter((entry) => department === ALL || entry.name === department).flatMap((entry) => entry.stations))]
  const shifts = (view?.shifts ?? []).filter((shift) => (department === ALL || shift.department === department) && (station === ALL || shift.station === station))
  const onShift = new Set(shifts.map((shift) => shift.employeeId))
  const employees = (view?.employees ?? [])
    .filter((employee) => (department === ALL || employee.department === department) && (station === ALL || onShift.has(employee.id)))
    .sort((a, b) => order.indexOf(a.department) - order.indexOf(b.department) || a.name.localeCompare(b.name))
  const weeks = view?.weeks ?? []
  const index = weeks.findIndex((monday) => monday.getTime() === week.getTime())
  const absent = (view?.shifts ?? []).filter((shift) => shift.status === 'absent').length
  const selected = view?.shifts.find((shift) => shift.id === shiftId)
  const current = week.getTime() === weekStart(now).getTime()

  // A shift fills the day it starts on: the grid's columns are days, the label carries the hours.
  const items: SchedulerItem[] = shifts.map((shift) => ({
    id: shift.id,
    resourceId: shift.employeeId,
    start: startOfDay(shift.start),
    end: addDays(startOfDay(shift.start), 1),
    label: `${formatTime(shift.start)}–${formatTime(shift.end)}${config.eventShifts && shift.event ? ` · ${shift.event.name}` : shift.station ? ` · ${shift.station}` : ''}`,
    statusLabel: SHIFT_STATUS[shift.status].label,
    tone: SHIFT_STATUS[shift.status].tone,
  }))

  return (
    <div data-slot="schedule" className="space-y-6">
      <PageHeader title={labelOf('team/schedule', 'Schedule')} context={`${unitName} · week of ${formatDate(week)}${current ? ' · this week' : ''}`} />

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <KpiCard
          label="Scheduled hours"
          value={view ? formatNumber(view.totalHours) : undefined}
          status={statusOf(schedule)}
          error={loadError('The schedule', schedule)}
          definition={define('Hours of all shifts that start in the week, Monday to Sunday. Absences are left out.', SOURCE, now, 'Planned, confirmed and worked shifts.')}
        />
        <KpiCard
          label="People on the schedule"
          value={view ? `${new Set(view.shifts.filter((shift) => shift.status !== 'absent').map((shift) => shift.employeeId)).size} of ${view.employees.length}` : undefined}
          status={statusOf(schedule)}
          error={loadError('The schedule', schedule)}
          definition={define('Employees with at least one shift in the week, out of everyone with an employee record at this unit.', SOURCE, now, 'All departments.')}
        />
        <KpiCard
          label="Absences"
          value={view ? countOf(absent, 'shift') : undefined}
          status={statusOf(schedule)}
          error={loadError('The schedule', schedule)}
          definition={define('Shifts of the week marked absent: the employee was scheduled and did not work the shift.', SOURCE, now, 'Shifts already past.')}
        />
        {sees('hr') ? (
          <KpiCard
            label="Labour cost"
            value={view ? wholeMoney(view.labourCost) : undefined}
            status={statusOf(schedule)}
            error={loadError('The schedule', schedule)}
            estimate
            definition={define('Scheduled hours of the week multiplied by the loaded hourly cost of each employee.', SOURCE, now, 'An estimate from the schedule. Payroll is kept outside this product.')}
          />
        ) : null}
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <Button variant="outline" size="icon" aria-label="Previous week" disabled={index <= 0} onClick={() => setWeek(weeks[index - 1])} className="max-md:size-11">
          <ChevronLeft aria-hidden />
        </Button>
        <Select value={String(week.getTime())} onValueChange={(value) => setWeek(new Date(Number(value)))} disabled={weeks.length === 0}>
          <SelectTrigger aria-label="Week" className="min-w-44 max-md:h-11">
            <SelectValue placeholder={`Week of ${formatDayMonth(week)}`} />
          </SelectTrigger>
          <SelectContent>
            {weeks.map((monday) => (
              <SelectItem key={monday.getTime()} value={String(monday.getTime())}>
                {formatDayMonth(monday)} to {formatDayMonth(addDays(monday, 6))}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        <Button variant="outline" size="icon" aria-label="Next week" disabled={index === -1 || index >= weeks.length - 1} onClick={() => setWeek(weeks[index + 1])} className="max-md:size-11">
          <ChevronRight aria-hidden />
        </Button>
        <Select
          value={department}
          onValueChange={(value) => {
            setDepartment(value)
            setStation(ALL)
          }}
        >
          <SelectTrigger aria-label="Department" className="min-w-40 max-md:h-11">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value={ALL}>Department: all</SelectItem>
            {order.map((name) => (
              <SelectItem key={name} value={name}>
                {name}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        {stations.length > 0 ? (
          <Select value={station} onValueChange={setStation}>
            <SelectTrigger aria-label="Station" className="min-w-36 max-md:h-11">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value={ALL}>Station: all</SelectItem>
              {stations.map((name) => (
                <SelectItem key={name} value={name}>
                  {name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        ) : null}
      </div>

      <SchedulerGrid
        label="Weekly schedule"
        resourceHeader="Employee"
        resources={employees.map((employee) => ({ id: employee.id, label: employee.name, sublabel: employee.jobTitle, group: employee.department }))}
        items={items}
        start={week}
        columns={7}
        step="day"
        now={now}
        legend={Object.values(SHIFT_STATUS)}
        selectedItemId={shiftId ?? undefined}
        onItemSelect={(item) => setShiftId(item.id)}
        status={statusOf(schedule)}
        error={loadError('The schedule', schedule)}
        empty={{ title: 'Nobody to schedule', description: department === ALL && station === ALL ? 'Employees appear here once they have a record at this unit.' : 'No one matches the department and station chosen.' }}
      />

      {view && view.byDepartment.length > 0 ? (
        <Panel title="Hours by department" description={`Week of ${formatDate(week)}`}>
          <BarList label="Scheduled hours by department" rows={view.byDepartment.map((entry) => ({ id: entry.department, label: entry.department, value: entry.hours, note: countOf(entry.people, 'person', 'people') }))} format={(value) => `${formatNumber(value)} h`} />
        </Panel>
      ) : null}

      <RecordDrawer
        open={selected !== undefined}
        onOpenChange={(next) => (next ? undefined : setShiftId(null))}
        title={selected?.employeeName ?? 'Shift'}
        subtitle={selected ? `${formatDate(selected.start)} · ${selected.department}` : undefined}
        chip={selected ? <StatusChip tone={SHIFT_STATUS[selected.status].tone} label={SHIFT_STATUS[selected.status].label} /> : undefined}
        summary={
          selected ? (
            <SummaryFacts
              facts={[
                { label: 'From', value: formatTime(selected.start) },
                { label: 'To', value: formatTime(selected.end) },
                { label: 'Hours', value: formatNumber(selected.hours, selected.hours % 1 ? 1 : 0) },
                { label: 'Station', value: selected.station ?? 'None' },
                ...(config.eventShifts && selected.event ? [{ label: 'For', value: selected.event.name }] : []),
              ]}
            />
          ) : undefined
        }
      />
    </div>
  )
}
