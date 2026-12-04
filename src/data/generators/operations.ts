import { segmentMembers } from '../domain/segments'
import { CAMPAIGNS, CHECKLISTS, DEPARTURE_CLEAN_ITEMS, FEEDBACK, HANDOVERS, INCIDENTS, TASKS } from '../seed/reference'
import type { SeedUnit } from '../types/organization'
import type { ChecklistAnswerRecord, ChecklistTemplate, ChecklistTemplateItem, Employee, Incident, Segment, Task } from '../types/shared'
import { atHour, businessToday, dayAt, hoursBefore, round, type Gen } from './gen'
import { lastSaturdayEvent } from './nightclub'
import { signerOf, staffOf } from './people'

const HOUR = 3_600_000

/* ------------------------------------------------------------------ */
/* Tasks                                                                */
/* ------------------------------------------------------------------ */

export function generateTasks(gen: Gen): void {
  const { anchor } = gen
  for (const unit of gen.world.units) {
    const rng = gen.rng.fork(`tasks/${unit.id}`)
    const personaLoad = new Map<string, number>()
    const personas = staffOf(gen, unit.id).filter((employee) => employee.userId)

    TASKS[unit.industry].forEach(([title, department], index) => {
      const pool = staffOf(gen, unit.id, department)
      // Each demo persona finds a few tasks of their own.
      const persona = personas.find((employee) => (employee.department === department || pool.length === 0) && (personaLoad.get(employee.id) ?? 0) < 3)
      const assignee: Employee | undefined = persona ?? (pool.length > 0 ? rng.pick(pool) : undefined)
      if (persona) personaLoad.set(persona.id, (personaLoad.get(persona.id) ?? 0) + 1)

      const createdAt = hoursBefore(anchor, rng.float(6, 140))
      const state = persona ? 'open' : rng.weighted([['open', 55], ['late', 12], ['done', 33]])
      const task: Task = {
        id: gen.id('task', unit.code),
        unitId: unit.id,
        title,
        department: persona?.department ?? department,
        assigneeId: assignee?.id,
        createdAt,
        dueAt: state === 'late' ? hoursBefore(anchor, rng.float(2, 30)) : new Date(anchor.getTime() + rng.float(3, 120) * HOUR),
        status: state === 'done' ? 'done' : rng.chance(0.3) ? 'in-progress' : 'open',
        priority: rng.weighted([['low', 2], ['normal', 6], ['high', 2]]),
        source: index % 7 === 3 ? 'handover' : index % 9 === 5 ? 'checklist' : 'manual',
      }
      if (state === 'done') {
        task.completedAt = new Date(Math.min(anchor.getTime() - 20 * 60_000, createdAt.getTime() + rng.float(2, 40) * HOUR))
        task.dueAt = new Date(task.completedAt.getTime() + rng.float(1, 30) * HOUR)
      }
      gen.world.tasks.push(task)
    })

    // A persona whose department has no listed task still gets two, so "My tasks" is never empty for them.
    for (const persona of personas) {
      for (let index = personaLoad.get(persona.id) ?? 0; index < 2; index++) {
        const [title] = rng.pick(TASKS[unit.industry])
        gen.world.tasks.push({
          id: gen.id('task', unit.code),
          unitId: unit.id,
          title,
          department: persona.department,
          assigneeId: persona.id,
          createdAt: hoursBefore(anchor, rng.float(4, 40)),
          dueAt: new Date(anchor.getTime() + rng.float(4, 60) * HOUR),
          status: 'open',
          priority: 'normal',
          source: 'manual',
        })
      }
    }
  }
}

/* ------------------------------------------------------------------ */
/* Checklists                                                           */
/* ------------------------------------------------------------------ */

function parseItems(templateId: string, rows: string[]): ChecklistTemplateItem[] {
  return rows.map((row, index) => {
    const [section, rawLabel, hint, unit, min, max] = row.split('|')
    const optional = rawLabel.endsWith('?')
    return {
      id: `${templateId}-${index + 1}`,
      label: optional ? rawLabel.slice(0, -1) : rawLabel,
      section,
      kind: unit ? 'number' : 'check',
      unit: unit || undefined,
      min: unit ? Number(min) : undefined,
      max: unit ? Number(max) : undefined,
      required: !optional,
      hint: hint || undefined,
    }
  })
}

const STAYOVER_ITEMS = ['Bedroom|Make the bed', 'Bedroom|Empty the bins and tidy', 'Bathroom|Clean the bathroom', 'Bathroom|Replace used towels', 'Finish|Restock water and amenities']

function templatesOf(unit: SeedUnit): ChecklistTemplate[] {
  const templates: ChecklistTemplate[] = CHECKLISTS[unit.industry].map((entry, index) => {
    const id = `chk-${unit.code}-${index + 1}`
    return { id, unitId: unit.id, name: entry.name, kind: entry.kind, items: parseItems(id, entry.items) }
  })
  // Housekeeping checklists differ by room type (hotel PRD 6.2).
  for (const type of unit.hotel?.roomTypes ?? []) {
    const id = `chk-${unit.code}-departure-${type.id}`
    const rows = type.id === 'family' ? [...DEPARTURE_CLEAN_ITEMS.slice(0, 2), 'Bedroom|Make up the extra beds', ...DEPARTURE_CLEAN_ITEMS.slice(2)] : type.id === 'suite' ? [...DEPARTURE_CLEAN_ITEMS.slice(0, 5), 'Living room|Dust and vacuum the living room', 'Living room|Check the coffee machine', ...DEPARTURE_CLEAN_ITEMS.slice(5)] : DEPARTURE_CLEAN_ITEMS
    templates.push({ id, unitId: unit.id, name: `Departure clean: ${type.name}`, kind: 'housekeeping', roomTypeId: type.id, items: parseItems(id, rows) })
  }
  if (unit.hotel) {
    const id = `chk-${unit.code}-stayover`
    templates.push({ id, unitId: unit.id, name: 'Stayover service', kind: 'housekeeping', items: parseItems(id, STAYOVER_ITEMS) })
  }
  return templates
}

export function generateChecklists(gen: Gen): void {
  const { anchor } = gen
  for (const unit of gen.world.units) {
    const rng = gen.rng.fork(`checklists/${unit.id}`)
    const templates = templatesOf(unit)
    gen.world.checklistTemplates.push(...templates)
    const day = businessToday(unit, anchor)
    const opens = unit.industry === 'hotel' ? 7 : unit.opens
    const closes = unit.industry === 'hotel' ? 23 : unit.closes

    for (const template of templates) {
      // Room checklists are run per housekeeping task, not per day.
      if (template.kind === 'housekeeping') continue
      for (let offset = -6; offset <= 0; offset++) {
        const date = dayAt(day, offset)
        const dueAt = atHour(date, template.kind === 'closing' ? closes + 0.5 : template.kind === 'opening' ? opens + 0.25 : opens + 3)
        const startsAt = new Date(dueAt.getTime() - 1.25 * HOUR)
        const status = dueAt <= anchor ? 'completed' : startsAt <= anchor ? 'in-progress' : 'pending'
        if (status === 'pending' && offset < 0) continue
        const answers: Record<string, ChecklistAnswerRecord> = {}
        template.items.forEach((item, index) => {
          if (status === 'pending' || (status === 'in-progress' && index >= template.items.length / 2)) return
          if (!item.required && rng.chance(0.4)) return
          answers[item.id] = item.kind === 'number' ? { value: round(rng.float((item.min ?? 0) + 0.2, (item.max ?? 1) - 0.2), 1) } : { done: true }
        })
        gen.world.checklistRuns.push({
          id: gen.id('run', unit.code),
          unitId: unit.id,
          templateId: template.id,
          date,
          status,
          assigneeId: staffOf(gen, unit.id).length > 0 ? rng.pick(staffOf(gen, unit.id)).id : undefined,
          completedAt: status === 'completed' ? new Date(dueAt.getTime() - rng.int(2, 25) * 60_000) : undefined,
          answers,
        })
      }
    }
  }
}

/* ------------------------------------------------------------------ */
/* Incidents and handovers                                              */
/* ------------------------------------------------------------------ */

export function generateIncidents(gen: Gen): void {
  const { anchor } = gen
  for (const unit of gen.world.units) {
    const rng = gen.rng.fork(`incidents/${unit.id}`)
    const rows = INCIDENTS[unit.industry]
    const zones = unit.nightclub?.zones.map((zone) => zone.name) ?? unit.restaurant?.areas.map((area) => area.name) ?? []
    const manager = staffOf(gen, unit.id, 'Management').find((employee) => employee.userId)?.name ?? signerOf(gen, rng, unit.id, 'Management')
    const incidents: Incident[] = []

    const report = (row: (typeof rows)[number], reportedAt: Date, eventId?: string) => {
      const [category, restricted, title, description] = row
      const age = (anchor.getTime() - reportedAt.getTime()) / HOUR
      const status: Incident['status'] = age > 96 ? 'closed' : age > 30 ? 'under-review' : 'open'
      incidents.push({
        id: gen.id('inc', unit.code),
        unitId: unit.id,
        category,
        restricted,
        severity: rng.weighted([['low', 5], ['medium', 4], ['high', 1]]),
        zone: zones.length > 0 ? rng.pick(zones) : undefined,
        title,
        description,
        reportedAt,
        reportedBy: signerOf(gen, rng, unit.id, restricted && unit.industry !== 'hotel' ? 'Security' : undefined),
        status,
        eventId,
        followUps:
          status === 'open'
            ? []
            : [{ at: new Date(reportedAt.getTime() + rng.float(6, 26) * HOUR), by: manager, note: status === 'closed' ? 'Reviewed with the shift lead. No further action needed.' : 'Statements collected. Review is in progress.' }],
      })
    }

    if (unit.industry === 'nightclub') {
      // Incidents happen on event nights. The most recent Saturday always has one, still open or under review.
      const events = (gen.world.nightclubs[unit.id]?.events ?? []).filter((event) => event.doorsAt <= anchor)
      const recent = lastSaturdayEvent(events, anchor)
      for (const event of events) {
        const weekend = event.businessDate.getDay() >= 5
        const count = event === recent ? 2 : rng.chance(weekend ? 0.65 : 0.3) ? 1 : 0
        for (let index = 0; index < count; index++) {
          const at = new Date(event.doorsAt.getTime() + rng.float(2.5, 8.5) * HOUR)
          if (at <= anchor) report(rng.pick(rows), at, event.id)
        }
      }
    } else {
      rows.forEach((row, index) => {
        report(row, hoursBefore(anchor, index === 0 ? rng.float(3, 20) : index === 1 ? rng.float(34, 80) : rng.float(100, 28 * 24)))
      })
    }
    incidents.sort((a, b) => b.reportedAt.getTime() - a.reportedAt.getTime())
    gen.world.incidents.push(...incidents)

    HANDOVERS[unit.industry].forEach((text, index) => {
      const at = hoursBefore(anchor, 2 + index * 9 + rng.float(0, 5))
      const hour = at.getHours()
      gen.world.handovers.push({
        id: gen.id('ho', unit.code),
        unitId: unit.id,
        at,
        by: signerOf(gen, rng, unit.id),
        shift: unit.industry === 'nightclub' ? 'Event night' : hour < 12 ? 'Morning' : hour < 18 ? 'Afternoon' : 'Evening',
        text,
        acknowledgedBy: index > 0 ? signerOf(gen, rng, unit.id) : undefined,
      })
    })
  }
}

/* ------------------------------------------------------------------ */
/* Feedback and campaigns                                               */
/* ------------------------------------------------------------------ */

export function generateFeedback(gen: Gen): void {
  const { anchor } = gen
  for (const unit of gen.world.units) {
    const rng = gen.rng.fork(`feedback/${unit.id}`)
    const pool = FEEDBACK[unit.industry]
    const people = gen.world.people.filter((person) => person.unitId === unit.id)
    const count = rng.int(70, 110)
    for (let index = 0; index < count; index++) {
      const rating = rng.weighted<1 | 2 | 3 | 4 | 5>([[5, 46], [4, 30], [3, 12], [2, 8], [1, 4]])
      const [category, text] = rng.pick(rating >= 4 ? pool.good : pool.bad)
      const at = hoursBefore(anchor, rng.float(2, 90 * 24))
      const age = (anchor.getTime() - at.getTime()) / HOUR
      gen.world.feedback.push({
        id: gen.id('fb', unit.code),
        unitId: unit.id,
        personId: rng.chance(0.35) && people.length > 0 ? rng.pick(people).id : undefined,
        at,
        rating,
        source: rng.weighted([['survey', 4], ['review site', 3], ['direct', 2], ['email', 1]]),
        category,
        dimension: rng.pick(pool.dimensions),
        text,
        status: rating <= 3 && age < 12 * 24 ? 'open' : rating <= 3 ? 'replied' : 'closed',
      })
    }
  }
  gen.world.feedback.sort((a, b) => b.at.getTime() - a.at.getTime())
}

const CAMPAIGN_SEGMENT: Record<string, Segment['test']> = { 'Win-back': 'lapsed', Birthday: 'birthday', Retention: 'regular', VIP: 'vip' }
const VISIT_VALUE: Record<SeedUnit['industry'], number> = { hotel: 420, cafe: 6, restaurant: 92, nightclub: 44 }

export function generateCampaigns(gen: Gen): void {
  const { anchor } = gen
  for (const unit of gen.world.units) {
    const rng = gen.rng.fork(`campaigns/${unit.id}`)
    const rows = CAMPAIGNS[unit.industry]
    rows.forEach(([name, type, channel, subject, message], index) => {
      const test = CAMPAIGN_SEGMENT[type] ?? 'consented'
      const segment = gen.world.segments.find((entry) => entry.unitId === unit.id && entry.test === test)
      if (!segment) return
      const audience = segmentMembers(gen.world, segment, anchor).filter((person) => (channel === 'sms' ? person.consent.sms : person.consent.email)).length
      const status = index === rows.length - 1 ? 'draft' : index === rows.length - 2 ? 'scheduled' : 'sent'
      const sentAt = status === 'sent' ? hoursBefore(anchor, (5 + index * 13 + rng.float(0, 6)) * 24) : undefined
      const delivered = status === 'sent' ? Math.round(audience * rng.float(0.95, 0.99)) : 0
      const opened = channel === 'email' ? Math.round(delivered * rng.float(0.28, 0.52)) : 0
      const clicked = channel === 'email' ? Math.round(opened * rng.float(0.1, 0.3)) : Math.round(delivered * rng.float(0.04, 0.1))
      const converted = Math.round(clicked * rng.float(0.2, 0.45))
      gen.world.campaigns.push({
        id: gen.id('camp', unit.code),
        unitId: unit.id,
        name,
        type,
        channel,
        status,
        segmentId: segment.id,
        audience,
        createdAt: sentAt ? new Date(sentAt.getTime() - rng.float(20, 90) * HOUR) : hoursBefore(anchor, rng.float(5, 70)),
        sentAt,
        scheduledAt: status === 'scheduled' ? atHour(dayAt(gen.today, rng.int(2, 9)), 10) : undefined,
        subject,
        message,
        delivered,
        opened,
        clicked,
        converted,
        revenue: round(converted * VISIT_VALUE[unit.industry] * rng.float(0.8, 1.3), 2),
      })
    })
  }
}
