/** Provisional. See README.md in this folder. */
export type SeedIndustry = 'hotel' | 'cafe' | 'restaurant' | 'nightclub'

export interface SeedGroup {
  id: string
  name: string
}

export interface SeedCompany {
  id: string
  name: string
  city: string
}

export interface SeedRoomType {
  id: string
  name: string
  capacity: number
  /** Typical rate per night, EUR, net of VAT. */
  rate: number
}

export interface SeedHotelFacts {
  roomTypes: SeedRoomType[]
  /** Per floor, in room-number order: how many rooms of which type. */
  floors: { floor: number; rooms: { typeId: string; count: number }[] }[]
}

export interface SeedRestaurantFacts {
  /** Seats per table, per dining area. The totals are the seat and table counts of spec 7.2. */
  areas: { id: string; name: string; tables: number[] }[]
  /** Service periods, in hours of the day (18.5 is 18:30). */
  services: { id: string; name: string; from: number; to: number }[]
  /** Average spend per cover by service, EUR. */
  spend: Record<string, number>
}

export interface SeedNightclubFacts {
  capacity: number
  zones: { id: string; name: string; capacity: number }[]
  bars: { id: string; name: string; zoneId: string }[]
  vipAreas: { id: string; name: string; zoneId: string; tables: number }[]
  /** Weekdays with a regular event. 0 is Sunday, 4 Thursday, 6 Saturday. */
  eventWeekdays: number[]
  /** Doors and close, in hours counted from midnight of the business date (29 is 05:00 next day). */
  doors: number
  close: number
}

export interface SeedUnit {
  id: string
  /** Short code used inside generated record ids and numbers. */
  code: string
  name: string
  city: string
  address: string
  companyId: string
  industry: SeedIndustry
  /** Set for an outlet that lives inside another unit (a hotel's restaurant or bar). */
  parentUnitId?: string
  /** A business day may run past midnight: Klub Orbita's runs 18:00 to 06:00. */
  businessDay: { startHour: number; endHour: number }
  /** Trading hours, counted from midnight of the business date. */
  opens: number
  closes: number
  departments: string[]
  /** How busy the unit is: sold items on an average day. Absent for the hotel, which sells room nights. */
  itemsPerDay?: number
  /** Stronger summer than winter. */
  seasonal?: boolean
  /** A cafe that also pours a short bar list (the hotel lobby bar). */
  barMenu?: boolean
  /** Seats of a cafe. A restaurant counts its seats from its tables. */
  seats?: number
  hotel?: SeedHotelFacts
  restaurant?: SeedRestaurantFacts
  nightclub?: SeedNightclubFacts
}

/** "Role at place" (spec 8.8). Role ids are the role templates of core/access. */
export interface SeedGrant {
  roleId: string
  /** Organization node id. */
  at: string
  withOutlets?: boolean
}

/** A demo persona (spec 6): an invented user with grants. */
export interface SeedUser {
  id: string
  label: string
  name: string
  summary: string
  grants: SeedGrant[]
  landing: { kind: 'group' } | { kind: 'unit'; unitId: string; path: string }
  device?: 'phone'
  /** The employee records this user has, so schedules and task lists can show "mine". */
  employments?: { unitId: string; department: string; jobTitle: string }[]
  /** Set for the external promoter: the unit they promote for. */
  promoterAt?: string
}
