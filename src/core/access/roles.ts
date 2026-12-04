import type { RoleTemplate } from './types'

/**
 * Role templates, hard-coded for Phase 0. Platform roles stay here; industry
 * roles move into each pack's `roles` when the packs are filled in.
 *
 * `modules` are module slugs (spec 5.4). 'home' is the home screen of a unit.
 */
const ALL_GROUP = ['portfolio', 'compare', 'exceptions', 'company'] as const
const ALL_ADMIN = ['organization', 'users', 'modules', 'integrations'] as const

const manager = (id: string, label: string): RoleTemplate => ({
  id,
  label,
  kind: 'industry',
  modules: '*',
  categories: '*',
  actions: '*',
})

export const ROLE_TEMPLATES: RoleTemplate[] = [
  {
    id: 'owner',
    label: 'Owner',
    kind: 'platform',
    modules: '*',
    categories: '*',
    actions: '*',
    group: ALL_GROUP,
    admin: ALL_ADMIN,
  },
  {
    // Must not see: operations screens, guest personal data, incidents.
    id: 'finance',
    label: 'Finance',
    kind: 'platform',
    modules: ['finance', 'analytics', 'reports', 'revenue', 'ticketing', 'procurement'],
    categories: ['financial', 'supplier-terms'],
    actions: ['view', 'approve'],
    group: ALL_GROUP,
    landing: ['finance'],
  },
  {
    // One user, different role per unit: the Restaurant Manager is an Employee at Dim.
    id: 'employee',
    label: 'Employee',
    kind: 'platform',
    modules: ['tasks', 'team'],
    categories: ['operational'],
    actions: ['view', 'edit'],
    landing: ['tasks'],
  },
  manager('general-manager', 'General Manager'),
  manager('unit-manager', 'Manager'),
  manager('venue-manager', 'Venue Manager'),
  {
    // Must not see: finance, procurement, staff records.
    id: 'front-office',
    label: 'Front office',
    kind: 'industry',
    modules: ['front-desk', 'reservations', 'rooms', 'guests', 'tasks'],
    categories: ['operational', 'guest-personal'],
    actions: ['view', 'create', 'edit'],
    landing: ['front-desk'],
  },
  {
    // Must not see: everything except assigned rooms and tasks.
    id: 'housekeeping',
    label: 'Housekeeping',
    kind: 'industry',
    modules: ['housekeeping', 'tasks'],
    categories: ['operational'],
    actions: ['view', 'edit'],
    landing: ['housekeeping'],
  },
  {
    // Sees Kitchen, Recipes and Food safety. No guest contact data, no finance beyond food cost.
    id: 'kitchen',
    label: 'Kitchen',
    kind: 'industry',
    modules: ['kitchen', 'recipes', 'food-safety'],
    categories: ['operational'],
    actions: ['view', 'create', 'edit'],
    landing: ['kitchen'],
  },
  {
    // Must not see: CRM, finance, stock, other events.
    id: 'door',
    label: 'Door',
    kind: 'industry',
    modules: ['guest-lists'],
    categories: ['operational', 'guest-personal'],
    actions: ['view', 'edit'],
    landing: ['guest-lists'],
  },
  {
    // External. Assigned events and own lists only; record-level filtering arrives with the data.
    id: 'promoter',
    label: 'Promoter',
    kind: 'industry',
    modules: ['promoters'],
    categories: ['operational'],
    actions: ['view', 'create'],
    landing: ['promoters'],
  },
]

const BY_ID = new Map(ROLE_TEMPLATES.map((role) => [role.id, role]))

export const roleById = (id: string): RoleTemplate | undefined => BY_ID.get(id)
