import { afterAll, beforeEach, describe, expect, it } from 'vitest'

import { configureDemoStore, getWorld, resetWorld } from '../store'
import {
  ActionError,
  addBillCharge,
  addToWaitlist,
  approvePurchaseOrder,
  checkInGuest,
  checkInGuestListEntry,
  checkOutGuest,
  completeCleaningTask,
  completeHousekeepingTask,
  createHotelReservation,
  createRestaurantReservation,
  decidePurchaseOrder,
  findGuestListEntries,
  getDisabledModules,
  getFloorPlan,
  getFoodSafety,
  getFrontDesk,
  getGuestBill,
  getKitchenBoard,
  getOrganization,
  getRoomConsumption,
  getStockCountSheet,
  getTonight,
  leaveWaitlist,
  listExceptions,
  listHotelReservations,
  listHousekeepingTasks,
  listIncidents,
  listNotifications,
  listPersonas,
  listPurchaseOrders,
  listRestaurantReservations,
  listRooms,
  listStockCounts,
  listStockItems,
  listUnitAttention,
  listWaitlist,
  listWorkOrders,
  markTableReset,
  moveParty,
  onDemoDataChanged,
  recordBillPayment,
  recordKitchenWaste,
  recordProduction,
  recordStockCount,
  recordTemperature,
  releaseTable,
  reportIncident,
  reportMaintenanceFault,
  resetDemoData,
  searchEntities,
  seatReservation,
  seatWalkIn,
  setModuleEnabled,
  setPrepTaskDone,
  setReservationStatus,
} from './index'

/** The spec's example moment: Saturday 19 December 2026, 21:00. Dinner is on and the club is open. */
const NOW = new Date(2026, 11, 19, 21, 0)
const DAY = 86_400_000

configureDemoStore({ clock: () => NOW, latency: [0, 0] })
beforeEach(() => resetWorld())
afterAll(() => configureDemoStore({ latency: [150, 400] }))

describe('repositories are asynchronous and slow enough to show loading states (spec 7.1)', () => {
  it('waits between 150 and 400 ms', async () => {
    configureDemoStore({ latency: [150, 400] })
    const started = performance.now()
    await getOrganization()
    const elapsed = performance.now() - started
    configureDemoStore({ latency: [0, 0] })
    expect(elapsed).toBeGreaterThanOrEqual(140)
    expect(elapsed).toBeLessThan(700)
  })
})

describe('what the shell reads', () => {
  it('the organization: one group, four companies, nine units and outlets, parents first', async () => {
    const { nodes } = await getOrganization()
    expect(nodes.filter((node) => node.kind === 'group').map((node) => node.name)).toEqual(['Navela Group'])
    expect(nodes.filter((node) => node.kind === 'company')).toHaveLength(4)
    expect(nodes.filter((node) => node.kind === 'unit')).toHaveLength(7)
    expect(nodes.filter((node) => node.kind === 'outlet').map((node) => [node.name, node.parentId, node.industry])).toEqual([
      ['Navela Terrace', 'hotel-navela', 'restaurant'],
      ['Lobby Bar', 'hotel-navela', 'cafe'],
    ])
    const seen = new Set<string>()
    for (const node of nodes) {
      if (node.parentId) expect(seen.has(node.parentId), `${node.id} comes after its parent`).toBe(true)
      seen.add(node.id)
    }
  })

  it('the eleven personas, each with a grant at a place that exists', async () => {
    const personas = await listPersonas()
    const places = new Set((await getOrganization()).nodes.map((node) => node.id))
    expect(personas.map((persona) => persona.label)).toEqual([
      'Group Owner', 'Financial Controller', 'Hotel General Manager', 'Receptionist', 'Housekeeper',
      'Cafe Manager', 'Restaurant Manager', 'Head Chef', 'Venue Manager', 'Host', 'Promoter',
    ])
    for (const persona of personas) for (const grant of persona.grants) expect(places.has(grant.at), `${persona.id} at ${grant.at}`).toBe(true)
  })

  it('notifications: the planted stories and the purchase orders awaiting approval', async () => {
    const notifications = await listNotifications()
    const approvals = notifications.filter((entry) => entry.requires?.action === 'approve')
    expect(approvals).toHaveLength(8)
    expect(notifications).toHaveLength(11 + 8)
    expect(notifications.map((entry) => entry.sentence)).toEqual(expect.arrayContaining(['POS import failed', '6 maintenance work orders overdue', 'Friday no-show rate is 14%']))
    expect(notifications[0].severity).toBe('critical')
    const failed = notifications.find((entry) => entry.sentence === 'POS import failed')
    expect(failed).toMatchObject({ unitId: 'mlin-maksimir', target: { kind: 'admin', screen: 'integrations' }, fallback: { kind: 'unit', path: '' } })
    expect((NOW.getTime() - (failed?.at.getTime() ?? 0)) / 3_600_000).toBe(3)
  })

  it('exceptions can be narrowed to the units a reader may open', async () => {
    expect(await listExceptions()).toHaveLength(11)
    const cafe = await listExceptions({ unitIds: ['mlin-jarun', 'mlin-maksimir'] })
    expect(cafe.map((exception) => exception.kind).sort()).toEqual(['import-failed', 'stock-variance'])
  })
})

describe('search finds sample guests, items, reservations and events', () => {
  it('guests, by name', async () => {
    const person = getWorld().people.find((entry) => entry.unitId === 'sol')
    if (!person) throw new Error('No sample guest')
    const results = await searchEntities(person.name)
    expect(results.find((result) => result.id === person.id)).toMatchObject({ type: 'guest', title: person.name, unitId: 'sol', category: 'guest-personal', target: { kind: 'unit', path: 'guests' } })
  })

  it('items', async () => {
    const results = await searchEntities('milk')
    const milk = results.filter((result) => result.type === 'item' && result.title === 'Whole milk')
    expect(milk.map((result) => result.unitId)).toEqual(expect.arrayContaining(['mlin-centar', 'mlin-jarun', 'mlin-maksimir']))
    expect(milk[0]).toMatchObject({ category: 'operational', target: { kind: 'unit', path: 'inventory' } })
    expect(milk[0].subtitle).toMatch(/on hand$/)
  })

  it('reservations, by code or guest name', async () => {
    const world = getWorld()
    const stay = world.hotels['hotel-navela'].reservations[40]
    const table = world.restaurants.sol.reservations[40]
    expect((await searchEntities(stay.code)).find((result) => result.id === stay.id)).toMatchObject({ type: 'reservation', unitId: 'hotel-navela', target: { kind: 'unit', path: 'reservations' } })
    expect((await searchEntities(table.code)).find((result) => result.id === table.id)).toMatchObject({ type: 'reservation', unitId: 'sol' })
    expect((await searchEntities(stay.guestName, { perUnit: 50 })).some((result) => result.type === 'reservation' && result.title.startsWith(stay.guestName))).toBe(true)
  })

  it('events', async () => {
    const event = getWorld().nightclubs['klub-orbita'].events.find((entry) => entry.businessDate.getTime() === new Date(2026, 11, 19).getTime())
    if (!event) throw new Error('No event tonight')
    const results = await searchEntities(event.name)
    expect(results.filter((result) => result.type === 'event').map((result) => result.title)).toContain(event.name)
    expect(results.find((result) => result.type === 'event' && result.id === event.id)).toMatchObject({ unitId: 'klub-orbita', target: { kind: 'unit', path: `events/${event.id}` } })
  })

  it('suppliers, employees and work orders too', async () => {
    expect((await searchEntities('Mesnica Brdo')).some((result) => result.type === 'supplier' && result.unitId === 'sol' && result.category === 'supplier-terms')).toBe(true)
    expect((await searchEntities('Maja Horvat')).filter((result) => result.type === 'employee').map((result) => result.unitId).sort()).toEqual(['dim', 'sol'])
    expect((await searchEntities('air conditioning')).some((result) => result.type === 'work-order' && result.title === 'Room 304: air conditioning fault')).toBe(true)
  })

  it('stays inside the units asked for, caps each type per unit, and wants two letters', async () => {
    const scoped = await searchEntities('milk', { unitIds: ['mlin-centar'] })
    expect(scoped.length).toBeGreaterThan(0)
    expect(new Set(scoped.map((result) => result.unitId))).toEqual(new Set(['mlin-centar']))
    const capped = await searchEntities('an', { unitIds: ['sol'], perUnit: 3 })
    for (const type of new Set(capped.map((result) => result.type))) expect(capped.filter((result) => result.type === type).length).toBeLessThanOrEqual(3)
    expect(await searchEntities('m')).toEqual([])
    expect(await searchEntities('zzzz no such thing')).toEqual([])
  })
})

describe('demo actions (spec 7.5)', () => {
  it('create a hotel reservation: it appears on the booking chart and in Reservations', async () => {
    const before = await listHotelReservations('hotel-navela')
    const created = await createHotelReservation({
      unitId: 'hotel-navela',
      guestName: 'Ines Kovač',
      email: 'ines.kovac@example.com',
      adults: 2,
      roomTypeId: getWorld().hotels['hotel-navela'].roomTypes[0].id,
      arrival: new Date(NOW.getTime() + 40 * DAY),
      departure: new Date(NOW.getTime() + 43 * DAY),
      ratePlanId: getWorld().hotels['hotel-navela'].ratePlans[0].id,
      by: 'Lucija Perić',
    })
    expect(created).toMatchObject({ guestName: 'Ines Kovač', status: 'confirmed', nights: 3, balance: 0 })
    expect(created.roomNumber, 'a room is held, so the booking chart has a row for it').toBeDefined()

    const after = await listHotelReservations('hotel-navela')
    expect(after).toHaveLength(before.length + 1)
    // The booking chart asks for a period; the reservation is inside it.
    const chart = await listHotelReservations('hotel-navela', { from: new Date(NOW.getTime() + 39 * DAY), to: new Date(NOW.getTime() + 45 * DAY) })
    expect(chart.map((reservation) => reservation.id)).toContain(created.id)
    expect((await searchEntities('Ines Kovač')).some((result) => result.type === 'reservation' && result.id === created.id)).toBe(true)

    // The same room cannot be sold twice, and the dates must make sense.
    await expect(createHotelReservation({ unitId: 'hotel-navela', guestName: 'X Y', adults: 2, roomTypeId: created.roomTypeId, arrival: new Date(NOW.getTime() + 3 * DAY), departure: new Date(NOW.getTime() + 2 * DAY), ratePlanId: created.ratePlanId, by: 'Lucija Perić' })).rejects.toBeInstanceOf(ActionError)
  })

  it('check in a guest: the reservation becomes in-house, the room occupied, and the arrivals count drops', async () => {
    const before = await getFrontDesk('hotel-navela')
    expect(before.arrivals.length).toBeGreaterThanOrEqual(3)
    const arrival = before.arrivals[0]

    const checkedIn = await checkInGuest(arrival.id, { by: 'Lucija Perić' })
    expect(checkedIn.status).toBe('in-house')
    expect(checkedIn.checkedInAt).toEqual(NOW)

    const after = await getFrontDesk('hotel-navela')
    expect(after.counts.arrivalsDue).toBe(before.counts.arrivalsDue - 1)
    expect(after.counts.arrived).toBe(before.counts.arrived + 1)
    expect(after.counts.inHouse).toBe(before.counts.inHouse + 1)
    expect(after.rooms.occupied).toBe(before.rooms.occupied + 1)
    expect(after.arrivals.map((reservation) => reservation.id)).not.toContain(arrival.id)
    const room = (await listRooms('hotel-navela')).find((entry) => entry.id === checkedIn.roomId)
    expect(room).toMatchObject({ status: 'occupied', guest: { reservationId: arrival.id } })

    await expect(checkInGuest(arrival.id, { by: 'Lucija Perić' })).rejects.toThrow(/already checked in/)
  })

  it('add a charge and record a payment on the guest bill: the balance updates', async () => {
    const guest = (await getFrontDesk('hotel-navela')).departures[0]
    const before = await getGuestBill(guest.id)

    const charged = await addBillCharge(guest.id, { department: 'Minibar', description: 'Minibar, two soft drinks', amount: 9.5, by: 'Lucija Perić' })
    expect(charged.charges).toBeCloseTo(before.charges + 9.5, 2)
    expect(charged.balance).toBeCloseTo(before.balance + 9.5, 2)
    expect(charged.lines.at(-1)).toMatchObject({ department: 'Minibar', amount: 9.5 })

    const paid = await recordBillPayment(guest.id, { method: 'card', amount: charged.balance, by: 'Lucija Perić' })
    expect(paid.balance).toBe(0)
    expect(paid.paid).toBeCloseTo(before.paid + charged.balance, 2)
    expect(paid.payments.at(-1)).toMatchObject({ method: 'card', kind: 'payment' })
    // The list and the bill show the same record.
    expect((await listHotelReservations('hotel-navela')).find((reservation) => reservation.id === guest.id)?.balance).toBe(0)
  })

  it('check out a guest: the room becomes dirty and a housekeeping task is created for that room', async () => {
    const before = await getFrontDesk('hotel-navela')
    const guest = before.departures[0]
    const tasksBefore = await listHousekeepingTasks('hotel-navela', { userId: 'housekeeper' })
    expect(tasksBefore.some((task) => task.roomId === guest.roomId && task.type === 'checkout')).toBe(false)

    const bill = await getGuestBill(guest.id)
    if (bill.balance > 0) {
      await expect(checkOutGuest(guest.id, { by: 'Lucija Perić' })).rejects.toThrow(/open balance/)
      await recordBillPayment(guest.id, { method: 'card', amount: bill.balance, by: 'Lucija Perić' })
    }
    const { reservation, housekeepingTaskId } = await checkOutGuest(guest.id, { by: 'Lucija Perić' })
    expect(reservation.status).toBe('checked-out')

    expect((await listRooms('hotel-navela')).find((room) => room.id === guest.roomId)).toMatchObject({ status: 'dirty', guest: undefined })
    const after = await getFrontDesk('hotel-navela')
    expect(after.counts.departuresDue).toBe(before.counts.departuresDue - 1)
    expect(after.counts.departed).toBe(before.counts.departed + 1)
    const task = (await listHousekeepingTasks('hotel-navela', { userId: 'housekeeper' })).find((entry) => entry.id === housekeepingTaskId)
    expect(task).toMatchObject({ roomId: guest.roomId, type: 'checkout', status: 'pending', mine: true, assigneeName: 'Marija Jurić' })
  })

  it('the housekeeper completes the checklist and records consumables: the room is clean and inspected, and consumption counts against the standard', async () => {
    const guest = (await getFrontDesk('hotel-navela')).departures[0]
    const bill = await getGuestBill(guest.id)
    if (bill.balance > 0) await recordBillPayment(guest.id, { method: 'cash', amount: bill.balance, by: 'Lucija Perić' })
    const { housekeepingTaskId } = await checkOutGuest(guest.id, { by: 'Lucija Perić' })
    const task = (await listHousekeepingTasks('hotel-navela', { userId: 'housekeeper' })).find((entry) => entry.id === housekeepingTaskId)
    if (!task) throw new Error('The departure clean is missing')
    expect(task.checklist?.items.length).toBeGreaterThan(3)
    const item = task.standard[0]
    expect(item).toBeDefined()

    const row = async () => (await getRoomConsumption('hotel-navela')).find((entry) => entry.floor === task.floor && entry.itemKey === item.itemKey)
    const before = await row()
    const stockBefore = (await listStockItems('hotel-navela')).find((entry) => entry.key === item.itemKey)

    // One more than the standard allows.
    const used = Object.fromEntries(task.standard.map((entry) => [entry.itemKey, entry.qty]))
    used[item.itemKey] = item.qty + 1
    const done = await completeHousekeepingTask(task.id, { by: 'Marija Jurić', consumables: used })
    expect(done).toMatchObject({ status: 'inspected', roomStatus: 'inspected', completedAt: NOW })
    expect((await listRooms('hotel-navela')).find((room) => room.id === task.roomId)?.status).toBe('inspected')

    const after = await row()
    expect(after?.expected).toBeCloseTo((before?.expected ?? 0) + item.qty, 5)
    expect(after?.actual).toBeCloseTo((before?.actual ?? 0) + item.qty + 1, 5)
    expect((await listStockItems('hotel-navela')).find((entry) => entry.key === item.itemKey)?.onHand).toBeCloseTo((stockBefore?.onHand ?? 0) - item.qty - 1, 2)
    expect(getWorld().checklistRuns.at(-1)).toMatchObject({ templateId: task.checklist?.templateId, status: 'completed' })

    await expect(completeHousekeepingTask(task.id, { by: 'Marija Jurić', consumables: {} })).rejects.toThrow(/already been completed/)
  })

  it('create a restaurant reservation and seat it on the floor plan: the table status changes and the covers update', async () => {
    const before = await getFloorPlan('sol')
    const created = await createRestaurantReservation({ unitId: 'sol', guestName: 'Karlo Božić', phone: '+385 91 555 0101', partySize: 2, at: new Date(2026, 11, 19, 21, 30), by: 'Maja Horvat' })
    expect(created).toMatchObject({ status: 'confirmed', serviceName: 'Dinner', partySize: 2 })
    expect((await listRestaurantReservations('sol')).map((reservation) => reservation.id)).toContain(created.id)
    expect((await getFloorPlan('sol')).covers.expected).toBe(before.covers.expected + 2)

    // The table held for the party if it is free already, otherwise any table the host can give them now.
    const table = before.tables.find((entry) => entry.id === created.tableId && entry.status !== 'occupied') ?? before.tables.find((entry) => entry.status !== 'occupied' && entry.seats >= 2)
    if (!table) throw new Error('No table to seat the party at')

    const { reservation, floor } = await seatReservation(created.id, { by: 'Maja Horvat', tableId: table.id })
    expect(reservation).toMatchObject({ status: 'seated', tableId: table.id })
    expect(floor.tables.find((entry) => entry.id === table.id)).toMatchObject({ status: 'occupied', party: { guestName: 'Karlo Božić', partySize: 2, reservationId: created.id } })
    expect(floor.covers.seated).toBe(before.covers.seated + 2)
    expect(floor.covers.today).toBe(before.covers.today + 2)
    expect(floor.covers.expected).toBe(before.covers.expected)
    expect((await getFloorPlan('sol')).tables.find((entry) => entry.id === table.id)?.status).toBe('occupied')

    await expect(seatReservation(created.id, { by: 'Maja Horvat' })).rejects.toThrow(/already seated/)
    // Outside service hours there is nothing to book.
    await expect(createRestaurantReservation({ unitId: 'sol', guestName: 'Late Guest', partySize: 2, at: new Date(2026, 11, 20, 16, 30), by: 'Maja Horvat' })).rejects.toThrow(/not serving/)
  })

  it('release the table: the reservation is completed, the covers stay counted and the table waits for its reset', async () => {
    const by = 'Maja Horvat'
    const created = await createRestaurantReservation({ unitId: 'sol', guestName: 'Iva Marić', partySize: 2, at: new Date(2026, 11, 19, 21, 15), by })
    const before = await getFloorPlan('sol')
    // Saturday at nine the room is full: the party takes the table held for it, or one that has just been cleared.
    const table = before.tables.find((entry) => entry.id === created.tableId && entry.status !== 'occupied') ?? before.tables.find((entry) => entry.status !== 'occupied' && entry.seats >= 2)
    if (!table) throw new Error('No table to seat the party at')
    await seatReservation(created.id, { by, tableId: table.id })

    const floor = await releaseTable({ unitId: 'sol', tableId: table.id, by })
    expect(floor.tables.find((entry) => entry.id === table.id)).toMatchObject({ status: 'needs-reset', party: undefined })
    expect(floor.covers.seated).toBe(before.covers.seated)
    expect(floor.covers.today).toBe(before.covers.today + 2)
    const after = (await listRestaurantReservations('sol')).find((reservation) => reservation.id === created.id)
    expect(after?.status).toBe('completed')
    expect(after?.history.map((event) => event.status)).toEqual(['confirmed', 'seated', 'completed'])

    await expect(releaseTable({ unitId: 'sol', tableId: table.id, by })).rejects.toThrow(/Nobody is seated/)
    // A table that was not laid again cannot take a walk-in; once it is reset it can.
    await expect(seatWalkIn({ unitId: 'sol', tableId: table.id, partySize: 2, by })).rejects.toThrow(/not been reset/)
    expect((await markTableReset({ unitId: 'sol', tableId: table.id })).tables.find((entry) => entry.id === table.id)?.status).not.toBe('needs-reset')
  })

  it('a reservation moves on only by the steps that make sense, and seating always chooses a table', async () => {
    const by = 'Maja Horvat'
    const later = await createRestaurantReservation({ unitId: 'sol', guestName: 'Petar Knežević', partySize: 4, at: new Date(2026, 11, 19, 22, 0), by })
    await expect(setReservationStatus(later.id, 'seated', { by })).rejects.toThrow(/floor plan/)
    await expect(setReservationStatus(later.id, 'completed', { by })).rejects.toThrow(/cannot become completed/)
    // Not due until 22:00: it cannot be a no-show at 21:00.
    await expect(setReservationStatus(later.id, 'no-show', { by })).rejects.toThrow(/not due until 22:00/)
    const cancelled = await setReservationStatus(later.id, 'cancelled', { by, note: 'Guest called' })
    expect(cancelled).toMatchObject({ status: 'cancelled', tableId: undefined })
    expect(cancelled.history.at(-1)).toMatchObject({ status: 'cancelled', by, note: 'Guest called' })
    await expect(seatReservation(later.id, { by })).rejects.toThrow(/cancelled and cannot be seated/)
  })

  it('a walk-in and a party from the waitlist are seated at a free table; a move frees the first one for a reset', async () => {
    const by = 'Maja Horvat'
    // Saturday at nine no table is free: two parties with nobody booked after them leave, and their tables are laid again.
    const leaving = (await getFloorPlan('sol')).tables.filter((entry) => entry.status === 'occupied' && !entry.next).slice(0, 2)
    for (const table of leaving) {
      await releaseTable({ unitId: 'sol', tableId: table.id, by })
      await markTableReset({ unitId: 'sol', tableId: table.id })
    }
    const before = await getFloorPlan('sol')
    const [first, second] = before.tables.filter((entry) => leaving.some((table) => table.id === entry.id)).sort((a, b) => a.seats - b.seats)
    if (!first || !second) throw new Error('Two tables are needed')
    expect([first.status, second.status]).toEqual(['free', 'free'])

    const waiting = await addToWaitlist({ unitId: 'sol', guestName: 'Dora Vuković', partySize: 2, quotedMin: 20 })
    expect(waiting).toMatchObject({ status: 'waiting', waitedMin: 0 })
    expect((await listWaitlist('sol')).find((entry) => entry.id === waiting.id)?.position).toBeGreaterThanOrEqual(1)

    const seated = await seatWalkIn({ unitId: 'sol', tableId: first.id, partySize: 9, waitlistId: waiting.id, by })
    // The party size is the waitlist's, not the one typed.
    expect(seated.tables.find((entry) => entry.id === first.id)).toMatchObject({ status: 'occupied', party: { guestName: 'Dora Vuković', partySize: 2 } })
    expect(seated.covers.seated).toBe(before.covers.seated + 2)
    expect((await listWaitlist('sol')).find((entry) => entry.id === waiting.id)).toMatchObject({ status: 'seated', position: undefined })
    await expect(seatWalkIn({ unitId: 'sol', tableId: first.id, partySize: 2, by })).rejects.toThrow(/occupied/)
    await expect(seatWalkIn({ unitId: 'sol', tableId: second.id, partySize: second.seats + 1, by })).rejects.toThrow(/seats/)

    const moved = await moveParty({ unitId: 'sol', fromTableId: first.id, toTableId: second.id, by })
    expect(moved.tables.find((entry) => entry.id === second.id)).toMatchObject({ status: 'occupied', party: { guestName: 'Dora Vuković' } })
    expect(moved.tables.find((entry) => entry.id === first.id)?.status).toBe('needs-reset')
    expect(moved.covers.seated).toBe(before.covers.seated + 2)

    const gone = await addToWaitlist({ unitId: 'sol', guestName: 'Luka Babić', partySize: 3, quotedMin: 30 })
    expect(await leaveWaitlist('sol', gone.id)).toMatchObject({ status: 'left' })
  })

  it('the kitchen ticks prep off, records a batch and records waste, which leaves stock at cost', async () => {
    const by = 'Ivan Kovač'
    const board = await getKitchenBoard('sol')
    expect(board.stations.map((station) => station.name)).toEqual(['Hot line', 'Grill', 'Cold kitchen', 'Pastry'])
    expect(board.total).toBe(board.stations.reduce((sum, station) => sum + station.total, 0))
    // Counts only: the kitchen is told how many guests are booked, never who they are.
    expect(board.covers.map((entry) => entry.service)).toEqual(['Lunch', 'Dinner'])

    // By nine in the evening the prep is done: one task is opened again, then ticked off.
    const task = board.stations.flatMap((station) => station.tasks)[0]
    expect(await setPrepTaskDone('sol', task.id, false, by)).toMatchObject({ done: false, doneBy: undefined })
    const reopened = await getKitchenBoard('sol')
    expect(reopened.done).toBe(board.done - (task.done ? 1 : 0))
    expect(await setPrepTaskDone('sol', task.id, true, by)).toMatchObject({ done: true, doneBy: by })
    expect((await getKitchenBoard('sol')).done).toBe(reopened.done + 1)

    const batch = board.batches[0]
    expect(await recordProduction({ unitId: 'sol', recipeId: batch.id, portions: 24, by })).toEqual({ recipeName: batch.name, portions: 24 })
    expect((await getKitchenBoard('sol')).production[0]).toMatchObject({ recipe: { id: batch.id }, portions: 24, by })

    const item = (await listStockItems('sol')).find((entry) => board.ingredients.some((ingredient) => ingredient.id === entry.id) && entry.onHand >= 3)
    if (!item) throw new Error('No perishable item on hand')
    const waste = await recordKitchenWaste({ unitId: 'sol', itemId: item.id, qty: 0.5, reason: 'Past its date', by })
    expect(waste.itemName).toBe(item.name)
    const after = await getKitchenBoard('sol')
    expect(after.waste[0]).toMatchObject({ item: { id: item.id }, qty: 0.5, reason: 'Past its date', by, value: waste.value })
    expect(after.wasteValue).toBeCloseTo(board.wasteValue + waste.value, 2)
    expect((await listStockItems('sol')).find((entry) => entry.id === item.id)?.onHand).toBeCloseTo(item.onHand - 0.5, 2)
    await expect(recordKitchenWaste({ unitId: 'sol', itemId: item.id, qty: 1_000_000, reason: 'Spoiled', by })).rejects.toThrow(/on hand/)
    await expect(recordKitchenWaste({ unitId: 'sol', itemId: item.id, qty: 0.1, reason: ' ', by })).rejects.toThrow(/why/)
  })

  it("Dim's walk-in fridge is overdue until it is read; a reading out of range needs its corrective action", async () => {
    const by = 'Ivan Kovač'
    const before = await getFoodSafety('dim')
    const fridge = before.equipment[0]
    expect(fridge).toMatchObject({ name: 'Walk-in fridge', overdue: true })
    expect(before.equipment.filter((entry) => entry.overdue)).toHaveLength(1)
    expect((await listExceptions()).find((entry) => entry.kind === 'temperature-overdue')).toMatchObject({ unitId: 'dim', severity: 'critical', recordId: fridge.id })

    await expect(recordTemperature({ unitId: 'dim', equipmentId: fridge.id, valueC: fridge.maxC + 3, by })).rejects.toThrow(/Say what was done/)
    const log = await recordTemperature({ unitId: 'dim', equipmentId: fridge.id, valueC: 3.2, by })
    expect(log).toMatchObject({ equipmentName: 'Walk-in fridge', valueC: 3.2, outOfRange: false, by })
    const after = await getFoodSafety('dim')
    expect(after.equipment.find((entry) => entry.id === fridge.id)).toMatchObject({ overdue: false, outOfRange: false, last: { valueC: 3.2, by } })
    expect(after.logs[0].id).toBe(log.id)
    expect((await listExceptions()).some((entry) => entry.kind === 'temperature-overdue')).toBe(false)

    // Sol: the excursion of two days ago is on record with what was done about it.
    const sol = await getFoodSafety('sol')
    const excursions = sol.logs.filter((entry) => entry.outOfRange)
    expect(excursions).toHaveLength(1)
    expect(excursions[0]).toMatchObject({ equipmentName: 'Line fridge 2' })
    expect(excursions[0].action).toMatch(/Door seal/)
    const high = await recordTemperature({ unitId: 'sol', equipmentId: excursions[0].equipmentId, valueC: excursions[0].maxC + 2, action: 'Stock moved to the walk-in fridge', by })
    expect(high).toMatchObject({ outOfRange: true, action: 'Stock moved to the walk-in fridge' })
    expect((await getFoodSafety('sol')).equipment.find((entry) => entry.id === high.equipmentId)?.outOfRange).toBe(true)
  })

  it('a cleaning task done now is due again one period later', async () => {
    const schedule = (await getFoodSafety('sol')).cleaning
    expect(schedule.length).toBeGreaterThan(0)
    // Soonest due first.
    expect(schedule.map((task) => task.dueAt.getTime())).toEqual([...schedule.map((task) => task.dueAt.getTime())].sort((a, b) => a - b))
    const task = schedule[0]
    const done = await completeCleaningTask('sol', task.id, 'Ivan Kovač')
    expect(done).toMatchObject({ lastDoneAt: NOW, by: 'Ivan Kovač', overdue: false })
    expect(done.dueAt.getTime() - NOW.getTime()).toBe({ daily: 1, weekly: 7, monthly: 30 }[task.frequency] * DAY)
    await expect(completeCleaningTask('sol', task.id, 'Ivan Kovač')).rejects.toThrow(/a moment ago/)
  })

  it('check in a guest-list entry at the door: attendance and progress go up; a duplicate shows a warning', async () => {
    const before = await getTonight('klub-orbita')
    if (!before.event) throw new Error('No event tonight')
    expect(before.event.status).toBe('live')
    const waiting = (await findGuestListEntries(before.event.id, '', 500)).filter((entry) => entry.status === 'registered')
    expect(waiting.length).toBeGreaterThan(10)
    const entry = waiting[0]

    const first = await checkInGuestListEntry(entry.id, { by: 'Nika Šimić' })
    expect(first.outcome).toBe('checked-in')
    expect(first.warning).toBeUndefined()
    expect(first.entry).toMatchObject({ status: 'checked-in', checkedInAt: NOW, checkedInBy: 'Nika Šimić' })

    const after = await getTonight('klub-orbita')
    expect(after.attendance).toBe(before.attendance + 1 + entry.plusOnes)
    expect(after.guestList.checkedIn).toBe(before.guestList.checkedIn + 1)
    expect(after.guestList.guests).toBe(before.guestList.guests + 1 + entry.plusOnes)
    expect(after.guestList.progress).toBeGreaterThan(before.guestList.progress)
    const list = (lists: typeof after.lists) => lists.find((candidate) => candidate.id === entry.listId)?.checkedIn ?? 0
    expect(list(after.lists)).toBe(list(before.lists) + 1)

    const second = await checkInGuestListEntry(entry.id, { by: 'Nika Šimić' })
    expect(second.outcome).toBe('duplicate')
    expect(second.warning).toBe(`${entry.name} was already checked in at 21:00 by Nika Šimić.`)
    expect((await getTonight('klub-orbita')).attendance).toBe(after.attendance)
    // The door can find the guest by name.
    expect((await findGuestListEntries(before.event.id, entry.name)).map((found) => found.id)).toContain(entry.id)
  })

  it('approve a purchase order: the status changes and the approval leaves the notification panel', async () => {
    const waiting = await listPurchaseOrders({ unitIds: ['sol'], statuses: ['awaiting-approval'] })
    expect(waiting).toHaveLength(1)
    const order = waiting[0]
    expect(order.supplierName).toBe('Mesnica Brdo')
    const before = await listNotifications()
    expect(before.map((entry) => entry.id)).toContain(`approval:${order.id}`)

    const approved = await approvePurchaseOrder(order.id, { by: 'Maja Horvat' })
    expect(approved).toMatchObject({ status: 'approved', decision: { outcome: 'approved', by: 'Maja Horvat', at: NOW } })

    const after = await listNotifications()
    expect(after.map((entry) => entry.id)).not.toContain(`approval:${order.id}`)
    expect(after).toHaveLength(before.length - 1)
    expect(await listPurchaseOrders({ unitIds: ['sol'], statuses: ['awaiting-approval'] })).toEqual([])
    await expect(approvePurchaseOrder(order.id, { by: 'Maja Horvat' })).rejects.toThrow(/not waiting for approval/)

    // Sending an order back needs a reason.
    const other = (await listPurchaseOrders({ statuses: ['awaiting-approval'] }))[0]
    await expect(decidePurchaseOrder(other.id, { outcome: 'rejected', by: 'Petra Vuković' })).rejects.toBeInstanceOf(ActionError)
    expect((await decidePurchaseOrder(other.id, { outcome: 'changes-requested', by: 'Petra Vuković', comment: 'Split the delivery in two.' })).status).toBe('changes-requested')
  })

  it('record a stock count: the variance is calculated and shown', async () => {
    const world = getWorld()
    const milk = world.stockItems.find((item) => item.unitId === 'mlin-jarun' && item.key === 'whole-milk')
    if (!milk) throw new Error('No milk at Mlin Jarun')
    const locationId = Object.keys(milk.balances)[0]
    const sheet = await getStockCountSheet('mlin-jarun', locationId)
    const line = sheet.lines.find((entry) => entry.itemId === milk.id)
    const other = sheet.lines.find((entry) => entry.itemId !== milk.id && entry.expected >= 3)
    if (!line || !other) throw new Error('The count sheet is missing its lines')
    const before = await listStockCounts('mlin-jarun')
    expect((await listExceptions({ unitIds: ['mlin-jarun'] })).map((exception) => exception.kind)).toEqual(['stock-variance'])

    // Milk is all there this time; two of another item are missing.
    const count = await recordStockCount({ unitId: 'mlin-jarun', locationId, by: 'Shift lead', lines: [{ itemId: milk.id, counted: line.expected }, { itemId: other.itemId, counted: other.expected - 2 }] })
    const cost = world.stockItems.find((item) => item.id === other.itemId)?.cost ?? 0
    expect(count.lines.find((entry) => entry.itemId === milk.id)).toMatchObject({ variance: 0, varianceValue: 0 })
    expect(count.lines.find((entry) => entry.itemId === other.itemId)).toMatchObject({ expected: other.expected, counted: other.expected - 2, variance: -2 })
    expect(count.lines.find((entry) => entry.itemId === other.itemId)?.varianceValue).toBeCloseTo(-2 * cost, 2)
    expect(count.missingValue).toBeCloseTo(2 * cost, 2)
    expect(count.periodStart).toEqual(sheet.periodStart)

    const after = await listStockCounts('mlin-jarun')
    expect(after).toHaveLength(before.length + 1)
    expect(after[0].id).toBe(count.id)
    // The books now say what was counted.
    expect((await getStockCountSheet('mlin-jarun', locationId)).lines.find((entry) => entry.itemId === other.itemId)?.expected).toBe(other.expected - 2)
    // The feed is read from the records: with the milk accounted for, its exception is gone.
    expect((await listExceptions({ unitIds: ['mlin-jarun'] })).filter((exception) => exception.sentence.includes('milk'))).toEqual([])
  })

  it('report an incident: it appears in the list and on the home screen', async () => {
    const before = await listUnitAttention('sol', { includeRestricted: false })
    const incident = await reportIncident({ unitId: 'sol', category: 'Guest complaint', severity: 'medium', title: 'Cold main course at table 7', description: 'The dish was replaced.', by: 'Maja Horvat' })
    expect(incident).toMatchObject({ status: 'open', restricted: false, reportedAt: NOW })
    expect((await listIncidents('sol', { includeRestricted: false }))[0].id).toBe(incident.id)
    const after = await listUnitAttention('sol', { includeRestricted: false })
    expect(after).toHaveLength(before.length + 1)
    expect(after.find((item) => item.recordId === incident.id)).toMatchObject({ source: 'incident', severity: 'warning', sentence: 'Incident reported: Cold main course at table 7', target: { kind: 'unit', path: 'tasks' } })

    // A security incident at the club is for security roles only.
    const ejection = await reportIncident({ unitId: 'klub-orbita', category: 'Ejection', severity: 'high', title: 'Guest removed from the Terrace', description: '', by: 'Nika Šimić' })
    expect(ejection.restricted).toBe(true)
    expect(ejection.eventId, 'it belongs to the event that is on').toBeDefined()
    expect((await listIncidents('klub-orbita', { includeRestricted: false })).map((entry) => entry.id)).not.toContain(ejection.id)
    expect((await listIncidents('klub-orbita', { includeRestricted: true }))[0].id).toBe(ejection.id)
    expect((await listUnitAttention('klub-orbita', { includeRestricted: false })).some((item) => item.recordId === ejection.id)).toBe(false)
    expect((await listUnitAttention('klub-orbita', { includeRestricted: true })).find((item) => item.recordId === ejection.id)).toMatchObject({ category: 'security-incident', severity: 'critical', target: { kind: 'unit', path: 'security' } })
  })

  it('report a maintenance fault: it appears in the list and on the home screen', async () => {
    const before = await listWorkOrders('hotel-navela')
    const fault = await reportMaintenanceFault({ unitId: 'hotel-navela', title: 'Room 212: shower does not drain', priority: 'high', by: 'Marija Jurić' })
    expect(fault).toMatchObject({ kind: 'fault', status: 'open', overdue: false, reportedBy: 'Marija Jurić' })
    expect(fault.number).toMatch(/^WO-/)
    expect(fault.dueAt.getTime() - NOW.getTime()).toBe(24 * 3_600_000)

    const after = await listWorkOrders('hotel-navela')
    expect(after).toHaveLength(before.length + 1)
    expect(new Set(after.map((order) => order.number)).size, 'work order numbers stay unique').toBe(after.length)
    expect((await listUnitAttention('hotel-navela', { includeRestricted: false })).find((item) => item.recordId === fault.id)).toMatchObject({ source: 'fault', sentence: 'Fault reported: Room 212: shower does not drain', target: { kind: 'unit', path: 'maintenance' } })
    // The six overdue work orders are still six: a new fault is not overdue.
    expect((await listExceptions({ unitIds: ['hotel-navela'] })).find((exception) => exception.kind === 'maintenance-overdue')?.sentence).toBe('6 maintenance work orders overdue')
  })

  it('switch a module off: it is off for that unit only, and on again when switched back', async () => {
    expect(await getDisabledModules()).toEqual({})
    await setModuleEnabled('mlin-centar', 'inventory', false)
    await setModuleEnabled('mlin-centar', 'inventory', false)
    expect(await getDisabledModules()).toEqual({ 'mlin-centar': ['inventory'] })
    await setModuleEnabled('mlin-centar', 'inventory', true)
    expect(await getDisabledModules()).toEqual({ 'mlin-centar': [] })
  })
})

describe('the demo store', () => {
  it('tells the application after every demo action and after a reset', async () => {
    let calls = 0
    const stop = onDemoDataChanged(() => calls++)
    await getOrganization()
    expect(calls, 'reading changes nothing').toBe(0)
    await setModuleEnabled('sol', 'recipes', false)
    expect(calls).toBe(1)
    await resetDemoData()
    expect(calls).toBe(2)
    stop()
    await setModuleEnabled('sol', 'recipes', false)
    expect(calls).toBe(2)
  })

  it('"Reset demo data" restores the starting state', async () => {
    const start = { reservations: (await listHotelReservations('hotel-navela')).length, notifications: (await listNotifications()).length, desk: (await getFrontDesk('hotel-navela')).counts }
    const arrival = (await getFrontDesk('hotel-navela')).arrivals[0]
    await checkInGuest(arrival.id, { by: 'Lucija Perić' })
    await setModuleEnabled('hotel-navela', 'linen', false)
    await approvePurchaseOrder((await listPurchaseOrders({ statuses: ['awaiting-approval'] }))[0].id, { by: 'Ivan Radić' })
    await reportMaintenanceFault({ unitId: 'hotel-navela', title: 'Lift 2 is stuck', priority: 'urgent', by: 'Lucija Perić' })
    expect((await getFrontDesk('hotel-navela')).counts).not.toEqual(start.desk)

    await resetDemoData()
    expect((await listHotelReservations('hotel-navela')).length).toBe(start.reservations)
    expect((await listNotifications()).length).toBe(start.notifications)
    expect((await getFrontDesk('hotel-navela')).counts).toEqual(start.desk)
    expect((await getFrontDesk('hotel-navela')).arrivals[0]).toMatchObject({ id: arrival.id, status: arrival.status })
    expect(await getDisabledModules()).toEqual({})
    expect((await listWorkOrders('hotel-navela')).some((order) => order.title === 'Lift 2 is stuck')).toBe(false)
  })
})
