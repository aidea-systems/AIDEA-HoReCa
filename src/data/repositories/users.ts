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

/** A user as Administration lists them: who they are and what they hold where. */
export interface UserAccountView {
  id: string
  name: string
  /** The demo persona this user plays. */
  persona: string
  grants: PersonaGrantView[]
  /** Their jobs, when they are on a payroll here. */
  positions: { unitId: string; department: string; jobTitle: string }[]
  /** Not an employee: an outside promoter. */
  external: boolean
  device?: 'phone'
}

/** Every user of the sample organization (spec 8.8). The demo has one per persona. */
export function listUsers(): Promise<UserAccountView[]> {
  return readSeed(() =>
    SEED_USERS.map((user) => ({
      id: user.id,
      name: user.name,
      persona: user.label,
      grants: user.grants.map((grant) => ({ ...grant })),
      positions: (user.employments ?? []).map((position) => ({ ...position })),
      external: user.promoterAt !== undefined,
      device: user.device,
    })),
  )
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
