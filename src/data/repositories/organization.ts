import { SEED_COMPANIES, SEED_GROUP, SEED_UNITS } from '../seed/organization'
import type { SeedUnit } from '../types/organization'
import { read, readSeed } from './runtime'

export type OrgNodeKind = 'group' | 'company' | 'unit' | 'outlet'
export type OrgIndustry = 'hotel' | 'cafe' | 'restaurant' | 'nightclub'

/** One node of the organization tree, ready for the context switcher. */
export interface OrgNodeView {
  id: string
  kind: OrgNodeKind
  name: string
  /** null for the group. */
  parentId: string | null
  /** Set for units and outlets: which application opens. */
  industry?: OrgIndustry
  city?: string
}

export interface OrganizationView {
  /** Parents always come before their children. */
  nodes: OrgNodeView[]
}

/** The whole sample organization. The shell filters it by what the persona may open. */
export function getOrganization(): Promise<OrganizationView> {
  return readSeed(() => {
    const nodes: OrgNodeView[] = [{ id: SEED_GROUP.id, kind: 'group', name: SEED_GROUP.name, parentId: null }]
    for (const company of SEED_COMPANIES) {
      nodes.push({ id: company.id, kind: 'company', name: company.name, parentId: SEED_GROUP.id })
      const units = SEED_UNITS.filter((unit) => unit.companyId === company.id)
      for (const unit of units.filter((entry) => !entry.parentUnitId)) {
        nodes.push({ id: unit.id, kind: 'unit', name: unit.name, parentId: company.id, industry: unit.industry, city: unit.city })
        for (const outlet of units.filter((entry) => entry.parentUnitId === unit.id)) {
          nodes.push({ id: outlet.id, kind: 'outlet', name: outlet.name, parentId: unit.id, industry: outlet.industry, city: outlet.city })
        }
      }
    }
    return { nodes }
  })
}

/* ---------- Administration, Organization (spec 8.8) ---------- */

export interface OrgUnitDetailView {
  id: string
  name: string
  kind: 'unit' | 'outlet'
  industry: OrgIndustry
  companyId: string
  /** Set for an outlet: the unit it lives in. */
  parentUnitId?: string
  city: string
  address: string
  /** Clock hours. A business day that ends at or before the hour it starts runs past midnight. */
  businessDay: { startHour: number; endHour: number }
  /** Trading hours, counted from midnight of the business date: 29 is 05:00 the next morning. */
  opens: number
  closes: number
  departments: { name: string; employees: number }[]
  employees: number
  /** Its size, in the words of its industry: "86 rooms on 4 floors". */
  facts: string[]
}

export interface OrganizationDetailView {
  group: { id: string; name: string }
  companies: { id: string; name: string; city: string }[]
  /** Outlets follow the unit they live in. */
  units: OrgUnitDetailView[]
}

const WEEKDAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday']
const plural = (count: number, one: string, many = `${one}s`) => `${count} ${count === 1 ? one : many}`

function factsOf(unit: SeedUnit): string[] {
  if (unit.hotel) {
    const rooms = unit.hotel.floors.reduce((total, floor) => total + floor.rooms.reduce((sum, group) => sum + group.count, 0), 0)
    return [`${plural(rooms, 'room')} on ${plural(unit.hotel.floors.length, 'floor')}`, plural(unit.hotel.roomTypes.length, 'room type')]
  }
  if (unit.restaurant) {
    const tables = unit.restaurant.areas.flatMap((area) => area.tables)
    return [
      `${plural(tables.reduce((total, seats) => total + seats, 0), 'seat')} at ${plural(tables.length, 'table')}`,
      unit.restaurant.services.map((service) => service.name).join(' and '),
    ]
  }
  if (unit.nightclub) {
    const days = [...unit.nightclub.eventWeekdays].sort((a, b) => a - b)
    return [
      `Capacity ${unit.nightclub.capacity}`,
      `${plural(unit.nightclub.bars.length, 'bar')}, ${plural(unit.nightclub.vipAreas.reduce((total, area) => total + area.tables, 0), 'VIP table')}`,
      days.length > 0 ? `Events ${WEEKDAYS[days[0]]} to ${WEEKDAYS[days[days.length - 1]]}` : 'No regular events',
    ]
  }
  return unit.seats ? [plural(unit.seats, 'seat')] : []
}

/** The organization with what Administration shows about each unit: industry, address, business day, departments. */
export function getOrganizationDetail(): Promise<OrganizationDetailView> {
  return read((world) => {
    const ordered = world.units.filter((unit) => !unit.parentUnitId).flatMap((unit) => [unit, ...world.units.filter((outlet) => outlet.parentUnitId === unit.id)])
    return {
      group: { ...world.group },
      companies: world.companies.map((company) => ({ ...company })),
      units: ordered.map((unit) => {
        const staff = world.employees.filter((employee) => employee.unitId === unit.id)
        return {
          id: unit.id,
          name: unit.name,
          kind: unit.parentUnitId ? 'outlet' : 'unit',
          industry: unit.industry,
          companyId: unit.companyId,
          parentUnitId: unit.parentUnitId,
          city: unit.city,
          address: unit.address,
          businessDay: { ...unit.businessDay },
          opens: unit.opens,
          closes: unit.closes,
          departments: unit.departments.map((name) => ({ name, employees: staff.filter((employee) => employee.department === name).length })),
          employees: staff.length,
          facts: factsOf(unit),
        }
      }),
    }
  })
}
