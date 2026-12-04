import { SEED_COMPANIES, SEED_GROUP, SEED_UNITS } from '../seed/organization'
import { readSeed } from './runtime'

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
