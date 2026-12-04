import { ROOM_STANDARD_ITEMS } from '../seed/catalogue'
import { HOTEL_CHANNELS, HOTEL_REQUESTS, LOST_PROPERTY, MINIBAR_CHARGES, RATE_PLANS } from '../seed/reference'
import type {
  FolioDepartment,
  HotelData,
  HotelReservation,
  HotelReservationStatus,
  HousekeepingTask,
  Room,
  RoomStandard,
} from '../types/industry'
import type { SeedUnit } from '../types/organization'
import type { Employee } from '../types/shared'
import { atHour, dayAt, hoursBefore, minutesBefore, round, type Gen } from './gen'
import { staffOf } from './people'
import { PLANTED } from './planted'
import type { Rng } from './rng'

/** Reservations are kept for this window around today (spec 7.3). */
export const HOTEL_WINDOW = { from: -30, to: 60 }

/** What one clean of a room uses, by room type (hotel PRD 6.2). Illustrative. Order follows ROOM_STANDARD_ITEMS. */
const STANDARD_QTY: Record<string, { checkout: number[]; stayover: number[] }> = {
  'standard-double': { checkout: [2, 2, 2, 2, 2, 2, 2, 0, 0], stayover: [1, 1, 1, 1, 2, 2, 1, 0, 0] },
  'superior-sea-view': { checkout: [2, 2, 2, 2, 2, 4, 2, 2, 2], stayover: [1, 1, 1, 1, 2, 2, 1, 0, 1] },
  family: { checkout: [4, 4, 3, 3, 4, 4, 4, 0, 0], stayover: [2, 2, 1, 2, 4, 4, 2, 0, 0] },
  suite: { checkout: [3, 3, 3, 3, 3, 6, 4, 3, 3], stayover: [2, 2, 2, 2, 3, 4, 2, 0, 1] },
}

function standardsOf(unit: SeedUnit): RoomStandard[] {
  const standards: RoomStandard[] = []
  for (const type of unit.hotel?.roomTypes ?? []) {
    for (const taskType of ['checkout', 'stayover'] as const) {
      const qty = STANDARD_QTY[type.id]?.[taskType] ?? []
      const items: Record<string, number> = {}
      ROOM_STANDARD_ITEMS.forEach((key, index) => {
        if (qty[index]) items[key] = qty[index]
      })
      standards.push({ roomTypeId: type.id, taskType, items })
    }
  }
  return standards
}

interface Stay {
  room: Room
  /** Day offsets from today. */
  arrival: number
  departure: number
}

const stayLength = (rng: Rng) => rng.weighted([[1, 0.12], [2, 0.25], [3, 0.25], [4, 0.16], [5, 0.1], [6, 0.05], [7, 0.07]])
const gapNights = (rng: Rng) => rng.weighted([[0, 0.38], [1, 0.27], [2, 0.15], [3, 0.1], [4, 0.05], [6, 0.05]])

/** Rooms are booked one after another, room by room, to land at about 70% occupancy. */
function planStays(rng: Rng, rooms: Room[]): Stay[] {
  const stays: Stay[] = []
  for (const room of rooms) {
    let day = HOTEL_WINDOW.from - rng.int(0, 6)
    for (;;) {
      const arrival = day + gapNights(rng)
      const departure = arrival + stayLength(rng)
      day = departure
      if (arrival > HOTEL_WINDOW.to) break
      if (departure < HOTEL_WINDOW.from) continue
      // Bookings thin out the further ahead they are.
      const keep = arrival <= 7 ? 1 : 1 - (0.55 * (arrival - 7)) / (HOTEL_WINDOW.to - 7)
      const drawn = rng.next()
      if (drawn >= keep) continue
      // Room 304 is out of order from four days ago until the part arrives (spec 7.4).
      if (room.number === PLANTED.hotel.roomOutOfOrder && arrival < 5 && departure > -4) continue
      stays.push({ room, arrival, departure })
    }
  }
  return stays
}

const FOLIO_EXTRAS: [department: FolioDepartment, chance: number, describe: (rng: Rng) => [string, number]][] = [
  ['Minibar', 0.18, (rng) => rng.pick(MINIBAR_CHARGES)],
  ['Restaurant', 0.22, (rng) => ['Navela Terrace: dinner', round(rng.float(34, 96), 2)]],
  ['Bar', 0.2, (rng) => ['Lobby Bar', round(rng.float(6, 32), 2)]],
  ['Laundry', 0.04, (rng) => ['Laundry service', round(rng.float(12, 28), 2)]],
  ['Other', 0.03, () => ['Parking', 12]],
]

function buildHotel(gen: Gen, unit: SeedUnit): HotelData {
  const rng = gen.rng.fork(`hotel/${unit.id}`)
  const facts = unit.hotel
  if (!facts) throw new Error(`${unit.name} has no hotel facts`)
  const { anchor, today } = gen

  /* ----- Rooms ----- */
  const rooms: Room[] = []
  for (const floor of facts.floors) {
    let position = 1
    for (const group of floor.rooms) {
      for (let index = 0; index < group.count; index++) {
        const number = `${floor.floor}${String(position++).padStart(2, '0')}`
        rooms.push({ id: `room-${unit.code}-${number}`, unitId: unit.id, number, floor: floor.floor, typeId: group.typeId, status: 'inspected' })
      }
    }
  }
  const roomTypes = facts.roomTypes.map((type) => ({ ...type, count: rooms.filter((room) => room.typeId === type.id).length }))
  const typeById = new Map(facts.roomTypes.map((type) => [type.id, type]))

  /* ----- Reservations ----- */
  const frontOffice = staffOf(gen, unit.id, 'Front office')
  const desk = (pick: Rng) => (frontOffice.length > 0 ? pick.pick(frontOffice).name : 'Front office')
  const guests = rng.shuffle(gen.world.people.filter((person) => person.unitId === unit.id))

  const stays = planStays(rng, rooms).sort((a, b) => a.arrival - b.arrival || a.room.number.localeCompare(b.room.number))

  // What the clock says about today's departures and arrivals.
  const checkOutHour = new Map<Stay, number>()
  const arrivalHour = new Map<Stay, number>()
  for (const stay of stays) {
    if (stay.departure === 0) checkOutHour.set(stay, rng.float(7, 11.6))
    if (stay.arrival === 0) arrivalHour.set(stay, rng.weighted([[13, 1], [14, 3], [15, 4], [16, 4], [17, 3], [18, 3], [19, 2], [20, 2], [21, 1], [22, 1]]) + rng.float(0, 0.95))
  }
  const dueOut = stays.filter((stay) => stay.departure === 0)
  const arriving = stays.filter((stay) => stay.arrival === 0)
  const leavesToday = new Map(dueOut.map((stay) => [stay.room.id, stay]))
  const arrivesToday = new Set(arriving.map((stay) => stay.room.id))

  // Whatever the time, the front desk has work: three guests still to leave and three still to arrive (spec 7.3).
  const lateLeavers = new Set(
    dueOut
      .filter((stay) => !arrivesToday.has(stay.room.id))
      .sort((a, b) => (checkOutHour.get(b) ?? 0) - (checkOutHour.get(a) ?? 0))
      .slice(0, 3),
  )
  const lateArrivals = new Set(
    arriving
      .filter((stay) => !leavesToday.has(stay.room.id))
      .sort((a, b) => (arrivalHour.get(b) ?? 0) - (arrivalHour.get(a) ?? 0))
      .slice(0, 3),
  )

  const checkedOutAt = new Map<Stay, Date>()
  const checkedInAt = new Map<Stay, Date>()
  for (const stay of dueOut) {
    const at = atHour(today, checkOutHour.get(stay) ?? 10)
    if (at <= anchor && !lateLeavers.has(stay)) checkedOutAt.set(stay, at)
  }
  for (const stay of arriving) {
    let hour = arrivalHour.get(stay) ?? 15
    const previous = leavesToday.get(stay.room.id)
    if (previous) {
      // The room has to be vacated and cleaned first.
      const freed = checkedOutAt.get(previous)
      if (!freed) continue
      hour = Math.max(hour, (freed.getTime() - today.getTime()) / 3_600_000 + 2)
      arrivalHour.set(stay, hour)
    }
    const at = atHour(today, hour)
    if (at <= anchor && !lateArrivals.has(stay)) checkedInAt.set(stay, at)
  }

  const reservations: HotelReservation[] = []
  const stayOf = new Map<string, Stay>()
  let sequence = 0

  const book = (arrival: number, nights: number, typeId: string, status: HotelReservationStatus, stay?: Stay): HotelReservation => {
    const type = typeById.get(typeId)
    if (!type) throw new Error(`Unknown room type ${typeId}`)
    const person = guests[sequence % guests.length]
    const arrivalDate = dayAt(today, arrival)
    let channel = rng.weighted(HOTEL_CHANNELS)
    if (channel === 'Walk-in' && arrival !== 0) channel = 'Phone and email'
    const plan = channel === 'Corporate' ? RATE_PLANS[3] : rng.weighted([[RATE_PLANS[0], 0.5], [RATE_PLANS[1], 0.28], [RATE_PLANS[2], 0.17], [RATE_PLANS[3], 0.05]])
    const weekend = arrivalDate.getDay() === 5 || arrivalDate.getDay() === 6 ? 1.08 : 1
    const eta = atHour(arrivalDate, stay ? (arrivalHour.get(stay) ?? rng.float(13, 21)) : rng.float(13, 21))

    const lead = channel === 'Walk-in' ? 0 : rng.weighted([[1, 2], [3, 3], [7, 4], [14, 5], [30, 5], [60, 3], [90, 1]]) + rng.int(0, 6)
    let createdAt = atHour(dayAt(arrivalDate, -lead), rng.float(8, 21))
    if (channel === 'Walk-in') createdAt = minutesBefore(eta, 10)
    else if (createdAt > hoursBefore(anchor, 2)) createdAt = minutesBefore(anchor, rng.int(180, 20 * 1440))
    if (createdAt > eta) createdAt = hoursBefore(eta, 3)

    const family = typeId === 'family'
    const reservation: HotelReservation = {
      id: gen.id('res', unit.code),
      code: `${unit.code}-${24000 + ++sequence}`,
      unitId: unit.id,
      personId: person.id,
      guestName: person.name,
      adults: family || typeId === 'suite' ? 2 : rng.chance(0.74) ? 2 : 1,
      children: family ? rng.int(1, 2) : typeId === 'suite' && rng.chance(0.2) ? 1 : 0,
      roomTypeId: typeId,
      roomId: stay?.room.id,
      arrival: arrivalDate,
      departure: dayAt(today, arrival + nights),
      ratePlanId: plan.id,
      rate: Math.round(type.rate * (1 + plan.adjustPct / 100) * weekend * rng.float(0.94, 1.08)),
      channel,
      status,
      createdAt,
      eta,
      requests: rng.chance(0.22) ? rng.pick(HOTEL_REQUESTS) : undefined,
      history: [{ status: 'booked', at: createdAt, by: channel }],
    }
    if (status !== 'booked') reservation.history.push({ status: 'confirmed', at: new Date(createdAt.getTime() + rng.int(5, 600) * 60_000), by: channel === 'Walk-in' ? desk(rng) : 'Reservations' })
    reservations.push(reservation)
    return reservation
  }

  for (const stay of stays) {
    const nights = stay.departure - stay.arrival
    let status: HotelReservationStatus
    if (stay.departure < 0 || checkedOutAt.has(stay)) status = 'checked-out'
    else if (stay.arrival < 0 || checkedInAt.has(stay)) status = 'in-house'
    else status = stay.arrival > 0 && rng.chance(0.14) ? 'booked' : 'confirmed'

    const reservation = book(stay.arrival, nights, stay.room.typeId, status, stay)
    stayOf.set(reservation.id, stay)
    if (status === 'in-house' || status === 'checked-out') {
      reservation.checkedInAt = checkedInAt.get(stay) ?? atHour(reservation.arrival, rng.float(13.2, 21.5))
      reservation.history.push({ status: 'in-house', at: reservation.checkedInAt, by: desk(rng) })
    }
    if (status === 'checked-out') {
      reservation.checkedOutAt = checkedOutAt.get(stay) ?? atHour(reservation.departure, rng.float(7, 11.6))
      reservation.history.push({ status: 'checked-out', at: reservation.checkedOutAt, by: desk(rng) })
    }
  }

  // Bookings that never became stays: cancellations across the window, and a few past no-shows.
  for (let offset = HOTEL_WINDOW.from; offset <= HOTEL_WINDOW.to; offset++) {
    const extras = rng.weighted([[0, 0.45], [1, 0.4], [2, 0.15]])
    for (let index = 0; index < extras; index++) {
      const noShow = offset < 0 && rng.chance(0.3)
      const type = rng.weighted(roomTypes.map((entry) => [entry.id, entry.count] as const))
      const reservation = book(offset, stayLength(rng), type, noShow ? 'no-show' : 'cancelled')
      const at = noShow
        ? atHour(dayAt(reservation.arrival, 1), 6)
        : new Date(Math.min(anchor.getTime() - 3_600_000, reservation.createdAt.getTime() + rng.int(1, 12) * 86_400_000))
      reservation.history.push({ status: reservation.status, at: at < reservation.createdAt ? reservation.createdAt : at, by: noShow ? 'Night audit' : reservation.channel })
    }
  }
  reservations.sort((a, b) => a.arrival.getTime() - b.arrival.getTime() || a.code.localeCompare(b.code))

  /* ----- Guest bills ----- */
  const folioLines: HotelData['folioLines'] = []
  const payments: HotelData['payments'] = []
  for (const reservation of reservations) {
    const stay = stayOf.get(reservation.id)
    if (!stay) continue
    const nights = stay.departure - stay.arrival
    const roomTotal = reservation.rate * nights
    if (reservation.ratePlanId === 'non-refundable') {
      payments.push({ id: gen.id('pay', unit.code), reservationId: reservation.id, at: reservation.createdAt, method: 'card', amount: roomTotal, kind: 'deposit' })
    } else if (rng.chance(0.35)) {
      payments.push({ id: gen.id('pay', unit.code), reservationId: reservation.id, at: reservation.createdAt, method: rng.chance(0.7) ? 'card' : 'bank transfer', amount: reservation.rate, kind: 'deposit' })
    }
    if (reservation.status !== 'in-house' && reservation.status !== 'checked-out') continue

    // The night audit posts each night that has been slept.
    let charged = 0
    const post = (date: Date, department: FolioDepartment, description: string, amount: number) => {
      folioLines.push({ id: gen.id('fl', unit.code), reservationId: reservation.id, date, department, description, amount })
      charged += amount
    }
    for (let night = stay.arrival; night < Math.min(stay.departure, 0); night++) {
      const date = dayAt(today, night)
      post(date, 'Room', `Room ${stay.room.number}, ${typeById.get(stay.room.typeId)?.name ?? 'room'}`, reservation.rate)
      post(date, 'Tourist tax', `Tourist tax, ${reservation.adults} ${reservation.adults === 1 ? 'adult' : 'adults'}`, round(1.6 * reservation.adults, 2))
      for (const [department, chance, describe] of FOLIO_EXTRAS) {
        if (department === 'Restaurant' && reservation.ratePlanId === 'half-board') continue
        if (!rng.chance(chance)) continue
        const [description, amount] = describe(rng)
        post(date, department, description, amount)
      }
    }
    if (reservation.status === 'checked-out' && reservation.checkedOutAt) {
      const paid = payments.filter((payment) => payment.reservationId === reservation.id).reduce((total, payment) => total + payment.amount, 0)
      const balance = round(charged - paid, 2)
      if (balance > 0) {
        payments.push({ id: gen.id('pay', unit.code), reservationId: reservation.id, at: reservation.checkedOutAt, method: rng.weighted([['card', 0.7], ['cash', 0.15], ['bank transfer', 0.15]]), amount: balance, kind: 'payment' })
      }
    }
  }

  /* ----- Housekeeping ----- */
  const standards = standardsOf(unit)
  const standardFor = (typeId: string, taskType: HousekeepingTask['type']) => standards.find((entry) => entry.roomTypeId === typeId && entry.taskType === taskType)?.items ?? {}
  const housekeeping = staffOf(gen, unit.id, 'Housekeeping')
  const persona = housekeeping.find((employee) => employee.userId)
  const attendants = [...(persona ? [persona] : []), ...housekeeping.filter((employee) => !employee.userId && employee.jobTitle === 'Room attendant')]
  const supervisor = housekeeping.find((employee) => employee.jobTitle === 'Housekeeping supervisor')?.name ?? 'Housekeeping supervisor'

  const tasks: HousekeepingTask[] = []
  const todays: HousekeepingTask[] = []
  for (const reservation of reservations) {
    const stay = stayOf.get(reservation.id)
    if (!stay) continue
    for (let offset = Math.max(stay.arrival + 1, HOTEL_WINDOW.from); offset <= Math.min(stay.departure, 0); offset++) {
      const type: HousekeepingTask['type'] = offset === stay.departure ? 'checkout' : 'stayover'
      // A departure clean is created when the guest checks out (spec 7.5), so a guest still in the room has none yet.
      if (offset === 0 && type === 'checkout' && reservation.status !== 'checked-out') continue
      const date = dayAt(today, offset)
      const task: HousekeepingTask = {
        id: gen.id('hk', unit.code),
        unitId: unit.id,
        roomId: stay.room.id,
        date,
        type,
        status: 'pending',
        priority: false,
        reservationId: reservation.id,
      }
      if (offset < 0) {
        const attendant: Employee | undefined = attendants.length > 0 ? rng.pick(attendants) : undefined
        task.assigneeId = attendant?.id
        task.status = 'inspected'
        task.startedAt = atHour(date, rng.float(8.5, 14.5))
        task.completedAt = new Date(task.startedAt.getTime() + rng.int(type === 'checkout' ? 28 : 14, type === 'checkout' ? 46 : 24) * 60_000)
        task.inspectedAt = new Date(task.completedAt.getTime() + rng.int(10, 90) * 60_000)
        task.consumables = { ...standardFor(stay.room.typeId, type) }
      } else {
        todays.push(task)
      }
      tasks.push(task)
    }
  }

  // Today: each attendant works through a section, floor by floor, from 08:00 to 15:30.
  const roomById = new Map(rooms.map((room) => [room.id, room]))
  const occupiedByArrival = new Set(arriving.filter((stay) => checkedInAt.has(stay)).map((stay) => stay.room.id))
  todays.sort((a, b) => (roomById.get(a.roomId)?.number ?? '').localeCompare(roomById.get(b.roomId)?.number ?? ''))
  const roster = attendants.slice(0, Math.min(attendants.length, 8))
  const perAttendant = Math.max(1, Math.ceil(todays.length / Math.max(1, roster.length)))
  todays.forEach((task, index) => {
    const attendant = roster[Math.min(roster.length - 1, Math.floor(index / perAttendant))]
    const position = index % perAttendant
    const start = atHour(today, 8 + (position * 7.5) / perAttendant)
    const end = new Date(start.getTime() + (task.type === 'checkout' ? 36 : 20) * 60_000)
    task.assigneeId = attendant?.id
    // The room of a guest who arrives after a same-day departure comes first.
    task.priority = task.type === 'checkout' && arrivesToday.has(task.roomId)
    // The demo housekeeper always has rooms left to do.
    const keepOpen = attendant !== undefined && attendant === persona && position >= perAttendant - 2
    if (occupiedByArrival.has(task.roomId) || (end <= anchor && !keepOpen)) {
      task.status = occupiedByArrival.has(task.roomId) || new Date(end.getTime() + 40 * 60_000) <= anchor ? 'inspected' : 'done'
      task.startedAt = start
      task.completedAt = end
      if (task.status === 'inspected') task.inspectedAt = new Date(end.getTime() + 40 * 60_000)
      task.consumables = { ...standardFor(roomById.get(task.roomId)?.typeId ?? '', task.type) }
    } else if (start <= anchor && !keepOpen) {
      task.status = 'in-progress'
      task.startedAt = start
    }
  })

  // Shampoo on floor 3 runs 18% above the standard; the other floors stay close to it (spec 7.4).
  const story = PLANTED.hotel.shampoo
  for (const floor of facts.floors) {
    const recorded = tasks.filter((task) => task.consumables && roomById.get(task.roomId)?.floor === floor.floor && (task.consumables[story.itemKey] ?? 0) > 0)
    const expected = recorded.reduce((total, task) => total + (task.consumables?.[story.itemKey] ?? 0), 0)
    const above = floor.floor === story.floor ? story.abovePct / 100 : rng.float(0, 0.025)
    let extra = Math.round(expected * above)
    for (const task of rng.shuffle(recorded)) {
      if (extra <= 0) break
      if (task.consumables) task.consumables[story.itemKey] += 1
      extra--
    }
    for (let index = 0; extra > 0 && recorded.length > 0; index++, extra--) {
      const task = recorded[index % recorded.length]
      if (task.consumables) task.consumables[story.itemKey] += 1
    }
  }

  /* ----- Room status now ----- */
  const occupied = new Set<string>()
  for (const reservation of reservations) {
    if (reservation.status === 'in-house' && reservation.roomId) occupied.add(reservation.roomId)
  }
  const todaysCheckout = new Map(todays.filter((task) => task.type === 'checkout').map((task) => [task.roomId, task]))
  for (const room of rooms) {
    const clean = todaysCheckout.get(room.id)
    if (room.number === PLANTED.hotel.roomOutOfOrder) {
      room.status = 'out-of-order'
      room.outOfOrder = { since: atHour(dayAt(today, -4), 10.25), reason: PLANTED.hotel.roomFault }
    } else if (occupied.has(room.id)) room.status = 'occupied'
    else if (clean) room.status = clean.status === 'inspected' ? 'inspected' : clean.status === 'done' ? 'clean' : 'dirty'
    else room.status = rng.chance(0.8) ? 'inspected' : 'clean'
  }
  // The three guests still to arrive find their rooms ready.
  for (const stay of lateArrivals) stay.room.status = 'inspected'

  /* ----- Linen, laundry, lost property ----- */
  const inHouse = occupied.size
  const linen = gen.world.stockItems
    .filter((item) => item.unitId === unit.id && item.category === 'Linen')
    .map((item) => {
      const perRoom = /towel|pillowcase/i.test(item.name) ? 2 : /sheet|duvet cover|bath mat/i.test(item.name) ? 1 : 0.4
      const par = Math.round(rooms.length * perRoom * 3)
      const inUse = Math.round(inHouse * perRoom)
      const atLaundry = Math.round(par * rng.float(0.16, 0.26))
      const damaged = Math.round(par * rng.float(0.005, 0.03))
      return { itemKey: item.key, name: item.name, clean: Math.max(0, par - inUse - atLaundry - damaged), inUse, atLaundry, damaged, par }
    })

  const laundry: HotelData['laundry'] = []
  for (let offset = -14; offset <= 0; offset++) {
    const sentAt = atHour(dayAt(today, offset), 15.5)
    if (sentAt > anchor) continue
    const returnedAt = atHour(dayAt(today, offset + 1), 10)
    const pieces = rng.int(310, 470)
    laundry.push({ id: gen.id('laundry', unit.code), sentAt, returnedAt: returnedAt <= anchor ? returnedAt : undefined, pieces, cost: round(pieces * 0.42, 2) })
  }

  const lostFound: HotelData['lostFound'] = LOST_PROPERTY.slice(0, 8).map((description, index) => {
    const room = rng.pick(rooms)
    const foundAt = atHour(dayAt(today, -(index * 3 + rng.int(1, 3))), rng.float(9, 14))
    return {
      id: gen.id('lost', unit.code),
      description,
      foundAt,
      roomId: room.id,
      finder: attendants.length > 0 ? rng.pick(attendants).name : supervisor,
      storage: 'Housekeeping office, shelf ' + rng.int(1, 4),
      status: index < 5 ? 'stored' : index < 7 ? 'returned' : 'disposed',
    }
  })

  /* ----- Older nights, for the 90-day trend ----- */
  const history: HotelData['history'] = []
  for (let offset = -90; offset < HOTEL_WINDOW.from; offset++) {
    const date = dayAt(today, offset)
    const weekend = date.getDay() === 5 || date.getDay() === 6 ? 0.07 : 0
    const roomsSold = Math.round(rooms.length * Math.min(0.97, rng.float(0.6, 0.76) + weekend))
    history.push({ date, roomsSold, roomRevenue: Math.round(roomsSold * rng.float(138, 162)) })
  }

  /* ----- What the hotel now knows about each guest ----- */
  const stats = new Map<string, { visits: number; last: Date; first: Date; spend: number }>()
  for (const reservation of reservations) {
    if (reservation.status !== 'in-house' && reservation.status !== 'checked-out') continue
    const nights = Math.round((reservation.departure.getTime() - reservation.arrival.getTime()) / 86_400_000)
    const entry = stats.get(reservation.personId) ?? { visits: 0, last: reservation.arrival, first: reservation.arrival, spend: 0 }
    entry.visits++
    if (reservation.arrival > entry.last) entry.last = reservation.arrival
    if (reservation.arrival < entry.first) entry.first = reservation.arrival
    entry.spend += reservation.rate * nights
    stats.set(reservation.personId, entry)
  }
  for (const person of guests) {
    const seen = stats.get(person.id)
    const earlier = rng.chance(seen ? 0.3 : 0.75) ? rng.int(1, 3) : 0
    const earlierDays = rng.int(120, 900)
    person.visits = (seen?.visits ?? 0) + earlier
    person.totalSpend = round((seen?.spend ?? 0) + earlier * rng.float(240, 980), 2)
    person.since = earlier > 0 ? dayAt(today, -earlierDays - rng.int(0, 600)) : (seen?.first ?? person.since)
    person.lastVisitAt = seen?.last ?? (earlier > 0 ? dayAt(today, -earlierDays) : person.since)
    if (person.visits >= 2 && !person.tags.includes('Returning guest')) person.tags.unshift('Returning guest')
  }

  return {
    unitId: unit.id,
    roomTypes,
    rooms,
    ratePlans: RATE_PLANS.map((plan) => ({ ...plan })),
    channels: HOTEL_CHANNELS.map(([name]) => name),
    reservations,
    folioLines,
    payments,
    housekeeping: tasks,
    standards,
    linen,
    laundry,
    lostFound,
    history,
  }
}

export function generateHotels(gen: Gen): void {
  for (const unit of gen.world.units) {
    if (unit.hotel) gen.world.hotels[unit.id] = buildHotel(gen, unit)
  }
}
