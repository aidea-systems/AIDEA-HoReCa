import type { SeedCompany, SeedGroup, SeedUnit } from '../types/organization'

/**
 * The sample organization (spec 7.2). All names are invented. Rename them here
 * before the meeting. Keep the ids: the demo users in ./users.ts, the planted
 * stories and the tests refer to them.
 */
export const SEED_GROUP: SeedGroup = { id: 'navela-group', name: 'Navela Group' }

export const SEED_COMPANIES: SeedCompany[] = [
  { id: 'navela-hotels', name: 'Navela Hotels d.o.o.', city: 'Split' },
  { id: 'mlin-coffee', name: 'Mlin Coffee d.o.o.', city: 'Zagreb' },
  { id: 'sol-i-dim', name: 'Sol i Dim d.o.o.', city: 'Zagreb' },
  { id: 'orbita-events', name: 'Orbita Events d.o.o.', city: 'Zagreb' },
]

const CALENDAR_DAY = { startHour: 0, endHour: 24 }

const CAFE_DEPARTMENTS = ['Management', 'Bar', 'Kitchen']
const RESTAURANT_DEPARTMENTS = ['Management', 'Service', 'Kitchen', 'Bar']

export const SEED_UNITS: SeedUnit[] = [
  {
    id: 'hotel-navela',
    code: 'HN',
    name: 'Hotel Navela',
    city: 'Split',
    address: 'Obala lavande 12, 21000 Split',
    companyId: 'navela-hotels',
    industry: 'hotel',
    businessDay: CALENDAR_DAY,
    opens: 0,
    closes: 24,
    departments: ['Management', 'Front office', 'Housekeeping', 'Maintenance', 'Sales', 'Finance', 'Security'],
    hotel: {
      // 86 rooms on 4 floors: Standard Double 40, Superior Sea View 28, Family 10, Suite 8.
      roomTypes: [
        { id: 'standard-double', name: 'Standard Double', capacity: 2, rate: 118 },
        { id: 'superior-sea-view', name: 'Superior Sea View', capacity: 2, rate: 164 },
        { id: 'family', name: 'Family', capacity: 4, rate: 198 },
        { id: 'suite', name: 'Suite', capacity: 3, rate: 289 },
      ],
      floors: [
        { floor: 1, rooms: [{ typeId: 'standard-double', count: 22 }] },
        { floor: 2, rooms: [{ typeId: 'standard-double', count: 18 }, { typeId: 'family', count: 4 }] },
        { floor: 3, rooms: [{ typeId: 'superior-sea-view', count: 14 }, { typeId: 'family', count: 6 }, { typeId: 'suite', count: 1 }] },
        { floor: 4, rooms: [{ typeId: 'superior-sea-view', count: 14 }, { typeId: 'suite', count: 7 }] },
      ],
    },
  },
  {
    id: 'navela-terrace',
    code: 'NT',
    name: 'Navela Terrace',
    city: 'Split',
    address: 'Obala lavande 12, 21000 Split',
    companyId: 'navela-hotels',
    industry: 'restaurant',
    parentUnitId: 'hotel-navela',
    businessDay: CALENDAR_DAY,
    opens: 7,
    closes: 22.5,
    departments: RESTAURANT_DEPARTMENTS,
    itemsPerDay: 420,
    restaurant: {
      // 60 seats, breakfast and dinner.
      areas: [
        { id: 'dining-room', name: 'Dining room', tables: [2, 2, 4, 4, 4, 4, 4, 4, 6] },
        { id: 'terrace', name: 'Terrace', tables: [2, 2, 2, 4, 4, 4, 4, 4] },
      ],
      services: [
        { id: 'breakfast', name: 'Breakfast', from: 7, to: 10.5 },
        { id: 'dinner', name: 'Dinner', from: 18.5, to: 22.5 },
      ],
      spend: { breakfast: 14, dinner: 42 },
    },
  },
  {
    id: 'lobby-bar',
    code: 'LB',
    name: 'Lobby Bar',
    city: 'Split',
    address: 'Obala lavande 12, 21000 Split',
    companyId: 'navela-hotels',
    industry: 'cafe',
    parentUnitId: 'hotel-navela',
    businessDay: CALENDAR_DAY,
    opens: 7,
    closes: 23,
    departments: ['Management', 'Bar'],
    itemsPerDay: 340,
    barMenu: true,
    seats: 38,
  },
  {
    id: 'mlin-centar',
    code: 'MC',
    name: 'Mlin Centar',
    city: 'Zagreb',
    address: 'Ilica 48, 10000 Zagreb',
    companyId: 'mlin-coffee',
    industry: 'cafe',
    businessDay: CALENDAR_DAY,
    opens: 7,
    closes: 21,
    departments: CAFE_DEPARTMENTS,
    // Busiest of the three.
    itemsPerDay: 980,
    seats: 64,
  },
  {
    id: 'mlin-jarun',
    code: 'MJ',
    name: 'Mlin Jarun',
    city: 'Zagreb',
    address: 'Jarunska 21, 10000 Zagreb',
    companyId: 'mlin-coffee',
    industry: 'cafe',
    businessDay: CALENDAR_DAY,
    opens: 7,
    closes: 20,
    departments: CAFE_DEPARTMENTS,
    itemsPerDay: 690,
    seats: 52,
  },
  {
    id: 'mlin-maksimir',
    code: 'MM',
    name: 'Mlin Maksimir',
    city: 'Zagreb',
    address: 'Maksimirska 96, 10000 Zagreb',
    companyId: 'mlin-coffee',
    industry: 'cafe',
    businessDay: CALENDAR_DAY,
    opens: 7,
    closes: 20,
    departments: CAFE_DEPARTMENTS,
    itemsPerDay: 610,
    seats: 44,
  },
  {
    id: 'sol',
    code: 'SO',
    name: 'Sol',
    city: 'Zagreb',
    address: 'Tkalčićeva 31, 10000 Zagreb',
    companyId: 'sol-i-dim',
    industry: 'restaurant',
    businessDay: CALENDAR_DAY,
    opens: 12,
    closes: 23,
    departments: RESTAURANT_DEPARTMENTS,
    itemsPerDay: 540,
    restaurant: {
      // 70 seats, 22 tables, lunch and dinner.
      areas: [
        { id: 'dining-room', name: 'Dining room', tables: [2, 2, 2, 2, 4, 4, 4, 4, 4, 4, 4, 4, 4] },
        { id: 'terrace', name: 'Terrace', tables: [2, 2, 4, 4, 4, 4] },
        { id: 'bar', name: 'Bar', tables: [2, 2, 2] },
      ],
      services: [
        { id: 'lunch', name: 'Lunch', from: 12, to: 15.5 },
        { id: 'dinner', name: 'Dinner', from: 18, to: 23 },
      ],
      spend: { lunch: 26, dinner: 48 },
    },
  },
  {
    id: 'dim',
    code: 'DI',
    name: 'Dim',
    city: 'Rovinj',
    address: 'Obala palih boraca 7, 52210 Rovinj',
    companyId: 'sol-i-dim',
    industry: 'restaurant',
    businessDay: CALENDAR_DAY,
    opens: 12,
    closes: 23,
    departments: RESTAURANT_DEPARTMENTS,
    itemsPerDay: 620,
    seasonal: true,
    restaurant: {
      // 110 seats with terrace, seasonal.
      areas: [
        { id: 'dining-room', name: 'Dining room', tables: [2, 2, 4, 4, 4, 4, 4, 4, 4, 6, 6, 6] },
        { id: 'terrace', name: 'Terrace', tables: [2, 2, 2, 2, 4, 4, 4, 4, 4, 4, 4, 6, 6, 6] },
        { id: 'bar', name: 'Bar', tables: [2, 2, 2] },
      ],
      services: [
        { id: 'lunch', name: 'Lunch', from: 12, to: 15.5 },
        { id: 'dinner', name: 'Dinner', from: 18, to: 23 },
      ],
      spend: { lunch: 28, dinner: 52 },
    },
  },
  {
    id: 'klub-orbita',
    code: 'KO',
    name: 'Klub Orbita',
    city: 'Zagreb',
    address: 'Savska cesta 160, 10000 Zagreb',
    companyId: 'orbita-events',
    industry: 'nightclub',
    // The business day runs 18:00 to 06:00 (spec 7.3).
    businessDay: { startHour: 18, endHour: 6 },
    opens: 20,
    closes: 29,
    departments: ['Management', 'Bar', 'Door', 'Security', 'Floor', 'Technical'],
    itemsPerDay: 3400,
    nightclub: {
      // Capacity 900; Main Floor and Terrace; 3 bars; 24 VIP tables; events Thursday to Saturday.
      capacity: 900,
      zones: [
        { id: 'main-floor', name: 'Main Floor', capacity: 650 },
        { id: 'terrace', name: 'Terrace', capacity: 250 },
      ],
      bars: [
        { id: 'main-bar', name: 'Main Bar', zoneId: 'main-floor' },
        { id: 'terrace-bar', name: 'Terrace Bar', zoneId: 'terrace' },
        { id: 'vip-bar', name: 'VIP Bar', zoneId: 'main-floor' },
      ],
      vipAreas: [
        { id: 'main-vip', name: 'Main Floor VIP', zoneId: 'main-floor', tables: 14 },
        { id: 'terrace-vip', name: 'Terrace VIP', zoneId: 'terrace', tables: 10 },
      ],
      eventWeekdays: [4, 5, 6],
      doors: 20,
      close: 29,
    },
  },
]
