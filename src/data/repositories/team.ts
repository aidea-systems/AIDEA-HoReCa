import { addDays } from 'date-fns'

import { weekStart } from '@/core/format/dates'

import type { Shift } from '../types/shared'
import type { DemoWorld } from '../types/world'
import { read, round2, unitOf } from './runtime'

const HOUR = 3_600_000

/* ---------- Views ---------- */

export interface EmployeeView {
  id: string
  name: string
  department: string
  jobTitle: string
  employment: 'full-time' | 'part-time' | 'seasonal' | 'external'
  startedAt: Date
  email: string
  phone: string
  /** EUR per hour, loaded cost. */
  hourlyCost: number
  /** Scheduled or worked in the current week. */
  hoursThisWeek: number
  shiftsThisWeek: number
  nextShift?: { start: Date; end: Date; station?: string }
  /** The demo persona this employee is, if any. */
  userId?: string
}

export interface ShiftView {
  id: string
  employeeId: string
  employeeName: string
  department: string
  start: Date
  end: Date
  hours: number
  station?: string
  status: 'planned' | 'confirmed' | 'worked' | 'absent'
  /** The event the shift belongs to, where shifts follow events. */
  event?: { id: string; name: string }
}

export interface ScheduleView {
  weekStart: Date
  /** Everyone of the unit, with or without a shift this week. */
  employees: { id: string; name: string; department: string; jobTitle: string; userId?: string }[]
  shifts: ShiftView[]
  totalHours: number
  /** Scheduled hours at loaded cost, EUR. */
  labourCost: number
  byDepartment: { department: string; hours: number; people: number }[]
  /** The weeks the schedule holds, Mondays, oldest first. */
  weeks: Date[]
}

/* ---------- Helpers ---------- */

const hoursOf = (shift: Shift) => round2((shift.end.getTime() - shift.start.getTime()) / HOUR)
const shiftsOf = (world: DemoWorld, unitId: string) => world.shifts.filter((shift) => shift.unitId === unitId)

/* ---------- Reads ---------- */

/** The employee directory of a unit. Everything in it is staff data: ask only for a reader who may see it. */
export function listEmployees(unitId: string): Promise<EmployeeView[]> {
  return read((world, { asOf }) => {
    unitOf(world, unitId)
    const monday = weekStart(asOf)
    const sunday = addDays(monday, 7)
    const shifts = shiftsOf(world, unitId)
    return world.employees
      .filter((employee) => employee.unitId === unitId)
      .map((employee) => {
        const own = shifts.filter((shift) => shift.employeeId === employee.id)
        const week = own.filter((shift) => shift.start >= monday && shift.start < sunday && shift.status !== 'absent')
        const next = own.filter((shift) => shift.end > asOf && shift.status !== 'absent').sort((a, b) => a.start.getTime() - b.start.getTime())[0]
        return {
          id: employee.id,
          name: employee.name,
          department: employee.department,
          jobTitle: employee.jobTitle,
          employment: employee.employment,
          startedAt: employee.startedAt,
          email: employee.email,
          phone: employee.phone,
          hourlyCost: employee.hourlyCost,
          hoursThisWeek: round2(week.reduce((total, shift) => total + hoursOf(shift), 0)),
          shiftsThisWeek: week.length,
          nextShift: next ? { start: next.start, end: next.end, station: next.station } : undefined,
          userId: employee.userId,
        }
      })
      .sort((a, b) => a.department.localeCompare(b.department) || a.name.localeCompare(b.name))
  })
}

/** The schedule of one week (Monday to Sunday). Without a week: the current one. */
export function getSchedule(unitId: string, week?: Date): Promise<ScheduleView> {
  return read((world, { asOf }) => {
    unitOf(world, unitId)
    const monday = weekStart(week ?? asOf)
    const sunday = addDays(monday, 7)
    const employees = world.employees.filter((employee) => employee.unitId === unitId)
    const byId = new Map(employees.map((employee) => [employee.id, employee]))
    const events = new Map((world.nightclubs[unitId]?.events ?? []).map((event) => [event.id, event.name]))
    const all = shiftsOf(world, unitId)
    const shifts = all
      .filter((shift) => shift.start >= monday && shift.start < sunday)
      .sort((a, b) => a.start.getTime() - b.start.getTime())
      .map((shift): ShiftView => {
        const eventName = shift.eventId ? events.get(shift.eventId) : undefined
        return {
          id: shift.id,
          employeeId: shift.employeeId,
          employeeName: byId.get(shift.employeeId)?.name ?? 'Employee',
          department: shift.department,
          start: shift.start,
          end: shift.end,
          hours: hoursOf(shift),
          station: shift.station,
          status: shift.status,
          event: shift.eventId && eventName ? { id: shift.eventId, name: eventName } : undefined,
        }
      })
    const counted = shifts.filter((shift) => shift.status !== 'absent')
    const departments = new Map<string, { hours: number; people: Set<string> }>()
    let labourCost = 0
    for (const shift of counted) {
      const entry = departments.get(shift.department) ?? { hours: 0, people: new Set<string>() }
      entry.hours += shift.hours
      entry.people.add(shift.employeeId)
      departments.set(shift.department, entry)
      labourCost += shift.hours * (byId.get(shift.employeeId)?.hourlyCost ?? 0)
    }
    const weeks = [...new Set(all.map((shift) => weekStart(shift.start).getTime()))].sort((a, b) => a - b).map((time) => new Date(time))
    return {
      weekStart: monday,
      employees: employees
        .map((employee) => ({ id: employee.id, name: employee.name, department: employee.department, jobTitle: employee.jobTitle, userId: employee.userId }))
        .sort((a, b) => a.department.localeCompare(b.department) || a.name.localeCompare(b.name)),
      shifts,
      totalHours: round2(counted.reduce((total, shift) => total + shift.hours, 0)),
      labourCost: round2(labourCost),
      byDepartment: [...departments].map(([department, entry]) => ({ department, hours: round2(entry.hours), people: entry.people.size })).sort((a, b) => b.hours - a.hours),
      weeks,
    }
  })
}
