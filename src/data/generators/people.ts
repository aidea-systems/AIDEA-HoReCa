import { addDays, startOfWeek } from 'date-fns'

import { CROATIAN_CITIES, DIETARY_NOTES, FIRST_NAMES, FOREIGN_GUESTS, KITCHEN_STATIONS, STAFFING, SURNAMES } from '../seed/reference'
import type { SeedUnit } from '../types/organization'
import type { Employee, Person, Segment } from '../types/shared'
import { atHour, businessToday, clamp, dayAt, dayKey, emailOf, phoneOf, round, sum, type Gen } from './gen'
import type { Rng } from './rng'

/* ------------------------------------------------------------------ */
/* Guests and customers (spec 7.3: 300 to 800 per unit, per company)    */
/* ------------------------------------------------------------------ */

const PEOPLE_PER_UNIT: Record<string, number> = {
  'hotel-navela': 800,
  'navela-terrace': 300,
  'lobby-bar': 300,
  'mlin-centar': 640,
  'mlin-jarun': 460,
  'mlin-maksimir': 420,
  sol: 520,
  dim: 600,
  'klub-orbita': 800,
}

/** Typical spend on one visit, EUR. */
const VISIT_SPEND: Record<SeedUnit['industry'], [number, number]> = {
  hotel: [0, 0],
  cafe: [3.5, 9],
  restaurant: [28, 74],
  nightclub: [18, 85],
}

const TAGS: Record<SeedUnit['industry'], string[]> = {
  hotel: ['Returning guest', 'Corporate', 'Family', 'Direct booker', 'Late check-out', 'Sea view'],
  cafe: ['Regular', 'Takeaway', 'Oat drink', 'Decaf', 'Student', 'Works nearby'],
  restaurant: ['Regular', 'Wine lover', 'Business lunch', 'Terrace', 'Celebrations', 'Tasting menu'],
  nightclub: ['Regular', 'VIP table', 'Guest list', 'Birthday', 'Student', 'Early bird'],
}

function guestIdentity(rng: Rng, unit: SeedUnit): Pick<Person, 'name' | 'city' | 'country'> {
  if (unit.industry === 'hotel' && rng.chance(0.45)) {
    const origin = rng.pick(FOREIGN_GUESTS)
    return { name: `${rng.pick(origin.first)} ${rng.pick(origin.last)}`, city: origin.city, country: origin.country }
  }
  const city = rng.chance(0.7) ? unit.city : rng.pick(CROATIAN_CITIES)
  return { name: `${rng.pick(FIRST_NAMES)} ${rng.pick(SURNAMES)}`, city, country: 'Croatia' }
}

export function generatePeople(gen: Gen): void {
  const personas = new Set(gen.world.users.map((user) => user.name))
  for (const unit of gen.world.units) {
    const rng = gen.rng.fork(`people/${unit.id}`)
    const used = new Set(personas)
    const count = PEOPLE_PER_UNIT[unit.id] ?? 300
    for (let index = 0; index < count; index++) {
      let identity = guestIdentity(rng, unit)
      for (let attempt = 0; attempt < 12 && used.has(identity.name); attempt++) identity = guestIdentity(rng, unit)
      used.add(identity.name)

      // Most people came a few times; a few come all the time.
      const loyalty = rng.next()
      const visits = unit.industry === 'hotel' ? 0 : Math.max(1, Math.round(loyalty < 0.55 ? rng.float(1, 4) : loyalty < 0.9 ? rng.float(4, 16) : rng.float(16, 70)))
      const lastSeenDays = unit.industry === 'hotel' ? 0 : Math.round(visits > 12 ? rng.float(0, 12) : visits > 3 ? rng.float(1, 70) : rng.float(3, 240))
      const sinceDays = lastSeenDays + Math.round(visits <= 1 ? 0 : rng.float(visits * 4, visits * 4 + 900))
      const [low, high] = VISIT_SPEND[unit.industry]
      const sensitive = unit.industry !== 'nightclub' && unit.industry !== 'cafe' && rng.chance(0.07)
      const tags = rng.sample(TAGS[unit.industry], rng.int(0, 2))
      if (sensitive) tags.push('Dietary note')

      gen.world.people.push({
        id: gen.id('per', unit.code),
        companyId: unit.companyId,
        unitId: unit.id,
        name: identity.name,
        email: emailOf(identity.name, 'mail.example', String(index + 1)),
        phone: phoneOf(rng),
        city: identity.city,
        country: identity.country,
        since: dayAt(gen.today, -sinceDays),
        visits,
        lastVisitAt: atHour(dayAt(gen.today, -lastSeenDays), unit.opens + rng.float(0.5, Math.max(1, unit.closes - unit.opens - 1))),
        totalSpend: round(visits * rng.float(low, high), 2),
        vip: rng.chance(unit.industry === 'nightclub' ? 0.06 : 0.035),
        birthMonth: rng.int(1, 12),
        consent: { email: rng.chance(0.62), sms: rng.chance(0.34) },
        tags,
        sensitiveNote: sensitive ? rng.pick(DIETARY_NOTES) : undefined,
      })
    }
  }
}

const SEGMENTS: [name: string, rule: string, test: Segment['test']][] = [
  ['Regulars', 'Five or more visits, seen in the last 30 days', 'regular'],
  ['New this month', 'First visit in the last 30 days', 'new'],
  ['Lapsed', 'Two or more visits, none in the last 60 days', 'lapsed'],
  ['High spenders', 'In the top tenth by total spend', 'high-spend'],
  ['Birthday this month', 'Birthday in the current month', 'birthday'],
  ['VIP', 'Marked as VIP', 'vip'],
  ['Open to email', 'Has agreed to marketing by email', 'consented'],
]

export function generateSegments(gen: Gen): void {
  for (const unit of gen.world.units) {
    for (const [name, rule, test] of SEGMENTS) {
      gen.world.segments.push({ id: `seg-${unit.code}-${test}`, unitId: unit.id, name, rule, test })
    }
  }
}

/* ------------------------------------------------------------------ */
/* Employees (spec 7.3: 8 to 60 per unit)                               */
/* ------------------------------------------------------------------ */

export const seatsOf = (unit: SeedUnit) => sum((unit.restaurant?.areas ?? []).flatMap((area) => area.tables))

/** Bigger units have more staff. */
function staffScale(unit: SeedUnit): number {
  if (unit.industry === 'cafe') return clamp((unit.itemsPerDay ?? 700) / 700, 0.9, 1.5)
  if (unit.industry === 'restaurant') return clamp(seatsOf(unit) / 70, 0.85, 1.6)
  return 1
}

export function generateEmployees(gen: Gen): void {
  const personas = gen.world.users.map((user) => user.name)
  for (const unit of gen.world.units) {
    const rng = gen.rng.fork(`employees/${unit.id}`)
    const domain = `${unit.companyId}.example`
    const used = new Set(personas)
    const plans = STAFFING[unit.industry]

    const add = (name: string, department: string, jobTitle: string, extra: Partial<Employee> = {}) => {
      const plan = plans[department]
      const [low, high] = plan?.hourly ?? [10, 14]
      const senior = /manager|lead|supervisor|head|chef|sous/i.test(jobTitle)
      const employment: Employee['employment'] =
        extra.userId || senior
          ? 'full-time'
          : unit.industry === 'nightclub' && (department === 'Security' || department === 'Technical') && rng.chance(0.5)
            ? 'external'
            : rng.weighted<Employee['employment']>([
                ['full-time', 0.6],
                ['part-time', 0.28],
                ['seasonal', unit.seasonal || unit.industry === 'hotel' ? 0.12 : 0],
              ])
      gen.world.employees.push({
        id: gen.id('emp', unit.code),
        unitId: unit.id,
        name,
        department,
        jobTitle,
        employment,
        hourlyCost: round(senior ? rng.float((low + high) / 2, high * 1.25) : rng.float(low, high), 2),
        startedAt: dayAt(gen.today, -rng.int(40, 2600)),
        email: emailOf(name, domain),
        phone: phoneOf(rng),
        ...extra,
      })
    }

    // The demo personas first, so "my rooms" and "my tasks" have an owner.
    for (const user of gen.world.users) {
      for (const job of user.employments ?? []) {
        if (job.unitId === unit.id) add(user.name, job.department, job.jobTitle, { userId: user.id })
      }
    }

    const scale = staffScale(unit)
    for (const department of unit.departments) {
      const plan = plans[department]
      if (!plan) continue
      const count = Math.max(1, Math.round(plan.count * scale))
      for (let index = 0; index < count; index++) {
        let name = `${rng.pick(FIRST_NAMES)} ${rng.pick(SURNAMES)}`
        while (used.has(name)) name = `${rng.pick(FIRST_NAMES)} ${rng.pick(SURNAMES)}`
        used.add(name)
        add(name, department, plan.titles[index % plan.titles.length])
      }
    }
  }
}

/* ------------------------------------------------------------------ */
/* Shifts: last week, this week and next week                           */
/* ------------------------------------------------------------------ */

function stationOf(unit: SeedUnit, employee: Employee, index: number): string | undefined {
  if (unit.industry === 'restaurant' && employee.department === 'Kitchen') return KITCHEN_STATIONS[index % KITCHEN_STATIONS.length]
  if (unit.industry === 'restaurant' && employee.department === 'Service') {
    const areas = unit.restaurant?.areas ?? []
    return areas[index % Math.max(1, areas.length)]?.name
  }
  if (unit.industry === 'nightclub' && employee.department === 'Bar') {
    const bars = unit.nightclub?.bars ?? []
    return bars[index % Math.max(1, bars.length)]?.name
  }
  if (unit.industry === 'nightclub' && employee.department === 'Door') return 'Entrance'
  if (unit.industry === 'nightclub' && (employee.department === 'Security' || employee.department === 'Floor')) {
    const zones = unit.nightclub?.zones ?? []
    return zones[index % Math.max(1, zones.length)]?.name
  }
  if (unit.industry === 'cafe' && employee.department === 'Bar') return index % 3 === 0 ? 'Till' : 'Coffee bar'
  return undefined
}

export function generateShifts(gen: Gen): void {
  const from = addDays(startOfWeek(gen.today, { weekStartsOn: 1 }), -7)
  for (const unit of gen.world.units) {
    const rng = gen.rng.fork(`shifts/${unit.id}`)
    const today = dayKey(businessToday(unit, gen.anchor))
    const events = new Map((gen.world.nightclubs[unit.id]?.events ?? []).map((event) => [dayKey(event.businessDate), event]))
    const employees = gen.world.employees.filter((employee) => employee.unitId === unit.id)

    employees.forEach((employee, index) => {
      const slots = STAFFING[unit.industry][employee.department]?.shift ?? [[9, 17]]
      const daysPerWeek = employee.employment === 'part-time' ? 3 + (index % 2) : 5
      for (let day = 0; day < 21; day++) {
        const date = addDays(from, day)
        const key = dayKey(date)
        const event = events.get(key)
        const isToday = key === today

        let works: boolean
        if (employee.userId === 'restaurant-manager') {
          // One person, two units: she covers a shift at Dim on Mondays and runs Sol from Tuesday to Saturday.
          works = unit.id === 'dim' ? date.getDay() === 1 : date.getDay() >= 2
        } else if (employee.userId && isToday) {
          works = true
        } else if (unit.industry === 'nightclub') {
          // The club is staffed on event nights only, and a quiet night needs fewer people.
          works = event !== undefined && (employee.department === 'Management' || rng.chance(0.5 + 0.5 * event.fill))
        } else {
          works = (index * 3 + day) % 7 < daysPerWeek
        }
        if (!works) continue

        const slot = slots[(index + Math.floor(day / 7)) % slots.length]
        const start = atHour(date, slot[0])
        const end = atHour(date, slot[1])
        gen.world.shifts.push({
          id: gen.id('shift', unit.code),
          unitId: unit.id,
          employeeId: employee.id,
          department: employee.department,
          start,
          end,
          station: stationOf(unit, employee, index),
          eventId: event?.id,
          status: end <= gen.anchor ? (rng.chance(0.025) && !employee.userId ? 'absent' : 'worked') : start.getTime() - gen.anchor.getTime() < 7 * 86_400_000 ? 'confirmed' : 'planned',
        })
      }
    })
  }
}

/** Employees of a unit in a department, the demo persona (if any) first. */
export function staffOf(gen: Gen, unitId: string, department?: string): Employee[] {
  return gen.world.employees.filter((employee) => employee.unitId === unitId && (department === undefined || employee.department === department))
}

/** A name to sign a record with: someone from the department, else from management, else a neutral word. */
export function signerOf(gen: Gen, rng: Rng, unitId: string, department?: string): string {
  const pool = staffOf(gen, unitId, department)
  if (pool.length > 0) return rng.pick(pool).name
  const fallback = staffOf(gen, unitId, 'Management')
  return fallback.length > 0 ? rng.pick(fallback).name : 'Unit manager'
}
