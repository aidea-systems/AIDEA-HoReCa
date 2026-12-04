import type { SeedUser } from '../types/organization'

/**
 * The demo personas (spec 6): invented users with their grants, "role at place".
 * Role ids are the role templates of core/access; place ids are organization
 * node ids from ./organization.ts. The generators give each of them matching
 * employee or promoter records, so "my rooms" and "my lists" have an owner.
 */
export const SEED_USERS: SeedUser[] = [
  {
    id: 'group-owner',
    label: 'Group Owner',
    name: 'Ivan Radić',
    summary: 'Owner at Navela Group',
    grants: [{ roleId: 'owner', at: 'navela-group' }],
    landing: { kind: 'group' },
  },
  {
    id: 'financial-controller',
    label: 'Financial Controller',
    name: 'Petra Vuković',
    summary: 'Finance at all four companies',
    grants: [
      { roleId: 'finance', at: 'navela-hotels' },
      { roleId: 'finance', at: 'mlin-coffee' },
      { roleId: 'finance', at: 'sol-i-dim' },
      { roleId: 'finance', at: 'orbita-events' },
    ],
    landing: { kind: 'group' },
  },
  {
    id: 'hotel-gm',
    label: 'Hotel General Manager',
    name: 'Tomislav Babić',
    summary: 'General Manager at Hotel Navela and its outlets',
    grants: [{ roleId: 'general-manager', at: 'hotel-navela', withOutlets: true }],
    landing: { kind: 'unit', unitId: 'hotel-navela', path: '' },
    employments: [{ unitId: 'hotel-navela', department: 'Management', jobTitle: 'General Manager' }],
  },
  {
    id: 'receptionist',
    label: 'Receptionist',
    name: 'Lucija Perić',
    summary: 'Front office at Hotel Navela',
    grants: [{ roleId: 'front-office', at: 'hotel-navela' }],
    landing: { kind: 'unit', unitId: 'hotel-navela', path: 'front-desk' },
    employments: [{ unitId: 'hotel-navela', department: 'Front office', jobTitle: 'Receptionist' }],
  },
  {
    id: 'housekeeper',
    label: 'Housekeeper',
    name: 'Marija Jurić',
    summary: 'Housekeeping at Hotel Navela',
    grants: [{ roleId: 'housekeeping', at: 'hotel-navela' }],
    landing: { kind: 'unit', unitId: 'hotel-navela', path: 'housekeeping' },
    device: 'phone',
    employments: [{ unitId: 'hotel-navela', department: 'Housekeeping', jobTitle: 'Room attendant' }],
  },
  {
    id: 'cafe-manager',
    label: 'Cafe Manager',
    name: 'Filip Novak',
    summary: 'Manager at Mlin Centar',
    grants: [{ roleId: 'unit-manager', at: 'mlin-centar' }],
    landing: { kind: 'unit', unitId: 'mlin-centar', path: '' },
    employments: [{ unitId: 'mlin-centar', department: 'Management', jobTitle: 'Cafe Manager' }],
  },
  {
    id: 'restaurant-manager',
    label: 'Restaurant Manager',
    name: 'Maja Horvat',
    summary: 'Manager at Sol, Employee at Dim',
    grants: [
      { roleId: 'unit-manager', at: 'sol' },
      { roleId: 'employee', at: 'dim' },
    ],
    landing: { kind: 'unit', unitId: 'sol', path: '' },
    employments: [
      { unitId: 'sol', department: 'Management', jobTitle: 'Restaurant Manager' },
      { unitId: 'dim', department: 'Service', jobTitle: 'Shift supervisor (cover)' },
    ],
  },
  {
    id: 'head-chef',
    label: 'Head Chef',
    name: 'Dario Knežević',
    summary: 'Kitchen at Sol',
    grants: [{ roleId: 'kitchen', at: 'sol' }],
    landing: { kind: 'unit', unitId: 'sol', path: 'kitchen' },
    employments: [{ unitId: 'sol', department: 'Kitchen', jobTitle: 'Head Chef' }],
  },
  {
    id: 'venue-manager',
    label: 'Venue Manager',
    name: 'Luka Pavlović',
    summary: 'Manager at Klub Orbita',
    grants: [{ roleId: 'venue-manager', at: 'klub-orbita' }],
    landing: { kind: 'unit', unitId: 'klub-orbita', path: '' },
    employments: [{ unitId: 'klub-orbita', department: 'Management', jobTitle: 'Venue Manager' }],
  },
  {
    id: 'host',
    label: 'Host',
    name: 'Nika Šimić',
    summary: 'Door at Klub Orbita',
    grants: [{ roleId: 'door', at: 'klub-orbita' }],
    landing: { kind: 'unit', unitId: 'klub-orbita', path: 'guest-lists' },
    device: 'phone',
    employments: [{ unitId: 'klub-orbita', department: 'Door', jobTitle: 'Host' }],
  },
  {
    id: 'promoter',
    label: 'Promoter',
    name: 'Ante Matić',
    summary: 'External promoter at Klub Orbita, assigned events only',
    grants: [{ roleId: 'promoter', at: 'klub-orbita' }],
    landing: { kind: 'unit', unitId: 'klub-orbita', path: 'promoters' },
    promoterAt: 'klub-orbita',
  },
]
