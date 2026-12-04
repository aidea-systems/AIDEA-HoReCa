import { BedDouble, CalendarDays, ConciergeBell, Layers, Ruler, SprayCan, TrendingUp } from 'lucide-react'

import { sharedNav, sixGroups, type IndustryPack } from '@/core/packs'

/**
 * AIDEA Hotel. Phase 0 carries label, accent, terms and navigation (spec 5.2).
 * Home, metrics, module configuration, roles, assistant and routes arrive in Phase 5.
 */
export const hotelPack: IndustryPack = {
  id: 'hotel',
  label: 'AIDEA Hotel',
  accent: 'hotel',
  terms: {
    location: { one: 'Property', many: 'Properties' },
    person: { one: 'Guest', many: 'Guests' },
    item: { one: 'Item', many: 'Items' },
    utilization: { one: 'Occupancy', many: 'Occupancy' },
  },
  navigation: sixGroups({
    home: [sharedNav.home('Today')],
    operations: [
      { id: 'front-desk', label: 'Front desk', path: 'front-desk', module: 'front-desk', category: 'guest-personal', icon: ConciergeBell },
      { id: 'reservations', label: 'Reservations', path: 'reservations', module: 'reservations', category: 'guest-personal', icon: CalendarDays },
      { id: 'rooms', label: 'Rooms', path: 'rooms', module: 'rooms', category: 'operational', icon: BedDouble },
      { id: 'housekeeping', label: 'Housekeeping', path: 'housekeeping', module: 'housekeeping', category: 'operational', icon: SprayCan },
      sharedNav.maintenance(),
      sharedNav.tasks(),
    ],
    guests: [sharedNav.guests(), sharedNav.feedback()],
    products: [
      sharedNav.inventory(),
      { id: 'room-standards', label: 'Room standards', path: 'room-standards', module: 'room-standards', category: 'operational', icon: Ruler },
      { id: 'linen', label: 'Linen', path: 'linen', module: 'linen', category: 'operational', icon: Layers },
      sharedNav.procurement(),
      sharedNav.suppliers(),
    ],
    team: [sharedNav.employees(), sharedNav.schedule()],
    performance: [
      { id: 'revenue', label: 'Revenue', path: 'revenue', module: 'revenue', category: 'financial', icon: TrendingUp },
      sharedNav.analytics(),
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
