import type { ChecklistAnswerRecord, ChecklistRunRecord, ChecklistTemplate, Task } from '../types/shared'
import type { DemoWorld } from '../types/world'
import { nextId } from '../store'
import { ActionError, found, read, unitOf, write } from './runtime'

const DAY = 86_400_000

/* ---------- Views ---------- */

export interface TaskView {
  id: string
  title: string
  detail?: string
  department: string
  assigneeName?: string
  /** Assigned to the reader. */
  mine: boolean
  createdAt: Date
  dueAt: Date
  status: 'open' | 'in-progress' | 'done'
  priority: 'low' | 'normal' | 'high'
  source: 'manual' | 'checklist' | 'incident' | 'handover' | 'maintenance'
  completedAt?: Date
  overdue: boolean
}

export interface ChecklistItemView {
  id: string
  label: string
  section?: string
  kind: 'check' | 'number'
  unit?: string
  min?: number
  max?: number
  required: boolean
  hint?: string
}

export interface ChecklistRunView {
  id: string
  templateId: string
  name: string
  kind: 'opening' | 'closing' | 'housekeeping' | 'food-safety' | 'venue-safety' | 'service'
  /** The business date the run belongs to. */
  date: Date
  status: 'pending' | 'in-progress' | 'completed'
  assigneeName?: string
  completedAt?: Date
  completedBy?: string
  items: ChecklistItemView[]
  answers: Record<string, { done?: boolean; value?: number | null }>
  /** Steps answered, of how many. */
  done: number
  total: number
  /** Measured values outside their range. */
  flagged: number
}

export interface HandoverView {
  id: string
  at: Date
  by: string
  shift: string
  text: string
  acknowledgedBy?: string
}

/* ---------- Helpers ---------- */

/** The employee record of a persona at a unit, if they have one. */
const employeeOf = (world: DemoWorld, unitId: string, userId: string | undefined) =>
  userId ? world.employees.find((employee) => employee.unitId === unitId && employee.userId === userId) : undefined

function toTaskView(world: DemoWorld, task: Task, asOf: Date, readerId: string | undefined): TaskView {
  const assignee = task.assigneeId ? world.employees.find((employee) => employee.id === task.assigneeId) : undefined
  return {
    id: task.id,
    title: task.title,
    detail: task.detail,
    department: task.department,
    assigneeName: assignee?.name,
    mine: readerId !== undefined && assignee?.userId === readerId,
    createdAt: task.createdAt,
    dueAt: task.dueAt,
    status: task.status,
    priority: task.priority,
    source: task.source,
    completedAt: task.completedAt,
    overdue: task.status !== 'done' && task.dueAt < asOf,
  }
}

const answered = (answer: ChecklistAnswerRecord | undefined, kind: 'check' | 'number') => (kind === 'number' ? typeof answer?.value === 'number' : answer?.done === true)

function toRunView(world: DemoWorld, run: ChecklistRunRecord, template: ChecklistTemplate): ChecklistRunView {
  const flagged = template.items.filter((item) => {
    const value = run.answers[item.id]?.value
    return typeof value === 'number' && ((item.min !== undefined && value < item.min) || (item.max !== undefined && value > item.max))
  }).length
  return {
    id: run.id,
    templateId: template.id,
    name: template.name,
    kind: template.kind,
    date: run.date,
    status: run.status,
    assigneeName: run.assigneeId ? world.employees.find((employee) => employee.id === run.assigneeId)?.name : undefined,
    completedAt: run.completedAt,
    completedBy: run.completedBy,
    items: template.items.map((item) => ({ ...item })),
    answers: Object.fromEntries(Object.entries(run.answers).map(([id, answer]) => [id, { ...answer }])),
    done: template.items.filter((item) => answered(run.answers[item.id], item.kind)).length,
    total: template.items.length,
    flagged,
  }
}

/* ---------- Reads ---------- */

/** Tasks of a unit: open ones first, the soonest due on top. `userId` marks the reader's own. */
export function listTasks(unitId: string, options: { userId?: string } = {}): Promise<TaskView[]> {
  return read((world, { asOf }) => {
    unitOf(world, unitId)
    return world.tasks
      .filter((task) => task.unitId === unitId)
      .sort((a, b) => Number(a.status === 'done') - Number(b.status === 'done') || a.dueAt.getTime() - b.dueAt.getTime())
      .map((task) => toTaskView(world, task, asOf, options.userId))
  })
}

/** Checklist runs of the last week, today's first. Room checklists are run per room task and are not listed here. */
export function listChecklistRuns(unitId: string): Promise<ChecklistRunView[]> {
  return read((world, { asOf }) => {
    unitOf(world, unitId)
    const templates = new Map(world.checklistTemplates.filter((template) => template.unitId === unitId).map((template) => [template.id, template]))
    const since = asOf.getTime() - 8 * DAY
    return world.checklistRuns
      .filter((run) => run.unitId === unitId && run.date.getTime() >= since)
      .flatMap((run) => {
        const template = templates.get(run.templateId)
        return template && template.kind !== 'housekeeping' ? [toRunView(world, run, template)] : []
      })
      .sort((a, b) => b.date.getTime() - a.date.getTime() || Number(a.status === 'completed') - Number(b.status === 'completed') || a.name.localeCompare(b.name))
  })
}

/** Shift handover notes of a unit, newest first. */
export function listHandovers(unitId: string): Promise<HandoverView[]> {
  return read((world) => {
    unitOf(world, unitId)
    return world.handovers
      .filter((note) => note.unitId === unitId)
      .sort((a, b) => b.at.getTime() - a.at.getTime())
      .map((note) => ({ ...note }))
  })
}

/* ---------- Demo actions ---------- */

/** Adds a task. It is assigned to the person who adds it when they work at the unit. */
export function addTask(input: { unitId: string; title: string; department: string; priority: Task['priority']; dueInHours: number; userId?: string }): Promise<TaskView> {
  return write((world, { asOf, now }) => {
    const unit = unitOf(world, input.unitId)
    const title = input.title.trim()
    if (!title) throw new ActionError('Say in a few words what has to be done.')
    const task: Task = {
      id: nextId(world, 'task'),
      unitId: unit.id,
      title,
      department: input.department,
      assigneeId: employeeOf(world, unit.id, input.userId)?.id,
      createdAt: now,
      dueAt: new Date(now.getTime() + input.dueInHours * 3_600_000),
      status: 'open',
      priority: input.priority,
      source: 'manual',
    }
    world.tasks.push(task)
    return toTaskView(world, task, asOf, input.userId)
  })
}

/** Moves a task on: started, done, or open again. */
export function setTaskStatus(taskId: string, status: Task['status'], options: { userId?: string } = {}): Promise<TaskView> {
  return write((world, { asOf, now }) => {
    const task = found(world.tasks.find((entry) => entry.id === taskId), 'The task')
    task.status = status
    task.completedAt = status === 'done' ? now : undefined
    return toTaskView(world, task, asOf, options.userId)
  })
}

/** Saves the answers of a checklist run. With `complete`, the run is finished: every required step must be answered. */
export function saveChecklistRun(runId: string, input: { answers: Record<string, { done?: boolean; value?: number | null }>; complete: boolean; by: string }): Promise<ChecklistRunView> {
  return write((world, { now }) => {
    const run = found(world.checklistRuns.find((entry) => entry.id === runId), 'The checklist')
    const template = found(world.checklistTemplates.find((entry) => entry.id === run.templateId), 'The checklist template')
    if (run.status === 'completed') throw new ActionError(`${template.name} is already completed.`)
    run.answers = Object.fromEntries(Object.entries(input.answers).map(([id, answer]) => [id, { ...answer }]))
    if (input.complete) {
      const missing = template.items.filter((item) => item.required && !answered(run.answers[item.id], item.kind)).length
      if (missing > 0) throw new ActionError(`${missing} required ${missing === 1 ? 'step is' : 'steps are'} not done yet.`)
      run.status = 'completed'
      run.completedAt = now
      run.completedBy = input.by
    } else {
      run.status = 'in-progress'
    }
    return toRunView(world, run, template)
  })
}

/** Writes a handover note for the next shift. */
export function addHandover(input: { unitId: string; shift: string; text: string; by: string }): Promise<HandoverView> {
  return write((world, { now }) => {
    const unit = unitOf(world, input.unitId)
    const text = input.text.trim()
    if (!text) throw new ActionError('Write what the next shift needs to know.')
    const note = { id: nextId(world, 'ho'), unitId: unit.id, at: now, by: input.by, shift: input.shift, text }
    world.handovers.push(note)
    return { ...note }
  })
}

/** Marks a handover note as read by the shift that took over. */
export function acknowledgeHandover(noteId: string, by: string): Promise<HandoverView> {
  return write((world) => {
    const note = found(world.handovers.find((entry) => entry.id === noteId), 'The handover note')
    note.acknowledgedBy = by
    return { ...note }
  })
}
