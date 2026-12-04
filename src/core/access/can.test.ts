import { beforeAll, describe, expect, it } from 'vitest'

import { indexOrganization, scopeOf, type OrgIndex } from '@/core/context/organization'
import { getOrganization, listPersonas } from '@/data/repositories'

import { can, grantApplies, rolesAt } from './can'
import { personaById as findPersona } from './personas'
import { roleById } from './roles'
import type { AccessScope, DataCategory, Persona } from './types'

let org: OrgIndex
let PERSONAS: Persona[] = []
const personaById = (id: string) => findPersona(PERSONAS, id)
const at = (nodeId: string): AccessScope => {
  const scope = scopeOf(org, nodeId)
  if (!scope) throw new Error(`Unknown node ${nodeId}`)
  return scope
}

beforeAll(async () => {
  org = indexOrganization(await getOrganization())
  PERSONAS = await listPersonas()
})

describe('personas (spec 6)', () => {
  it('defines the eleven personas', () => {
    expect(PERSONAS.map((persona) => persona.label)).toEqual([
      'Group Owner', 'Financial Controller', 'Hotel General Manager', 'Receptionist', 'Housekeeper',
      'Cafe Manager', 'Restaurant Manager', 'Head Chef', 'Venue Manager', 'Host', 'Promoter',
    ])
  })

  it('grants only roles and places that exist', () => {
    for (const persona of PERSONAS) {
      for (const grant of persona.grants) {
        expect(roleById(grant.roleId), `${persona.id}: role ${grant.roleId}`).toBeDefined()
        expect(org.byId.has(grant.at), `${persona.id}: place ${grant.at}`).toBe(true)
      }
      if (persona.landing.kind === 'unit') expect(org.byId.has(persona.landing.unitId)).toBe(true)
    }
  })
})

describe('grantApplies', () => {
  it('a grant at the group or a company covers everything below', () => {
    expect(grantApplies({ roleId: 'owner', at: 'navela-group' }, at('lobby-bar'))).toBe(true)
    expect(grantApplies({ roleId: 'finance', at: 'mlin-coffee' }, at('mlin-jarun'))).toBe(true)
    expect(grantApplies({ roleId: 'finance', at: 'mlin-coffee' }, at('sol'))).toBe(false)
  })

  it('a grant at a unit reaches its outlets only when it says so', () => {
    expect(grantApplies({ roleId: 'front-office', at: 'hotel-navela' }, at('navela-terrace'))).toBe(false)
    expect(grantApplies({ roleId: 'general-manager', at: 'hotel-navela', withOutlets: true }, at('navela-terrace'))).toBe(true)
  })
})

describe('can', () => {
  const view = (personaId: string, module: string, category: DataCategory, unitId: string) =>
    can(personaById(personaId), 'view', { type: 'module', module, category }, at(unitId))

  it('Group Owner: nothing hidden', () => {
    const owner = personaById('group-owner')
    expect(can(owner, 'view', { type: 'group', screen: 'portfolio' })).toBe(true)
    expect(can(owner, 'view', { type: 'admin', screen: 'modules' })).toBe(true)
    expect(view('group-owner', 'security', 'security-incident', 'klub-orbita')).toBe(true)
  })

  it('Financial Controller: finance everywhere, no operations, guest data or incidents', () => {
    const controller = personaById('financial-controller')
    expect(can(controller, 'view', { type: 'group', screen: 'portfolio' })).toBe(true)
    expect(can(controller, 'view', { type: 'group', screen: 'company' }, at('sol-i-dim'))).toBe(true)
    expect(can(controller, 'view', { type: 'admin', screen: 'users' })).toBe(false)
    expect(view('financial-controller', 'finance', 'financial', 'hotel-navela')).toBe(true)
    expect(view('financial-controller', 'front-desk', 'guest-personal', 'hotel-navela')).toBe(false)
    expect(view('financial-controller', 'guests', 'guest-personal', 'sol')).toBe(false)
    expect(view('financial-controller', 'security', 'security-incident', 'klub-orbita')).toBe(false)
    expect(can(controller, 'view', { type: 'data', category: 'guest-personal' }, at('sol'))).toBe(false)
  })

  it('Hotel General Manager: the hotel and its outlets, no other company, no group layer', () => {
    const gm = personaById('hotel-gm')
    expect(view('hotel-gm', 'finance', 'financial', 'hotel-navela')).toBe(true)
    expect(view('hotel-gm', 'reservations', 'guest-personal', 'navela-terrace')).toBe(true)
    expect(can(gm, 'view', { type: 'unit' }, at('sol'))).toBe(false)
    expect(can(gm, 'view', { type: 'group', screen: 'portfolio' })).toBe(false)
    expect(can(gm, 'view', { type: 'group', screen: 'company' }, at('navela-hotels'))).toBe(false)
  })

  it('Receptionist: front office only; no finance, procurement or staff records; not the outlets', () => {
    expect(view('receptionist', 'front-desk', 'guest-personal', 'hotel-navela')).toBe(true)
    expect(view('receptionist', 'finance', 'financial', 'hotel-navela')).toBe(false)
    expect(view('receptionist', 'procurement', 'supplier-terms', 'hotel-navela')).toBe(false)
    expect(view('receptionist', 'team', 'hr', 'hotel-navela')).toBe(false)
    expect(view('receptionist', 'reservations', 'guest-personal', 'navela-terrace')).toBe(false)
  })

  it('Restaurant Manager: Manager at Sol, Employee at Dim', () => {
    const manager = personaById('restaurant-manager')
    expect(rolesAt(manager, at('sol')).map((role) => role.id)).toEqual(['unit-manager'])
    expect(rolesAt(manager, at('dim')).map((role) => role.id)).toEqual(['employee'])
    expect(view('restaurant-manager', 'finance', 'financial', 'sol')).toBe(true)
    expect(view('restaurant-manager', 'finance', 'financial', 'dim')).toBe(false)
    expect(view('restaurant-manager', 'tasks', 'operational', 'dim')).toBe(true)
    expect(view('restaurant-manager', 'team', 'operational', 'dim')).toBe(true)
    expect(view('restaurant-manager', 'team', 'hr', 'dim')).toBe(false)
  })

  it('Head Chef: no guest contact data, no finance', () => {
    const chef = personaById('head-chef')
    expect(view('head-chef', 'kitchen', 'operational', 'sol')).toBe(true)
    expect(can(chef, 'view', { type: 'data', category: 'guest-personal' }, at('sol'))).toBe(false)
    expect(can(chef, 'view', { type: 'data', category: 'financial' }, at('sol'))).toBe(false)
  })

  it('incidents are visible only to roles with the security-incident category', () => {
    const incident = { type: 'data', category: 'security-incident' } as const
    const allowed = PERSONAS.filter((persona) => can(persona, 'view', incident, at('klub-orbita'))).map((persona) => persona.id)
    expect(allowed).toEqual(['group-owner', 'venue-manager'])
  })

  it('actions are part of the role', () => {
    expect(can(personaById('financial-controller'), 'approve', { type: 'module', module: 'procurement' }, at('sol'))).toBe(true)
    expect(can(personaById('financial-controller'), 'edit', { type: 'module', module: 'procurement' }, at('sol'))).toBe(false)
    expect(can(personaById('promoter'), 'approve', { type: 'module', module: 'promoters' }, at('klub-orbita'))).toBe(false)
  })
})
