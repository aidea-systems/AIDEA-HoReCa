import { BookOpen } from 'lucide-react'

import { sharedNav, sixGroups, type IndustryPack } from '@/core/packs'

/**
 * AIDEA Cafe. Phase 0 carries label, accent, terms and navigation (spec 5.2).
 * The rest arrives in Phase 3, where Cafe proves the shared modules.
 */
export const cafePack: IndustryPack = {
  id: 'cafe',
  label: 'AIDEA Cafe',
  accent: 'cafe',
  terms: {
    location: { one: 'Cafe', many: 'Cafes' },
    person: { one: 'Customer', many: 'Customers' },
    item: { one: 'Product', many: 'Products' },
    utilization: { one: 'Seat utilization', many: 'Seat utilization' },
  },
  navigation: sixGroups({
    home: [sharedNav.home('Today')],
    operations: [sharedNav.tasks('Tasks and checklists'), sharedNav.maintenance()],
    guests: [sharedNav.guests('Customers'), sharedNav.marketing(), sharedNav.feedback()],
    products: [
      { id: 'menu', label: 'Menu', path: 'menu', module: 'menu', category: 'operational', icon: BookOpen },
      sharedNav.recipes('Recipes and costs'),
      sharedNav.inventory(),
      sharedNav.procurement(),
      sharedNav.suppliers(),
    ],
    team: [sharedNav.employees(), sharedNav.schedule()],
    performance: [sharedNav.analytics(), sharedNav.finance(), sharedNav.reports()],
  }),
  home: { widgets: [] },
  metrics: [],
  modules: {},
  roles: [],
  assistant: [],
  routes: [],
}
