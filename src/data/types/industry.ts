/** Provisional. See README.md in this folder. Records that belong to one industry. */

export interface StatusEvent {
  status: string
  at: Date
  by: string
  note?: string
}

/* ---------- Hotel ---------- */

export type RoomStatus = 'clean' | 'dirty' | 'inspected' | 'occupied' | 'out-of-order'

export interface Room {
  id: string
  unitId: string
  number: string
  floor: number
  typeId: string
  status: RoomStatus
  outOfOrder?: { since: Date; reason: string }
}

export interface RatePlan {
  id: string
  name: string
  includes: string
  /** Adjustment on the room type's rate, in percent. */
  adjustPct: number
}

export type HotelReservationStatus = 'booked' | 'confirmed' | 'in-house' | 'checked-out' | 'cancelled' | 'no-show'

export interface HotelReservation {
  id: string
  code: string
  unitId: string
  personId: string
  guestName: string
  adults: number
  children: number
  roomTypeId: string
  roomId?: string
  /** Calendar dates (midnight). */
  arrival: Date
  departure: Date
  ratePlanId: string
  /** Per night, EUR. */
  rate: number
  channel: string
  status: HotelReservationStatus
  createdAt: Date
  /** Expected arrival time on the arrival date. */
  eta: Date
  requests?: string
  checkedInAt?: Date
  checkedOutAt?: Date
  history: StatusEvent[]
}

export type FolioDepartment = 'Room' | 'Tourist tax' | 'Minibar' | 'Restaurant' | 'Bar' | 'Laundry' | 'Other'

export interface FolioLine {
  id: string
  reservationId: string
  date: Date
  department: FolioDepartment
  description: string
  amount: number
  /** A split bill: the second bill of the stay. Absent means the first. */
  bill?: 1 | 2
}

export interface FolioPayment {
  id: string
  reservationId: string
  at: Date
  /** A plain entry on sample data. Nothing is processed (spec 1). */
  method: 'card' | 'cash' | 'bank transfer'
  amount: number
  kind: 'deposit' | 'payment'
  bill?: 1 | 2
}

export interface HousekeepingTask {
  id: string
  unitId: string
  roomId: string
  date: Date
  type: 'checkout' | 'stayover'
  status: 'pending' | 'in-progress' | 'done' | 'inspected'
  assigneeId?: string
  priority: boolean
  reservationId?: string
  startedAt?: Date
  completedAt?: Date
  inspectedAt?: Date
  /** Consumables used, by standard item key. */
  consumables?: Record<string, number>
  issue?: string
}

/** Standard consumption for one clean of one room type (hotel PRD 6.2). */
export interface RoomStandard {
  roomTypeId: string
  taskType: 'checkout' | 'stayover'
  /** Stock item key to quantity. */
  items: Record<string, number>
}

export interface LinenLine {
  itemKey: string
  name: string
  clean: number
  inUse: number
  atLaundry: number
  damaged: number
  par: number
}

export interface LaundryBatch {
  id: string
  sentAt: Date
  returnedAt?: Date
  pieces: number
  cost: number
}

export interface LostFoundItem {
  id: string
  description: string
  foundAt: Date
  roomId?: string
  finder: string
  storage: string
  status: 'stored' | 'returned' | 'disposed'
}

/** One past night, for the part of the trend that is older than the reservations kept. */
export interface HotelNight {
  date: Date
  roomsSold: number
  roomRevenue: number
}

export interface HotelData {
  unitId: string
  roomTypes: { id: string; name: string; capacity: number; rate: number; count: number }[]
  rooms: Room[]
  ratePlans: RatePlan[]
  channels: string[]
  reservations: HotelReservation[]
  folioLines: FolioLine[]
  payments: FolioPayment[]
  housekeeping: HousekeepingTask[]
  standards: RoomStandard[]
  linen: LinenLine[]
  laundry: LaundryBatch[]
  lostFound: LostFoundItem[]
  /** Nights before the reservation window, oldest first. */
  history: HotelNight[]
}

/* ---------- Restaurant ---------- */

export interface DiningArea {
  id: string
  name: string
}

export interface DiningTable {
  id: string
  unitId: string
  areaId: string
  label: string
  seats: number
  shape: 'round' | 'square' | 'rect'
  /** Position on the floor plan, in percent. */
  x: number
  y: number
  /** Set when a party has left and the table is not yet laid again. */
  needsReset: boolean
}

export interface ServicePeriod {
  id: string
  name: string
  from: number
  to: number
}

export type RestaurantReservationStatus = 'booked' | 'confirmed' | 'seated' | 'completed' | 'no-show' | 'cancelled'

export interface RestaurantReservation {
  id: string
  code: string
  unitId: string
  personId?: string
  guestName: string
  phone: string
  partySize: number
  at: Date
  durationMin: number
  serviceId: string
  tableId?: string
  status: RestaurantReservationStatus
  source: 'phone' | 'web' | 'walk-in' | 'hotel' | 'partner'
  notes?: string
  createdAt: Date
  history: StatusEvent[]
}

export interface Seating {
  id: string
  unitId: string
  tableId: string
  reservationId?: string
  guestName: string
  partySize: number
  seatedAt: Date
  releasedAt?: Date
}

export interface WaitlistEntry {
  id: string
  unitId: string
  guestName: string
  partySize: number
  addedAt: Date
  quotedMin: number
  status: 'waiting' | 'seated' | 'left'
}

export interface PrepTask {
  id: string
  unitId: string
  station: string
  date: Date
  name: string
  qty: number
  unit: string
  recipeId?: string
  done: boolean
  doneBy?: string
}

export interface ProductionRecord {
  id: string
  unitId: string
  at: Date
  recipeId: string
  portions: number
  by: string
}

export interface TemperatureLog {
  id: string
  unitId: string
  equipmentId: string
  at: Date
  valueC: number
  by: string
  /** What was done about a reading out of range. */
  action?: string
}

export interface CleaningTask {
  id: string
  unitId: string
  area: string
  task: string
  frequency: 'daily' | 'weekly' | 'monthly'
  lastDoneAt: Date
  by: string
}

export interface RestaurantData {
  unitId: string
  areas: DiningArea[]
  tables: DiningTable[]
  services: ServicePeriod[]
  reservations: RestaurantReservation[]
  seatings: Seating[]
  waitlist: WaitlistEntry[]
  stations: string[]
  prepTasks: PrepTask[]
  production: ProductionRecord[]
  temperatureLogs: TemperatureLog[]
  cleaning: CleaningTask[]
}

/* ---------- Nightclub ---------- */

export interface VenueZone {
  id: string
  name: string
  capacity: number
}

export interface VenueBar {
  id: string
  name: string
  zoneId: string
  /** Its stock location. */
  locationId: string
}

export interface VipTable {
  id: string
  areaId: string
  label: string
  seats: number
  shape: 'round' | 'square' | 'rect'
  x: number
  y: number
}

export interface VipPackage {
  id: string
  name: string
  /** A reference figure only. No spend is recorded or charged here (spec 1). */
  minimumSpend: number
  includes: string
  /** The largest party the package is sold for: a table needs at least this many seats. */
  guests: number
}

export type ClubEventStatus = 'planned' | 'announced' | 'on sale' | 'live' | 'closed' | 'reviewed'

export interface ClubEvent {
  id: string
  unitId: string
  name: string
  type: string
  /** The business date: an event that ends at 05:00 on Sunday belongs to Saturday. */
  businessDate: Date
  doorsAt: Date
  endsAt: Date
  status: ClubEventStatus
  performers: string[]
  capacity: number
  /** What the plan expects through the door. */
  expectedAttendance: number
  /** Share of capacity the night reaches or reached; drives every generated arrival. */
  fill: number
  promoterIds: string[]
  special: boolean
}

export interface GuestList {
  id: string
  eventId: string
  name: string
  type: 'general' | 'promoter' | 'birthday' | 'staff'
  promoterId?: string
  capacity: number
  closesAt: Date
}

export type GuestListEntryStatus = 'registered' | 'checked-in' | 'no-show' | 'cancelled'

export interface GuestListEntry {
  id: string
  eventId: string
  listId: string
  personId?: string
  name: string
  plusOnes: number
  promoterId?: string
  status: GuestListEntryStatus
  addedAt: Date
  checkedInAt?: Date
  checkedInBy?: string
}

export type VipReservationStatus = 'requested' | 'confirmed' | 'arrived' | 'completed' | 'no-show' | 'cancelled'

export interface VipReservation {
  id: string
  code: string
  eventId: string
  tableId: string
  personId?: string
  hostName: string
  phone: string
  partySize: number
  packageId: string
  status: VipReservationStatus
  promoterId?: string
  notes?: string
  createdAt: Date
  arrivedAt?: Date
  history: StatusEvent[]
}

export interface Promoter {
  id: string
  unitId: string
  name: string
  email: string
  phone: string
  since: Date
  /** EUR per guest who arrives. An estimate, never a payable amount (spec 2.3). */
  commissionPerArrival: number
  userId?: string
}

export interface TicketTier {
  id: string
  name: string
  price: number
  allocation: number
}

export interface TicketSale {
  tierId: string
  channel: string
  /** The calendar day the tickets were sold. */
  day: Date
  qty: number
}

export interface EventTicketing {
  eventId: string
  tiers: TicketTier[]
  sales: TicketSale[]
  /** Tickets scanned at the door, by tier. Always separate from sales. */
  scanned: Record<string, number>
  /** Scans by clock hour, counted from the doors hour. */
  scansByHour: number[]
  importedAt: Date
}

export interface EventBudgetLine {
  eventId: string
  category: string
  budget: number
  actual: number
}

export interface EventStockLine {
  itemId: string
  barId: string
  allocated: number
  /** Missing until the closing count is done. */
  returned?: number
}

export interface EventStock {
  eventId: string
  status: 'allocated' | 'reconciled' | 'not reconciled'
  reconciledAt?: Date
  lines: EventStockLine[]
}

export interface NightclubData {
  unitId: string
  capacity: number
  zones: VenueZone[]
  bars: VenueBar[]
  vipAreas: { id: string; name: string }[]
  vipTables: VipTable[]
  vipPackages: VipPackage[]
  events: ClubEvent[]
  guestLists: GuestList[]
  entries: GuestListEntry[]
  vipReservations: VipReservation[]
  promoters: Promoter[]
  ticketing: EventTicketing[]
  budgets: EventBudgetLine[]
  eventStock: EventStock[]
}
