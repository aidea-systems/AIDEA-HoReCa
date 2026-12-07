import type { TeamConfig } from '@/core/packs'
import type { Tone } from '@/design/patterns'
import type { EmployeeView, ShiftView } from '@/data/repositories'

export const EMPLOYMENT: Record<EmployeeView['employment'], string> = {
  'full-time': 'Full time',
  'part-time': 'Part time',
  seasonal: 'Seasonal',
  external: 'External',
}

export const SHIFT_STATUS: Record<ShiftView['status'], { label: string; tone: Tone }> = {
  planned: { label: 'Planned', tone: 'neutral' },
  confirmed: { label: 'Confirmed', tone: 'accent' },
  worked: { label: 'Worked', tone: 'good' },
  absent: { label: 'Absent', tone: 'bad' },
}

/** Departments in the order the pack lists them; the ones it does not name follow, alphabetically. */
export function departmentOrder(config: TeamConfig, present: string[]): string[] {
  const named = config.departments.map((department) => department.name).filter((name) => present.includes(name))
  const rest = [...new Set(present)].filter((name) => !named.includes(name)).sort()
  return [...named, ...rest]
}
