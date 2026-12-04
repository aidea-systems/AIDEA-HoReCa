import { SEED_USERS } from '../seed/users'
import { readSeed } from './runtime'

export interface PersonaGrantView {
  /** A role template of core/access. */
  roleId: string
  /** Organization node id. */
  at: string
  withOutlets?: boolean
}

/** A demo persona (spec 6): an invented user and where they hold which role. */
export interface PersonaView {
  id: string
  label: string
  name: string
  summary: string
  grants: PersonaGrantView[]
  landing: { kind: 'group' } | { kind: 'unit'; unitId: string; path: string }
  device?: 'phone'
}

/** The demo personas, in the order the persona switcher lists them. */
export function listPersonas(): Promise<PersonaView[]> {
  return readSeed(() =>
    SEED_USERS.map((user) => ({
      id: user.id,
      label: user.label,
      name: user.name,
      summary: user.summary,
      grants: user.grants.map((grant) => ({ ...grant })),
      landing: { ...user.landing },
      device: user.device,
    })),
  )
}
