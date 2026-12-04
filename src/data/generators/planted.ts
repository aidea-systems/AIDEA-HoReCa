/**
 * The planted stories (spec 7.4), as numbers. The generators plant them, the
 * story detectors in ../domain/stories.ts find them again in the data, and the
 * tests compare the two.
 */
export const PLANTED = {
  hotel: {
    unitId: 'hotel-navela',
    overdueWorkOrders: 6,
    roomOutOfOrder: '304',
    roomFault: 'Air conditioning fault',
    /** Shampoo used on this floor against the room standard. */
    shampoo: { itemKey: 'shampoo-30-ml', floor: 3, abovePct: 18 },
  },
  milk: { unitId: 'mlin-jarun', itemKey: 'whole-milk', variancePct: 7 },
  posFailure: { unitId: 'mlin-maksimir', hoursAgo: 3 },
  beef: { unitId: 'sol', supplier: 'Mesnica Brdo', risePct: 12, daysAgo: 6 },
  noShow: { unitId: 'sol', weekday: 5, ratePct: 14 },
  temperature: { unitId: 'dim', equipment: 'Walk-in fridge', lastCheckMinutesAgo: 380 },
  club: {
    unitId: 'klub-orbita',
    /** The promoter whose lists do not turn up. Not the demo persona. */
    promoter: 'Bruno Jelić',
    promoterNoShowPct: 41,
    vodkaKey: 'vodka-0-7-l',
    /** Vodka on hand as a share of what the events up to Saturday are forecast to need. */
    vodkaCover: 0.57,
  },
} as const
