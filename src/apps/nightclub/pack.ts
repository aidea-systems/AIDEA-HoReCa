import { BookOpen, ClipboardList, Gem, Handshake, Music, ShieldAlert, Ticket } from 'lucide-react'

import { sharedNav, sixGroups, type IndustryPack } from '@/core/packs'

/**
 * AIDEA Nightclub. Phase 0 carries label, accent, terms and navigation (spec 5.2).
 * The rest arrives in Phase 6.
 */
export const nightclubPack: IndustryPack = {
  id: 'nightclub',
  label: 'AIDEA Nightclub',
  accent: 'nightclub',
  terms: {
    location: { one: 'Venue', many: 'Venues' },
    person: { one: 'Guest', many: 'Guests' },
    item: { one: 'Product', many: 'Products' },
    utilization: { one: 'Capacity utilization', many: 'Capacity utilization' },
  },
  navigation: sixGroups({
    home: [sharedNav.home('Tonight')],
    operations: [
      { id: 'events', label: 'Events', path: 'events', module: 'events', category: 'operational', icon: Music },
      { id: 'guest-lists', label: 'Guest lists', path: 'guest-lists', module: 'guest-lists', category: 'guest-personal', icon: ClipboardList },
      { id: 'vip', label: 'VIP tables', path: 'vip', module: 'vip', category: 'guest-personal', icon: Gem },
      { id: 'security', label: 'Security and incidents', path: 'security', module: 'security', category: 'security-incident', icon: ShieldAlert },
      sharedNav.maintenance(),
      sharedNav.tasks(),
    ],
    guests: [
      sharedNav.guests(),
      { id: 'promoters', label: 'Promoters', path: 'promoters', module: 'promoters', category: 'operational', icon: Handshake },
      sharedNav.marketing(),
      sharedNav.feedback(),
    ],
    products: [
      { id: 'menu', label: 'Bar menu', path: 'menu', module: 'menu', category: 'operational', icon: BookOpen },
      sharedNav.recipes('Recipes and costing'),
      sharedNav.inventory(),
      sharedNav.procurement(),
      sharedNav.suppliers(),
    ],
    team: [sharedNav.employees(), sharedNav.schedule()],
    performance: [
      sharedNav.analytics(),
      { id: 'ticketing', label: 'Ticketing', path: 'ticketing', module: 'ticketing', category: 'financial', icon: Ticket },
      sharedNav.finance(),
      sharedNav.reports(),
    ],
  }),
  home: { widgets: [] },
  metrics: [],
  modules: {},
  roles: [],
  assistant: [],
  routes: [],
}
