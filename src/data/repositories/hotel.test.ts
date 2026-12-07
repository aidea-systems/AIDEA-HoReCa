import { afterAll, beforeEach, describe, expect, it } from 'vitest'

import { configureDemoStore, resetWorld } from '../store'
import {
  addBillCharge,
  assignHousekeepingTask,
  changeReservationRoom,
  checkInGuest,
  checkOutGuest,
  completeHousekeepingTask,
  createHotelReservation,
  getFrontDesk,
  getGuestBill,
  getHotelBookingOptions,
  getHotelReservation,
  getHotelRevenue,
  getHotelToday,
  getLinen,
  getOrderQuotes,
  getPerson,
  getReport,
  getRoom,
  getRoomStandards,
  getSalesBreakdown,
  getSalesImport,
  getSalesOverview,
  getTradingDay,
  inspectHousekeepingTask,
  listHousekeepingStaff,
  listHousekeepingTasks,
  listLostFound,
  listMaintenanceRooms,
  listPurchaseOrders,
  listRoomChoices,
  listRooms,
  listStockItems,
  listUnitAttention,
  listWorkOrders,
  moveBillLines,
  recordBillPayment,
  registerLostItem,
  reportMaintenanceFault,
  returnRoomToService,
  setHotelReservationStatus,
  setLostItemStatus,
  setRoomOutOfOrder,
  startHousekeepingTask,
} from './index'

/**
 * Phase 5: the hotel (spec 8.4). Saturday 5 December 2026 at 10:30: the house
 * is waking up, eighteen arrivals are expected and four guests still have to
 * check out.
 */
const NOW = new Date(2026, 11, 5, 10, 30)
const HOTEL = 'hotel-navela'
const DESK = 'Lucija Perić'
const ATTENDANT = 'Marija Jurić'

configureDemoStore({ clock: () => NOW, latency: [0, 0] })
beforeEach(() => resetWorld())
afterAll(() => configureDemoStore({ latency: [150, 400] }))

const roomByNumber = async (number: string) => {
  const room = (await listRooms(HOTEL)).find((entry) => entry.number === number)
  if (!room) throw new Error(`Room ${number} is missing`)
  return room
}

/** A guest who leaves today, settled and checked out: the room is dirty and on the housekeeping list. */
async function checkOutFirstDeparture() {
  const guest = (await getFrontDesk(HOTEL)).departures[0]
  const bill = await getGuestBill(guest.id)
  if (bill.balance > 0) await recordBillPayment(guest.id, { method: 'card', amount: bill.balance, by: DESK })
  const { housekeepingTaskId } = await checkOutGuest(guest.id, { by: DESK })
  return { guest, housekeepingTaskId }
}

describe('Hotel Today and the front desk read the same house', () => {
  it('occupancy, ADR and RevPAR of tonight rest on the rooms that can be sold', async () => {
    const [today, desk, rooms] = await Promise.all([getHotelToday(HOTEL), getFrontDesk(HOTEL), listRooms(HOTEL)])
    expect(today.arrivals.expected).toBe(desk.counts.arrivalsDue)
    expect(today.departures.due).toBe(desk.counts.departuresDue)
    expect(today.inHouse.rooms).toBe(desk.counts.inHouse)
    expect(today.roomsByStatus.reduce((sum, entry) => sum + entry.count, 0)).toBe(rooms.length)
    // A room out of order cannot be sold, so it is not counted as available.
    expect(today.roomsByStatus.find((entry) => entry.status === 'out-of-order')?.count).toBe(1)
    expect(today.tonight.available).toBe(rooms.length - 1)
    expect(today.tonight.occupancy).toBeCloseTo(today.tonight.roomsSold / today.tonight.available, 5)
    expect(today.tonight.adr).toBeCloseTo(today.tonight.roomRevenue / today.tonight.roomsSold, 1)
    expect(today.tonight.revpar).toBeCloseTo(today.tonight.roomRevenue / today.tonight.available, 1)
    expect(today.housekeeping.total).toBe(today.housekeeping.pending + today.housekeeping.inProgress + today.housekeeping.done + today.housekeeping.inspected)
    expect(today.source.name.length).toBeGreaterThan(0)
  })

  it('the outlets of the hotel have sales of today; the hotel itself has no till', async () => {
    expect(await getTradingDay(HOTEL)).toBeNull()
    for (const outlet of ['navela-terrace', 'lobby-bar']) {
      const day = await getTradingDay(outlet)
      expect(day, outlet).not.toBeNull()
    }
    // What the hotel imports is the property management system.
    expect(await getSalesImport(HOTEL)).toMatchObject({ source: 'PMS import' })
  })

  it('room 304 is out of order because of its air conditioning, and it is on the attention list', async () => {
    const room = await getRoom((await roomByNumber('304')).id)
    expect(room).toMatchObject({ status: 'out-of-order', floor: 3 })
    expect(room.outOfOrder?.reason).toMatch(/air conditioning/i)
    expect(room.workOrders.some((order) => /air conditioning/i.test(order.title))).toBe(true)
    const attention = await listUnitAttention(HOTEL, { includeRestricted: false })
    expect(attention.find((entry) => /Room 304 is out of order/.test(entry.sentence))).toMatchObject({ recordId: room.id, target: { kind: 'unit', path: 'rooms' } })
    expect(attention.some((entry) => /Shampoo.*floor 3 is 18% above standard/.test(entry.sentence))).toBe(true)
  })
})

describe('reservations (spec 8.4)', () => {
  it('check-in can assign another ready room of the type; a room that is not ready is refused', async () => {
    const arrival = (await getFrontDesk(HOTEL)).arrivals.find((entry) => entry.roomId)
    if (!arrival) throw new Error('No arrival holds a room')
    const choices = await listRoomChoices(arrival.id)
    expect(choices[0]).toMatchObject({ id: arrival.roomId, held: true })
    const dirty = choices.find((choice) => !choice.ready)
    if (dirty) await expect(checkInGuest(arrival.id, { by: DESK, roomId: dirty.id })).rejects.toThrow(/is not ready/)
    const other = choices.find((choice) => !choice.held && choice.ready)
    if (!other) throw new Error('No other ready room of the type')

    const checkedIn = await checkInGuest(arrival.id, { by: DESK, roomId: other.id, note: 'Asked for a higher floor' })
    expect(checkedIn).toMatchObject({ status: 'in-house', roomId: other.id, roomNumber: other.number })
    expect(checkedIn.history.at(-1)?.note).toBe(`Room ${other.number}. Asked for a higher floor`)
    expect((await roomByNumber(other.number)).status).toBe('occupied')
  })

  it('a guest in the house changes room: the room left behind is dirty and goes to housekeeping', async () => {
    const guest = (await getFrontDesk(HOTEL)).inHouse.find((entry) => entry.departure.getTime() > NOW.getTime())
    if (!guest?.roomId) throw new Error('Nobody is staying over')
    const other = (await listRoomChoices(guest.id)).find((choice) => !choice.held && choice.ready)
    if (!other) throw new Error('No ready room to move to')
    const moved = await changeReservationRoom(guest.id, other.id, { by: DESK })
    expect(moved.roomId).toBe(other.id)
    const rooms = await listRooms(HOTEL)
    expect(rooms.find((room) => room.id === other.id)?.status).toBe('occupied')
    expect(rooms.find((room) => room.id === guest.roomId)?.status).toBe('dirty')
    expect((await listHousekeepingTasks(HOTEL)).some((task) => task.roomId === guest.roomId && task.type === 'checkout' && task.status === 'pending')).toBe(true)
    await expect(changeReservationRoom(guest.id, other.id, { by: DESK })).rejects.toThrow(/already holds/)
  })

  it('a new reservation is confirmed, and a cancelled one releases its room', async () => {
    const options = await getHotelBookingOptions(HOTEL)
    const created = await createHotelReservation({ unitId: HOTEL, guestName: 'Petra Novak', adults: 2, roomTypeId: options.roomTypes[0].id, arrival: new Date(2026, 11, 20), departure: new Date(2026, 11, 23), ratePlanId: options.ratePlans[0].id, by: DESK })
    expect(created).toMatchObject({ status: 'confirmed', nights: 3 })
    const cancelled = await setHotelReservationStatus(created.id, 'cancelled', { by: DESK, note: 'Guest called' })
    expect(cancelled.status).toBe('cancelled')
    expect((await getHotelReservation(created.id)).history.at(-1)).toMatchObject({ status: 'cancelled', note: 'Guest called' })
    await expect(setHotelReservationStatus(created.id, 'confirmed', { by: DESK })).rejects.toThrow(/cannot be changed/)
    await expect(checkInGuest(created.id, { by: DESK })).rejects.toThrow(/cannot be checked in/)
  })
})

describe('the guest bill (spec 1 and 8.4)', () => {
  it('splits into two bills, each with its own balance; a payment is a plain entry on one of them', async () => {
    const guest = (await getFrontDesk(HOTEL)).departures[0]
    const before = await getGuestBill(guest.id)
    expect(before.bills).toHaveLength(1)
    expect(before.property.name).toBe('Hotel Navela')

    const charged = await addBillCharge(guest.id, { department: 'Minibar', description: 'Minibar, two soft drinks', amount: 9.5, by: DESK })
    const minibar = charged.lines.find((line) => line.description === 'Minibar, two soft drinks')
    if (!minibar) throw new Error('The charge is missing')
    const split = await moveBillLines(guest.id, [minibar.id], 2)
    expect(split.bills.map((entry) => entry.label)).toEqual(['Bill A', 'Bill B'])
    expect(split.bills[1]).toMatchObject({ charges: 9.5, paid: 0, balance: 9.5 })
    expect(split.bills[0].charges + split.bills[1].charges).toBeCloseTo(charged.charges, 2)
    expect(split.byDepartment.find((row) => row.department === 'Minibar')?.amount).toBeGreaterThanOrEqual(9.5)

    const paid = await recordBillPayment(guest.id, { method: 'cash', amount: 9.5, bill: 2, by: DESK })
    expect(paid.bills[1].balance).toBe(0)
    expect(paid.payments.at(-1)).toMatchObject({ method: 'cash', bill: 2, amount: 9.5 })
    expect(paid.balance).toBeCloseTo(charged.balance - 9.5, 2)

    // Back on the first bill, the second one is gone.
    const joined = await moveBillLines(guest.id, [minibar.id], 1)
    expect(joined.lines.every((line) => line.bill === 1)).toBe(true)
    await expect(moveBillLines(guest.id, [], 2)).rejects.toThrow(/at least one charge/)
    await expect(recordBillPayment(guest.id, { method: 'card', amount: 0, by: DESK })).rejects.toThrow(/above zero/)
  })

  it('a guest who has left cannot be charged', async () => {
    const { guest } = await checkOutFirstDeparture()
    await expect(addBillCharge(guest.id, { department: 'Bar', description: 'Late drink', amount: 6, by: DESK })).rejects.toThrow(/in the house/)
  })
})

describe('housekeeping (spec 8.4)', () => {
  it('check-out puts a departure clean on the list; the supervisor assigns it and the attendant starts it', async () => {
    const { guest, housekeepingTaskId } = await checkOutFirstDeparture()
    const staff = await listHousekeepingStaff(HOTEL)
    expect(staff.length).toBeGreaterThan(3)
    const other = staff.find((entry) => entry.name !== ATTENDANT)
    if (!other) throw new Error('No other attendant')

    const assigned = await assignHousekeepingTask(housekeepingTaskId, other.id)
    expect(assigned).toMatchObject({ roomId: guest.roomId, assigneeName: other.name, status: 'pending' })
    expect((await listHousekeepingStaff(HOTEL)).find((entry) => entry.id === other.id)?.open).toBe(other.open + 1)
    // It is no longer on the first attendant's list.
    expect((await listHousekeepingTasks(HOTEL, { userId: 'housekeeper' })).find((task) => task.id === housekeepingTaskId)?.mine).toBe(false)

    const started = await startHousekeepingTask(housekeepingTaskId)
    expect(started).toMatchObject({ status: 'in-progress', startedAt: NOW })
    await expect(startHousekeepingTask(housekeepingTaskId)).rejects.toThrow(/already been started/)
    await expect(inspectHousekeepingTask(housekeepingTaskId)).rejects.toThrow(/not been cleaned yet/)
  })

  it('a room that waits for its inspection is inspected by the supervisor', async () => {
    const waiting = (await listHousekeepingTasks(HOTEL)).find((task) => task.status === 'done')
    if (!waiting) throw new Error('No room waits for an inspection')
    const inspected = await inspectHousekeepingTask(waiting.id)
    expect(inspected.status).toBe('inspected')
    await expect(inspectHousekeepingTask(waiting.id)).rejects.toThrow(/already been inspected/)
    await expect(assignHousekeepingTask(waiting.id, (await listHousekeepingStaff(HOTEL))[0].id)).rejects.toThrow(/already been cleaned/)
  })

  it('the chain: check out, clean with the checklist and the consumables, and the clean shows against the standard', async () => {
    const before = await getRoomStandards(HOTEL)
    const { guest, housekeepingTaskId } = await checkOutFirstDeparture()
    const task = (await listHousekeepingTasks(HOTEL, { userId: 'housekeeper' })).find((entry) => entry.id === housekeepingTaskId)
    if (!task) throw new Error('The departure clean is missing')
    expect(task).toMatchObject({ mine: true, type: 'checkout', status: 'pending', roomStatus: 'dirty' })

    await startHousekeepingTask(task.id)
    const used = Object.fromEntries(task.standard.map((line) => [line.itemKey, line.qty]))
    const extra = task.standard[0]
    used[extra.itemKey] = extra.qty + 2
    const stockBefore = (await listStockItems(HOTEL)).find((item) => item.key === extra.itemKey)?.onHand ?? 0
    const done = await completeHousekeepingTask(task.id, { by: ATTENDANT, consumables: used, checked: task.checklist?.items.map((item) => item.id) })
    expect(done).toMatchObject({ status: 'inspected', roomStatus: 'inspected' })
    expect((await listRooms(HOTEL)).find((room) => room.id === guest.roomId)?.status).toBe('inspected')
    expect((await listStockItems(HOTEL)).find((item) => item.key === extra.itemKey)?.onHand).toBeCloseTo(stockBefore - extra.qty - 2, 2)

    const after = await getRoomStandards(HOTEL)
    expect(after.period.cleans).toBe(before.period.cleans + 1)
    // The latest clean is the room that was just finished, with what ran above its standard.
    expect(after.recent[0]).toMatchObject({ id: task.id, roomNumber: task.roomNumber, type: 'checkout', attendant: ATTENDANT })
    expect(after.recent[0].over).toEqual([{ name: extra.name, used: extra.qty + 2, standard: extra.qty }])
    expect(after.recent[0].used).toBe(after.recent[0].standard + 2)
    expect(after.cost.actual).toBeGreaterThan(before.cost.actual)
    // The room keeps the clean in its own history.
    expect((await getRoom(task.roomId)).cleans[0]).toMatchObject({ id: task.id, used: after.recent[0].used })
  })

  it('lost property is registered with its room, then returned once', async () => {
    const room = await roomByNumber('214')
    const before = await listLostFound(HOTEL)
    const item = await registerLostItem({ unitId: HOTEL, description: 'Phone charger', roomId: room.id, by: ATTENDANT })
    expect(item).toMatchObject({ description: 'Phone charger', roomNumber: '214', finder: ATTENDANT, storage: 'Housekeeping office', status: 'stored' })
    const after = await listLostFound(HOTEL)
    expect(after).toHaveLength(before.length + 1)
    expect(after[0].id).toBe(item.id)
    await setLostItemStatus(HOTEL, item.id, 'returned')
    expect((await listLostFound(HOTEL)).find((entry) => entry.id === item.id)?.status).toBe('returned')
    await expect(setLostItemStatus(HOTEL, item.id, 'disposed')).rejects.toThrow(/already been returned/)
    await expect(registerLostItem({ unitId: HOTEL, description: ' ', by: ATTENDANT })).rejects.toThrow(/Describe/)
  })

  it('an issue reported from a room becomes a work order linked to the room', async () => {
    const room = await roomByNumber('214')
    expect((await listMaintenanceRooms(HOTEL)).find((entry) => entry.id === room.id)).toMatchObject({ number: '214', floor: 2 })
    const order = await reportMaintenanceFault({ unitId: HOTEL, title: 'Shower drain is slow', priority: 'normal', roomId: room.id, by: ATTENDANT })
    expect(order.roomNumber).toBe('214')
    expect((await listWorkOrders(HOTEL)).find((entry) => entry.id === order.id)?.roomNumber).toBe('214')
    expect((await getRoom(room.id)).workOrders[0]).toMatchObject({ id: order.id, title: 'Shower drain is slow' })
  })
})

describe('rooms out of order', () => {
  it('a free room goes out of order with a reason and comes back dirty, with a clean to do', async () => {
    const free = (await listRooms(HOTEL)).find((room) => room.status === 'inspected' && !room.arrivingToday)
    if (!free) throw new Error('No free room')
    const available = (await getHotelToday(HOTEL)).tonight.available
    await expect(setRoomOutOfOrder(free.id, { reason: ' ', by: DESK })).rejects.toThrow(/Say why/)

    const closed = await setRoomOutOfOrder(free.id, { reason: 'Water damage on the ceiling', by: DESK })
    expect(closed).toMatchObject({ status: 'out-of-order', outOfOrder: { reason: 'Water damage on the ceiling' } })
    expect((await getHotelToday(HOTEL)).tonight.available).toBe(available - 1)
    expect((await listUnitAttention(HOTEL, { includeRestricted: false })).some((entry) => entry.sentence === `Room ${free.number} is out of order`)).toBe(true)
    await expect(setRoomOutOfOrder(free.id, { reason: 'Again', by: DESK })).rejects.toThrow(/already out of order/)

    const back = await returnRoomToService(free.id)
    expect(back.status).toBe('dirty')
    expect((await listHousekeepingTasks(HOTEL)).some((task) => task.roomId === free.id && task.status === 'pending')).toBe(true)
    await expect(returnRoomToService(free.id)).rejects.toThrow(/is in service/)
  })

  it('an occupied room cannot be taken out of order', async () => {
    const occupied = (await listRooms(HOTEL)).find((room) => room.status === 'occupied')
    if (!occupied) throw new Error('No occupied room')
    await expect(setRoomOutOfOrder(occupied.id, { reason: 'Broken window', by: DESK })).rejects.toThrow(/occupied/)
  })
})

describe('room standards, linen and revenue', () => {
  it('shampoo on floor 3 runs 18% above the standard and is the one alert', async () => {
    const view = await getRoomStandards(HOTEL)
    const alerts = view.consumption.filter((row) => row.alert)
    expect(alerts).toHaveLength(1)
    expect(alerts[0]).toMatchObject({ floor: 3 })
    expect(alerts[0].itemName).toMatch(/shampoo/i)
    expect(Math.round(alerts[0].variance * 100)).toBe(18)
    expect(alerts[0].overCost).toBeGreaterThan(0)
    expect(view.alertFrom).toBe(0.1)
    // Every room type has a standard for both kinds of clean, and a departure clean costs more.
    expect(view.roomTypes).toHaveLength(4)
    for (const type of view.roomTypes) expect(type.departureCost, type.name).toBeGreaterThan(type.stayoverCost)
    expect(view.items.length).toBeGreaterThan(5)
    expect(view.cost.perOccupiedRoom).toBeGreaterThan(0)
    expect(view.floors).toEqual([1, 2, 3, 4])
  })

  it('linen: every piece is clean, in use, at the laundry or damaged, by kind and by department', async () => {
    const view = await getLinen(HOTEL)
    expect(view.lines.length).toBeGreaterThan(10)
    for (const key of ['clean', 'inUse', 'atLaundry', 'damaged'] as const) {
      expect(view.totals[key], key).toBe(view.lines.reduce((sum, line) => sum + line[key], 0))
      expect(view.departments.reduce((sum, row) => sum + row[key], 0), key).toBe(view.totals[key])
    }
    expect(view.departments.map((row) => row.department).sort()).toEqual(['Pool', 'Rooms: bathroom', 'Rooms: bedroom'])
    expect(view.cost.perOccupiedRoom).toBeCloseTo(view.cost.total / view.cost.roomNights, 2)
    expect(view.laundry.length).toBeGreaterThan(3)
    expect(view.laundry[0].sentAt.getTime()).toBeGreaterThanOrEqual(view.laundry[1].sentAt.getTime())
  })

  it('revenue: occupancy, ADR and RevPAR of the period, six months of GOPPAR, eight weeks of pace and the channels', async () => {
    const view = await getHotelRevenue(HOTEL, 28)
    expect(view.days).toHaveLength(28)
    expect(view.period.to.getTime()).toBeLessThan(NOW.getTime())
    expect(view.current.occupancy).toBeGreaterThan(0.4)
    expect(view.current.occupancy).toBeLessThanOrEqual(1)
    expect(view.current.revpar).toBeCloseTo(view.current.adr * view.current.occupancy, 0)
    expect(view.current.revenue).toBeGreaterThan(view.current.roomRevenue)
    expect(view.days.reduce((sum, day) => sum + day.roomsSold, 0)).toBe(view.current.roomsSold)

    expect(view.months).toHaveLength(6)
    expect(view.months.filter((month) => !month.closed)).toHaveLength(1)
    for (const month of view.months) expect(month.goppar).toBeCloseTo(month.profit / month.availableRooms, 2)

    expect(view.pace).toHaveLength(8)
    // Monday first, and the nearer weeks are fuller than the far ones.
    for (const week of view.pace) expect(week.weekStart.getDay()).toBe(1)
    expect(view.pace[0].occupancy).toBeGreaterThan(view.pace[7].occupancy)
    expect(view.pace.some((week) => week.pickup > 0)).toBe(true)

    expect(view.channels.length).toBeGreaterThanOrEqual(4)
    expect(view.channels.reduce((sum, row) => sum + row.share, 0)).toBeCloseTo(1, 5)
    expect(view.channels[0].revenue).toBeGreaterThanOrEqual(view.channels[1].revenue)
    expect(view.ratePlans.reduce((sum, plan) => sum + plan.share, 0)).toBeCloseTo(1, 5)
    expect(view.import).toMatchObject({ source: 'PMS import', failed: false })
  })
})

describe('the shared modules read the hotel (spec 8.3)', () => {
  it('Analytics: revenue comes from the guest bills, by department and by room type', async () => {
    const [overview, revenue] = await Promise.all([getSalesOverview(HOTEL, 28), getHotelRevenue(HOTEL, 28)])
    if (!overview) throw new Error('The hotel has no overview')
    expect(overview.current.revenue).toBeCloseTo(revenue.current.revenue, 0)
    expect(overview.current.transactions).toBe(revenue.current.roomsSold)
    expect(overview.days).toHaveLength(28)
    expect(overview.import).toMatchObject({ source: 'PMS import' })

    const departments = await getSalesBreakdown(HOTEL, 28, { kind: 'category' })
    expect(departments[0].label).toBe('Room')
    expect(departments.reduce((sum, row) => sum + row.share, 0)).toBeCloseTo(1, 5)
    const types = await getSalesBreakdown(HOTEL, 28, { kind: 'room-type' })
    expect(types.map((row) => row.label).sort()).toEqual(['Family', 'Standard Double', 'Suite', 'Superior Sea View'])
    // Room types split the room revenue; room nights are counted on the Room department.
    expect(types.reduce((sum, row) => sum + row.revenue, 0)).toBeCloseTo(departments[0].revenue, 0)
    expect(departments[0].qty).toBe(revenue.current.roomsSold)
  })

  it('Reports: room revenue by night and amenity consumption are tables', async () => {
    const rooms = await getReport(HOTEL, 'room-revenue', { days: 28 })
    expect(rooms.rows).toHaveLength(28)
    expect(rooms.period?.days).toBe(28)
    expect(rooms.import).toMatchObject({ source: 'PMS import' })
    const amenities = await getReport(HOTEL, 'amenity-consumption', { days: 28 })
    expect(amenities.rows.length).toBeGreaterThan(10)
    expect(amenities.columns.length).toBeGreaterThanOrEqual(4)
  })

  it('Procurement: an order has quotes to compare, one chosen and one lowest', async () => {
    const orders = await listPurchaseOrders({ unitIds: [HOTEL] })
    const large = orders.find((order) => order.total >= 1000)
    if (!large) throw new Error('No order of 1,000 or more')
    const { quotes, reason } = await getOrderQuotes(large.id)
    expect(quotes.length).toBeGreaterThanOrEqual(2)
    expect(quotes.filter((quote) => quote.chosen)).toHaveLength(1)
    expect(quotes.filter((quote) => quote.lowest)).toHaveLength(1)
    const chosen = quotes.find((quote) => quote.chosen)
    expect(chosen).toMatchObject({ supplierId: large.supplierId, total: large.total, difference: 0 })
    // When the chosen quote is not the lowest, the comparison says why.
    if (!chosen?.lowest) expect(reason?.length ?? 0).toBeGreaterThan(10)
    // The same order always shows the same quotes.
    expect((await getOrderQuotes(large.id)).quotes).toEqual(quotes)
  })

  it('Guests: a guest of the hotel has stays on the timeline', async () => {
    const guest = (await getFrontDesk(HOTEL)).inHouse[0]
    const reservation = await getHotelReservation(guest.id)
    const profile = await getPerson(reservation.personId, { includeSensitive: false })
    expect(profile.timeline.some((entry) => entry.kind === 'stay')).toBe(true)
  })
})
