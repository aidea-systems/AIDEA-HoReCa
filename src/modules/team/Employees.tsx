import { useQuery } from '@tanstack/react-query'

import type { TeamConfig } from '@/core/packs'
import { demoNow, formatDate, formatDayMonth, formatMoney, formatNumber, formatTime } from '@/core/format'
import { DataTable, KpiCard, PageHeader, RecordDrawer, SummaryFacts, type DataTableColumn } from '@/design/patterns'
import { listEmployees, type EmployeeView } from '@/data/repositories'

import { NO_VALUE, countOf, define, loadError, statusOf, useRecordParam, useUnit, wholeMoney } from '../shared'
import { EMPLOYMENT, departmentOrder } from './labels'

const SOURCE = 'Employee records and the schedule entered here'

const shiftText = (shift: EmployeeView['nextShift']) => (shift ? `${formatDayMonth(shift.start)}, ${formatTime(shift.start)} to ${formatTime(shift.end)}${shift.station ? ` · ${shift.station}` : ''}` : NO_VALUE)

/** The employee directory (spec 8.3). Departments and their order come from the pack. */
export function Employees({ config }: { config: TeamConfig }) {
  const { unitId, unitName, labelOf } = useUnit()
  const [recordId, setRecord] = useRecordParam()
  const employees = useQuery({ queryKey: ['unit', unitId, 'employees'], queryFn: () => listEmployees(unitId) })
  const order = departmentOrder(config, (employees.data ?? []).map((employee) => employee.department))
  const rows = [...(employees.data ?? [])].sort((a, b) => order.indexOf(a.department) - order.indexOf(b.department) || a.name.localeCompare(b.name))
  const now = demoNow()
  const hours = rows.reduce((total, employee) => total + employee.hoursThisWeek, 0)
  const cost = rows.reduce((total, employee) => total + employee.hoursThisWeek * employee.hourlyCost, 0)
  const open = rows.find((employee) => employee.id === recordId)

  const columns: DataTableColumn<EmployeeView>[] = [
    {
      id: 'employee',
      header: 'Employee',
      sortValue: (employee) => employee.name,
      cell: (employee) => (
        <span className="block min-w-0">
          <span className="block truncate font-medium text-foreground">{employee.name}</span>
          <span className="block truncate text-sm text-muted-foreground">{employee.jobTitle}</span>
        </span>
      ),
    },
    { id: 'department', header: 'Department', sortValue: (employee) => order.indexOf(employee.department), cell: (employee) => employee.department },
    { id: 'employment', header: 'Employment', hideOnPhone: true, sortValue: (employee) => EMPLOYMENT[employee.employment], cell: (employee) => EMPLOYMENT[employee.employment] },
    { id: 'hours', header: 'Hours this week', align: 'right', hideOnPhone: true, sortValue: (employee) => employee.hoursThisWeek, cell: (employee) => formatNumber(employee.hoursThisWeek, employee.hoursThisWeek % 1 ? 1 : 0) },
    { id: 'next', header: 'Next shift', hideOnPhone: true, sortValue: (employee) => employee.nextShift?.start, cell: (employee) => <span className="text-muted-foreground">{shiftText(employee.nextShift)}</span> },
    { id: 'started', header: 'With us since', hideOnPhone: true, sortValue: (employee) => employee.startedAt, cell: (employee) => formatDate(employee.startedAt) },
  ]

  return (
    <div data-slot="employees" className="space-y-6">
      <PageHeader title={labelOf('team', 'Employees')} context={unitName} />

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <KpiCard label="Employees" value={employees.data ? formatNumber(rows.length) : undefined} status={statusOf(employees)} error={loadError('The employees', employees)} definition={define('Everyone with an employee record at this unit, whatever the kind of employment.', SOURCE, now, `${countOf(order.length, 'department')}.`)} />
        <KpiCard
          label="Full time"
          value={employees.data ? formatNumber(rows.filter((employee) => employee.employment === 'full-time').length) : undefined}
          status={statusOf(employees)}
          error={loadError('The employees', employees)}
          definition={define('Employees on a full-time contract.', SOURCE, now, 'Part-time, seasonal and external staff are not counted.')}
        />
        <KpiCard
          label="Hours this week"
          value={employees.data ? formatNumber(hours) : undefined}
          status={statusOf(employees)}
          error={loadError('The schedule', employees)}
          definition={define('Hours scheduled or worked from Monday to Sunday of the current week. Absences are left out.', SOURCE, now, 'All shifts of the week, also the ones still to come.')}
        />
        <KpiCard
          label="Labour cost this week"
          value={employees.data ? wholeMoney(cost) : undefined}
          status={statusOf(employees)}
          error={loadError('The schedule', employees)}
          estimate
          definition={define('Hours of the week multiplied by the loaded hourly cost of each employee.', SOURCE, now, 'An estimate from the schedule. Payroll is kept outside this product.')}
        />
      </div>

      <DataTable
        label="Employees"
        rows={rows}
        columns={columns}
        getRowId={(employee) => employee.id}
        searchText={(employee) => `${employee.name} ${employee.jobTitle} ${employee.department}`}
        searchPlaceholder="Search employees"
        filters={[
          { id: 'department', label: 'Department', options: order.map((department) => ({ value: department, label: department })), matches: (employee, value) => employee.department === value },
          { id: 'employment', label: 'Employment', options: Object.entries(EMPLOYMENT).map(([value, label]) => ({ value, label })), matches: (employee, value) => employee.employment === value },
        ]}
        pageSize={12}
        onRowClick={(employee) => setRecord(employee.id)}
        selectedRowId={recordId ?? undefined}
        status={statusOf(employees)}
        error={loadError('The employees', employees)}
        empty={{ title: 'No employees yet', description: 'People appear here once they have an employee record at this unit.' }}
      />

      <RecordDrawer
        open={recordId !== null}
        onOpenChange={(next) => (next ? undefined : setRecord(null))}
        title={open?.name ?? 'Employee'}
        subtitle={open ? `${open.jobTitle} · ${open.department}` : undefined}
        status={employees.isPending ? 'loading' : open ? 'ready' : 'empty'}
        empty={{ title: 'Employee not found', description: 'The record may belong to another unit, or the demo data was reset.' }}
        summary={
          open ? (
            <SummaryFacts
              facts={[
                { label: 'Department', value: open.department },
                { label: 'Employment', value: EMPLOYMENT[open.employment] },
                { label: 'With us since', value: formatDate(open.startedAt) },
                { label: 'Loaded cost per hour', value: formatMoney(open.hourlyCost) },
                { label: 'Email', value: open.email },
                { label: 'Phone', value: open.phone },
                { label: 'Hours this week', value: `${formatNumber(open.hoursThisWeek, open.hoursThisWeek % 1 ? 1 : 0)} in ${countOf(open.shiftsThisWeek, 'shift')}` },
                { label: 'Next shift', value: shiftText(open.nextShift) },
              ]}
            />
          ) : undefined
        }
      />
    </div>
  )
}
