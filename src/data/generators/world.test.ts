import { describe, expect, it } from 'vitest'

import { businessToday } from './gen'
import { buildWorld } from './world'

/** The spec's own example moment: Saturday 19 December 2026, 21:00. */
const ANCHOR = new Date(2026, 11, 19, 21, 0)
const DAY = 86_400_000
const world = buildWorld(ANCHOR)

const dayOffset = (date: Date) => Math.round((new Date(date.getFullYear(), date.getMonth(), date.getDate()).getTime() - world.today.getTime()) / DAY)
const within = (value: number, min: number, max: number, what: string) => {
  expect(value, what).toBeGreaterThanOrEqual(min)
  expect(value, what).toBeLessThanOrEqual(max)
}

/** Everything in a world as one string. The sales arrays are folded into a checksum. */
function fingerprint(value: unknown): string {
  return JSON.stringify(value, (_key, entry: unknown) => {
    if (entry instanceof Uint16Array) {
      let sum = 0
      for (let index = 0; index < entry.length; index++) sum = (sum * 31 + entry[index]) % 2_147_483_647
      return `${entry.length}:${sum}`
    }
    return entry
  })
}

describe('generators are deterministic and anchored to the demo clock (spec 7.1)', () => {
  it('builds the same world for the same moment', () => {
    expect(fingerprint(buildWorld(ANCHOR))).toBe(fingerprint(world))
  })

  it('builds a different world from a different seed', () => {
    const other = buildWorld(ANCHOR, 'another-seed')
    expect(other.people.map((person) => person.name)).not.toEqual(world.people.map((person) => person.name))
  })

  it('moves with the clock: the same shape, six months earlier', () => {
    const earlier = buildWorld(new Date(2026, 5, 10, 11, 0))
    expect(earlier.today).toEqual(new Date(2026, 5, 10))
    expect(earlier.units.map((unit) => unit.id)).toEqual(world.units.map((unit) => unit.id))
    const arrivals = earlier.hotels['hotel-navela'].reservations.map((reservation) => reservation.arrival.getTime())
    expect(Math.min(...arrivals)).toBeLessThan(earlier.today.getTime())
    expect(Math.max(...arrivals)).toBeGreaterThan(earlier.today.getTime() + 50 * DAY)
    for (const cube of Object.values(earlier.sales)) expect(cube.importedThrough <= earlier.anchor).toBe(true)
  })
})

describe('the sample organization (spec 7.2)', () => {
  it('has four companies and nine units, with the facts the generators need', () => {
    expect(world.group.name).toBe('Navela Group')
    expect(world.companies).toHaveLength(4)
    expect(world.units).toHaveLength(9)
    const hotel = world.hotels['hotel-navela']
    expect(hotel.rooms).toHaveLength(86)
    expect(new Set(hotel.rooms.map((room) => room.floor)).size).toBe(4)
    expect(Object.fromEntries(hotel.roomTypes.map((type) => [type.name, hotel.rooms.filter((room) => room.typeId === type.id).length]))).toEqual({ 'Standard Double': 40, 'Superior Sea View': 28, Family: 10, Suite: 8 })
    const seats = (unitId: string) => world.restaurants[unitId].tables.reduce((total, table) => total + table.seats, 0)
    expect(seats('navela-terrace')).toBe(60)
    expect(seats('sol')).toBe(70)
    expect(world.restaurants.sol.tables).toHaveLength(22)
    expect(seats('dim')).toBe(110)
    const club = world.nightclubs['klub-orbita']
    expect(club.capacity).toBe(900)
    expect(club.bars).toHaveLength(3)
    expect(club.vipTables).toHaveLength(24)
  })
})

describe('data sets and volumes (spec 7.3)', () => {
  const trading = world.units.filter((unit) => unit.industry !== 'hotel')

  it('imported sales: 90 days per food-and-beverage unit, by hour and product, with source and freshness', () => {
    expect(Object.keys(world.sales).sort()).toEqual(trading.map((unit) => unit.id).sort())
    for (const cube of Object.values(world.sales)) {
      expect(cube.days).toBe(90)
      expect(cube.qty).toHaveLength(90 * 24 * cube.productIds.length)
      expect(cube.source).toBe('POS import')
      expect(cube.importedThrough <= world.anchor).toBe(true)
      expect(cube.qty.some((qty) => qty > 0)).toBe(true)
    }
  })

  it('products: 40 to 80 per unit, recipes for most', () => {
    for (const unit of trading) {
      const products = world.products.filter((product) => product.unitId === unit.id)
      within(products.length, 40, 80, `${unit.id} products`)
      expect(products.filter((product) => product.recipeId).length / products.length, `${unit.id} recipes`).toBeGreaterThan(0.5)
    }
  })

  it('stock: 120 to 200 items per unit, in the stock locations of its pack, with movements and counts', () => {
    const kinds = (unitId: string) => new Set(world.stockLocations.filter((location) => location.unitId === unitId).map((location) => location.kind))
    for (const unit of world.units) {
      within(world.stockItems.filter((item) => item.unitId === unit.id).length, 120, 200, `${unit.id} stock items`)
      expect(world.stockMovements.some((movement) => movement.unitId === unit.id), `${unit.id} movements`).toBe(true)
      expect(world.stockCounts.some((count) => count.unitId === unit.id), `${unit.id} counts`).toBe(true)
    }
    expect([...kinds('hotel-navela')]).toEqual(expect.arrayContaining(['warehouse', 'department-store']))
    expect([...kinds('mlin-centar')]).toContain('stockroom')
    expect([...kinds('sol')]).toEqual(expect.arrayContaining(['kitchen-storage', 'cellar']))
    expect([...kinds('klub-orbita')]).toContain('bar')
  })

  it('procurement: 15 suppliers and 30 orders per company, some awaiting approval', () => {
    for (const company of world.companies) {
      expect(world.suppliers.filter((supplier) => supplier.companyId === company.id), company.id).toHaveLength(15)
      const orders = world.purchaseOrders.filter((order) => order.companyId === company.id)
      expect(orders, company.id).toHaveLength(30)
      expect(orders.filter((order) => order.status === 'awaiting-approval'), company.id).toHaveLength(2)
      expect(world.purchaseRequests.some((request) => world.units.find((unit) => unit.id === request.unitId)?.companyId === company.id)).toBe(true)
    }
  })

  it('team: 8 to 60 employees per unit, with at least two weeks of schedule', () => {
    for (const unit of world.units) {
      within(world.employees.filter((employee) => employee.unitId === unit.id).length, 8, 60, `${unit.id} employees`)
    }
    for (const unit of world.units.filter((entry) => entry.industry !== 'nightclub')) {
      const days = new Set(world.shifts.filter((shift) => shift.unitId === unit.id).map((shift) => dayOffset(shift.start)))
      expect(days.size, `${unit.id} scheduled days`).toBeGreaterThanOrEqual(14)
    }
    // The nightclub staffs its event nights only.
    expect(world.shifts.filter((shift) => shift.unitId === 'klub-orbita').every((shift) => shift.eventId)).toBe(true)
  })

  it('maintenance: 20 to 80 pieces of equipment per unit, some work orders overdue', () => {
    for (const unit of world.units) {
      within(world.equipment.filter((equipment) => equipment.unitId === unit.id).length, 20, 80, `${unit.id} equipment`)
      expect(world.workOrders.some((order) => order.unitId === unit.id), `${unit.id} work orders`).toBe(true)
    }
    expect(world.workOrders.filter((order) => order.status !== 'done' && order.dueAt < world.anchor).length).toBeGreaterThan(5)
  })

  it('people: 300 to 800 per unit, kept per company', () => {
    const companyOf = new Map(world.units.map((unit) => [unit.id, unit.companyId]))
    for (const unit of world.units) within(world.people.filter((person) => person.unitId === unit.id).length, 300, 800, `${unit.id} people`)
    for (const person of world.people) expect(person.companyId).toBe(companyOf.get(person.unitId))
  })

  it('hotel: reservations from -30 to +60 days at about 70% occupancy, with arrivals and departures now', () => {
    const hotel = world.hotels['hotel-navela']
    const offsets = hotel.reservations.map((reservation) => dayOffset(reservation.arrival))
    expect(Math.min(...offsets)).toBeLessThanOrEqual(-28)
    expect(Math.max(...offsets)).toBeGreaterThanOrEqual(55)
    expect(hotel.reservations.every((reservation) => dayOffset(reservation.departure) >= -30 && dayOffset(reservation.arrival) <= 60)).toBe(true)

    const occupancy = (from: number, to: number) => {
      let sold = 0
      for (let offset = from; offset < to; offset++) {
        sold += hotel.reservations.filter((reservation) => !['cancelled', 'no-show'].includes(reservation.status) && dayOffset(reservation.arrival) <= offset && dayOffset(reservation.departure) > offset).length
      }
      return sold / ((to - from) * hotel.rooms.length)
    }
    // The nights slept and the week ahead sit at about 70%. Further ahead the
    // house is still filling, as a real booking chart is.
    within(occupancy(-30, 7), 0.64, 0.76, 'occupancy, past month and the week ahead')
    within(occupancy(30, 60), 0.3, 0.6, 'occupancy on the books, one to two months ahead')

    expect(hotel.reservations.filter((reservation) => dayOffset(reservation.arrival) === 0 && ['booked', 'confirmed'].includes(reservation.status)).length, 'arrivals still expected').toBeGreaterThanOrEqual(3)
    expect(hotel.reservations.filter((reservation) => dayOffset(reservation.departure) === 0 && reservation.status === 'in-house').length, 'departures still in the house').toBeGreaterThanOrEqual(3)
    expect(hotel.folioLines.length).toBeGreaterThan(1000)
    expect(hotel.housekeeping.some((task) => dayOffset(task.date) === 0)).toBe(true)
    expect(hotel.standards).toHaveLength(hotel.roomTypes.length * 2)
  })

  it('restaurant: reservations from -30 to +14 days, floor plan, prep, temperature logs and a dinner service now', () => {
    for (const unitId of ['sol', 'dim', 'navela-terrace']) {
      const restaurant = world.restaurants[unitId]
      const offsets = restaurant.reservations.map((reservation) => dayOffset(reservation.at))
      expect(Math.min(...offsets), unitId).toBe(-30)
      expect(Math.max(...offsets), unitId).toBe(14)
      expect(restaurant.tables.every((table) => table.x >= 0 && table.x <= 100 && table.y >= 0 && table.y <= 100)).toBe(true)
      expect(restaurant.prepTasks.length, unitId).toBeGreaterThan(0)
      expect(restaurant.temperatureLogs.length, unitId).toBeGreaterThan(0)
      const dinner = restaurant.services.find((service) => service.name === 'Dinner')
      expect(dinner, unitId).toBeDefined()
      expect(restaurant.reservations.filter((reservation) => dayOffset(reservation.at) === 0 && reservation.serviceId === dinner?.id).length, `${unitId} dinner reservations today`).toBeGreaterThan(5)
    }
    // At 21:00 the dinner service is running: parties are at tables and people are waiting.
    expect(world.restaurants.sol.seatings.filter((seating) => !seating.releasedAt).length).toBeGreaterThan(3)
    expect(world.restaurants.sol.waitlist.some((entry) => entry.status === 'waiting')).toBe(true)
  })

  it('nightclub: events from -8 to +4 weeks, guest lists, VIP, promoters, tickets and incidents', () => {
    const club = world.nightclubs['klub-orbita']
    const offsets = club.events.map((event) => dayOffset(event.businessDate))
    expect(Math.min(...offsets)).toBeLessThanOrEqual(-50)
    expect(Math.min(...offsets)).toBeGreaterThanOrEqual(-56)
    expect(Math.max(...offsets)).toBeGreaterThanOrEqual(22)
    expect(Math.max(...offsets)).toBeLessThanOrEqual(28)
    for (const event of club.events.filter((entry) => !entry.special)) expect([4, 5, 6]).toContain(event.businessDate.getDay())
    expect(club.guestLists.length).toBeGreaterThan(club.events.length)
    expect(club.entries.length).toBeGreaterThan(1000)
    expect(club.vipReservations.length).toBeGreaterThan(100)
    expect(club.promoters.length).toBeGreaterThanOrEqual(6)
    expect(club.ticketing).toHaveLength(club.events.length)
    expect(world.incidents.some((incident) => incident.unitId === 'klub-orbita' && incident.restricted)).toBe(true)
  })

  it('tasks, checklists, feedback and campaigns fill their lists in every unit', () => {
    for (const unit of world.units) {
      expect(world.tasks.filter((task) => task.unitId === unit.id).length, `${unit.id} tasks`).toBeGreaterThanOrEqual(8)
      expect(world.checklistTemplates.some((template) => template.unitId === unit.id), `${unit.id} checklists`).toBe(true)
      expect(world.checklistRuns.some((run) => run.unitId === unit.id), `${unit.id} checklist runs`).toBe(true)
      expect(world.feedback.filter((entry) => entry.unitId === unit.id).length, `${unit.id} feedback`).toBeGreaterThanOrEqual(50)
      expect(world.campaigns.filter((campaign) => campaign.unitId === unit.id).length, `${unit.id} campaigns`).toBeGreaterThanOrEqual(3)
      expect(world.segments.filter((segment) => segment.unitId === unit.id).length, `${unit.id} segments`).toBeGreaterThanOrEqual(5)
    }
  })
})

describe('the nightclub business day runs 18:00 to 06:00 (spec 7.3)', () => {
  const MOMENTS: [label: string, at: Date, businessDate: Date][] = [
    ['Saturday 21:00', new Date(2026, 11, 19, 21, 0), new Date(2026, 11, 19)],
    ['Sunday 02:30, still Saturday night', new Date(2026, 11, 20, 2, 30), new Date(2026, 11, 19)],
    ['Monday 09:30, no regular event', new Date(2026, 11, 14, 9, 30), new Date(2026, 11, 14)],
    ['Thursday 00:10, still Wednesday night', new Date(2026, 2, 5, 0, 10), new Date(2026, 2, 4)],
  ]

  it.each(MOMENTS)('an event exists on the business date at %s', (_label, at, businessDate) => {
    const built = at.getTime() === ANCHOR.getTime() ? world : buildWorld(at)
    const unit = built.units.find((entry) => entry.id === 'klub-orbita')
    if (!unit) throw new Error('Klub Orbita is missing')
    expect(businessToday(unit, at)).toEqual(businessDate)
    const tonight = built.nightclubs['klub-orbita'].events.filter((event) => event.businessDate.getTime() === businessDate.getTime())
    expect(tonight).toHaveLength(1)
    // It opens in the evening of its business date and closes the next morning.
    expect(tonight[0].doorsAt.getDate()).toBe(businessDate.getDate())
    expect(tonight[0].endsAt.getTime()).toBeGreaterThan(businessDate.getTime() + DAY)
    expect(tonight[0].endsAt.getTime()).toBeLessThanOrEqual(businessDate.getTime() + DAY + 6 * 3_600_000)
  })

  it('sales after midnight are stored under the night they belong to', () => {
    const sunday = buildWorld(new Date(2026, 11, 20, 2, 30))
    const cube = sunday.sales['klub-orbita']
    const lastDay = cube.days - 1
    // Day index 89 is Saturday; its hours 0 to 2 hold the first hours of Sunday.
    expect(new Date(cube.firstDay.getTime()).getDay()).toBe(new Date(2026, 11, 19 - 89).getDay())
    const products = cube.productIds.length
    let afterMidnight = 0
    for (let hour = 0; hour < 2; hour++) for (let product = 0; product < products; product++) afterMidnight += cube.qty[(lastDay * 24 + hour) * products + product]
    expect(afterMidnight).toBeGreaterThan(0)
  })
})
