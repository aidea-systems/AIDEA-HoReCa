import { INCIDENTS } from '../seed/reference'
import { isOverdue } from '../domain/analysis'
import { listExceptions as findExceptions } from '../domain/stories'
import type { Incident, WorkOrder } from '../types/shared'
import type { DemoWorld } from '../types/world'
import { nextId } from '../store'
import type { DataCategoryView, LinkTarget, RequiredPermissionView, SeverityView } from './links'
import { ActionError, found, read, unitOf, write } from './runtime'

const HOUR = 3_600_000

/* ---------- Views ---------- */

export interface IncidentView {
  id: string
  unitId: string
  category: string
  /** A security incident: only roles with the security-incident category see it. */
  restricted: boolean
  severity: 'low' | 'medium' | 'high'
  zone?: string
  title: string
  description: string
  reportedAt: Date
  reportedBy: string
  status: 'open' | 'under-review' | 'closed'
  eventId?: string
  followUps: { at: Date; by: string; note: string }[]
}

export interface WorkOrderView {
  id: string
  number: string
  unitId: string
  title: string
  description: string
  kind: 'fault' | 'preventive'
  priority: 'low' | 'normal' | 'high' | 'urgent'
  status: 'open' | 'in-progress' | 'waiting-parts' | 'done'
  reportedAt: Date
  reportedBy: string
  dueAt: Date
  overdue: boolean
  assigneeName?: string
  equipment?: { id: string; name: string; location: string }
  roomId?: string
  completedAt?: Date
  cost?: number
}

/** One line of "needs attention" on a unit's home screen. */
export interface AttentionItemView {
  id: string
  source: 'exception' | 'incident' | 'fault'
  severity: SeverityView
  sentence: string
  at: Date
  target: LinkTarget
  fallback?: LinkTarget
  category: DataCategoryView
  recordId?: string
  requires?: RequiredPermissionView
}

/* ---------- Helpers ---------- */

const toIncidentView = (incident: Incident): IncidentView => ({ ...incident, followUps: incident.followUps.map((entry) => ({ ...entry })) })

function toWorkOrderView(world: DemoWorld, order: WorkOrder, asOf: Date): WorkOrderView {
  const equipment = order.equipmentId ? world.equipment.find((entry) => entry.id === order.equipmentId) : undefined
  return {
    id: order.id,
    number: order.number,
    unitId: order.unitId,
    title: order.title,
    description: order.description,
    kind: order.kind,
    priority: order.priority,
    status: order.status,
    reportedAt: order.reportedAt,
    reportedBy: order.reportedBy,
    dueAt: order.dueAt,
    overdue: isOverdue(order, asOf),
    assigneeName: order.assigneeId ? world.employees.find((employee) => employee.id === order.assigneeId)?.name : undefined,
    equipment: equipment ? { id: equipment.id, name: equipment.name, location: equipment.location } : undefined,
    roomId: order.roomId,
    completedAt: order.completedAt,
    cost: order.cost,
  }
}

/** Where incidents are kept: the nightclub has a Security module, the others keep them with tasks. */
const incidentPath = (world: DemoWorld, unitId: string) => (unitOf(world, unitId).industry === 'nightclub' ? 'security' : 'tasks')

/* ---------- Reads ---------- */

/**
 * Incidents of a unit, newest first. Security incidents are left out unless the
 * reader may see them: pass what core/access says about the security-incident category.
 */
export function listIncidents(unitId: string, options: { includeRestricted: boolean }): Promise<IncidentView[]> {
  return read((world) => {
    unitOf(world, unitId)
    return world.incidents
      .filter((incident) => incident.unitId === unitId && (options.includeRestricted || !incident.restricted))
      .sort((a, b) => b.reportedAt.getTime() - a.reportedAt.getTime())
      .map(toIncidentView)
  })
}

/** The categories an incident can be reported under at this unit. */
export function listIncidentCategories(unitId: string): Promise<{ category: string; restricted: boolean }[]> {
  return read((world) => {
    const seen = new Map<string, boolean>()
    for (const [category, restricted] of INCIDENTS[unitOf(world, unitId).industry]) seen.set(category, restricted)
    return [...seen].map(([category, restricted]) => ({ category, restricted }))
  })
}

/** Maintenance work orders of a unit: open ones first, the most urgent on top. */
export function listWorkOrders(unitId: string): Promise<WorkOrderView[]> {
  return read((world, { asOf }) => {
    unitOf(world, unitId)
    return world.workOrders
      .filter((order) => order.unitId === unitId)
      .sort((a, b) => Number(a.status === 'done') - Number(b.status === 'done') || a.dueAt.getTime() - b.dueAt.getTime())
      .map((order) => toWorkOrderView(world, order, asOf))
  })
}

/**
 * What needs attention at a unit, for its home screen: the unit's exceptions,
 * and the incidents and faults reported in the last day that are still open.
 */
export function listUnitAttention(unitId: string, options: { includeRestricted: boolean }): Promise<AttentionItemView[]> {
  return read((world, { asOf }) => {
    unitOf(world, unitId)
    const since = asOf.getTime() - 24 * HOUR
    const items: AttentionItemView[] = findExceptions(world)
      .filter((exception) => exception.unitId === unitId)
      .map((exception) => ({ id: exception.id, source: 'exception', severity: exception.severity, sentence: exception.sentence, at: exception.at, target: exception.target, fallback: exception.fallback, category: exception.category, recordId: exception.recordId, requires: exception.requires }))
    for (const incident of world.incidents) {
      if (incident.unitId !== unitId || incident.status !== 'open' || incident.reportedAt.getTime() < since) continue
      if (incident.restricted && !options.includeRestricted) continue
      items.push({
        id: `incident:${incident.id}`,
        source: 'incident',
        severity: incident.severity === 'high' ? 'critical' : incident.severity === 'medium' ? 'warning' : 'info',
        sentence: `Incident reported: ${incident.title}`,
        at: incident.reportedAt,
        target: { kind: 'unit', path: incidentPath(world, unitId) },
        category: incident.restricted ? 'security-incident' : 'operational',
        recordId: incident.id,
      })
    }
    for (const order of world.workOrders) {
      if (order.unitId !== unitId || order.kind !== 'fault' || order.status === 'done' || order.reportedAt.getTime() < since) continue
      items.push({
        id: `fault:${order.id}`,
        source: 'fault',
        severity: order.priority === 'urgent' ? 'critical' : order.priority === 'high' ? 'warning' : 'info',
        sentence: `Fault reported: ${order.title}`,
        at: order.reportedAt,
        target: { kind: 'unit', path: 'maintenance' },
        category: 'operational',
        recordId: order.id,
      })
    }
    const rank = { critical: 0, warning: 1, info: 2 }
    return items.sort((a, b) => rank[a.severity] - rank[b.severity] || b.at.getTime() - a.at.getTime())
  })
}

/* ---------- Demo actions (spec 7.5) ---------- */

export interface NewIncident {
  unitId: string
  category: string
  severity: 'low' | 'medium' | 'high'
  title: string
  description: string
  zone?: string
  /** Who reports it. */
  by: string
}

/** Reports an incident. It appears in the unit's incident list and on its home screen. */
export function reportIncident(input: NewIncident): Promise<IncidentView> {
  return write((world, { asOf, now }) => {
    const unit = unitOf(world, input.unitId)
    const title = input.title.trim()
    if (!title) throw new ActionError('Say in a few words what happened.')
    const known = INCIDENTS[unit.industry].find(([category]) => category === input.category)
    const club = world.nightclubs[unit.id]
    const live = club?.events.find((event) => event.doorsAt <= asOf && event.endsAt > asOf)
    const incident: Incident = {
      id: nextId(world, 'inc'),
      unitId: unit.id,
      category: input.category,
      restricted: known?.[1] ?? false,
      severity: input.severity,
      zone: input.zone,
      title,
      description: input.description.trim(),
      reportedAt: now,
      reportedBy: input.by,
      status: 'open',
      eventId: live?.id,
      followUps: [],
    }
    world.incidents.push(incident)
    return toIncidentView(incident)
  })
}

export interface NewFault {
  unitId: string
  title: string
  description?: string
  priority: 'low' | 'normal' | 'high' | 'urgent'
  equipmentId?: string
  roomId?: string
  /** Who reports it. */
  by: string
}

/** How long maintenance has to deal with a fault, in hours, by priority. */
const RESPONSE_HOURS = { urgent: 4, high: 24, normal: 72, low: 168 }

/** Reports a maintenance fault: a work order is opened. It appears in Maintenance and on the home screen. */
export function reportMaintenanceFault(input: NewFault): Promise<WorkOrderView> {
  return write((world, { asOf, now }) => {
    const unit = unitOf(world, input.unitId)
    const title = input.title.trim()
    if (!title) throw new ActionError('Say in a few words what is wrong.')
    const equipment = input.equipmentId ? found(world.equipment.find((entry) => entry.id === input.equipmentId && entry.unitId === unit.id), 'The equipment') : undefined
    if (equipment && equipment.status === 'in-service') equipment.status = 'faulty'
    const last = Math.max(0, ...world.workOrders.filter((order) => order.unitId === unit.id).map((order) => Number(order.number.split('-').pop()) || 0))
    const order: WorkOrder = {
      id: nextId(world, 'wo'),
      number: `WO-${unit.code}-${last + 1}`,
      unitId: unit.id,
      equipmentId: equipment?.id,
      roomId: input.roomId ?? equipment?.roomId,
      title,
      description: input.description?.trim() ?? '',
      kind: 'fault',
      priority: input.priority,
      status: 'open',
      reportedAt: now,
      reportedBy: input.by,
      dueAt: new Date(now.getTime() + RESPONSE_HOURS[input.priority] * HOUR),
    }
    world.workOrders.push(order)
    return toWorkOrderView(world, order, asOf)
  })
}
