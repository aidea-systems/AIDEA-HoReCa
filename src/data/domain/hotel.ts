import { addDays, startOfDay } from 'date-fns'

import type { FolioDepartment, HotelData, HotelReservation } from '../types/industry'
import type { DemoWorld } from '../types/world'

/**
 * A hotel's nights, worked out from its records: rooms sold, room revenue and
 * what was posted to guest bills, by department and room type. The group
 * measures, the shared sales views and the hotel screens all read these, so a
 * figure means the same wherever it is shown.
 */

/** Extras on top of room revenue for nights older than the guest bills kept. The finance generator uses the same share. */
export const HISTORY_EXTRAS = 1.12

/** The departments that earn revenue. Tourist tax is collected for the town and is not revenue. */
export const REVENUE_DEPARTMENTS: Exclude<FolioDepartment, 'Tourist tax'>[] = ['Room', 'Restaurant', 'Bar', 'Minibar', 'Laundry', 'Other']

export const nightKey = (date: Date) => startOfDay(date).getTime()

export interface NightFigures {
  date: Date
  roomsSold: number
  /** Room charges of the night. */
  roomRevenue: number
  /** Everything posted to guest bills for the day, without tourist tax. */
  revenue: number
  /** Guests who slept in the house. */
  guests: number
  byDepartment: Partial<Record<FolioDepartment, number>>
  /** Room revenue by room type. */
  byRoomType: Record<string, number>
}

const isStay = (reservation: HotelReservation) => reservation.status === 'in-house' || reservation.status === 'checked-out'
const isExpected = (reservation: HotelReservation) => reservation.status === 'booked' || reservation.status === 'confirmed'

/**
 * Every night the hotel has figures for, by calendar day. Nights older than the
 * reservations kept come from the night history: it holds rooms sold and room
 * revenue only, so the extras, the room types and the guests of those nights
 * follow the mix of the nights that are recorded in full.
 */
export function hotelNights(world: DemoWorld, unitId: string): Map<number, NightFigures> {
  const nights = new Map<number, NightFigures>()
  const hotel = world.hotels[unitId]
  if (!hotel) return nights
  const at = (date: Date) => {
    const key = nightKey(date)
    let night = nights.get(key)
    if (!night) {
      night = { date: startOfDay(date), roomsSold: 0, roomRevenue: 0, revenue: 0, guests: 0, byDepartment: {}, byRoomType: {} }
      nights.set(key, night)
    }
    return night
  }

  let historyEnd = -Infinity
  for (const night of hotel.history) historyEnd = Math.max(historyEnd, nightKey(night.date))

  const today = world.today.getTime()
  const byId = new Map(hotel.reservations.map((reservation) => [reservation.id, reservation]))
  let recordedRooms = 0
  let recordedGuests = 0
  for (const reservation of hotel.reservations) {
    if (!isStay(reservation)) continue
    for (let night = startOfDay(reservation.arrival); night < reservation.departure && night.getTime() < today; night = addDays(night, 1)) {
      if (night.getTime() <= historyEnd) continue
      const figures = at(night)
      figures.roomsSold += 1
      figures.guests += reservation.adults + reservation.children
      recordedRooms += 1
      recordedGuests += reservation.adults + reservation.children
    }
  }

  const extras: Partial<Record<FolioDepartment, number>> = {}
  const types: Record<string, number> = {}
  let extrasTotal = 0
  let typesTotal = 0
  for (const line of hotel.folioLines) {
    if (line.department === 'Tourist tax' || nightKey(line.date) <= historyEnd) continue
    const figures = at(line.date)
    figures.revenue += line.amount
    figures.byDepartment[line.department] = (figures.byDepartment[line.department] ?? 0) + line.amount
    if (line.department === 'Room') {
      const typeId = byId.get(line.reservationId)?.roomTypeId ?? 'other'
      figures.roomRevenue += line.amount
      figures.byRoomType[typeId] = (figures.byRoomType[typeId] ?? 0) + line.amount
      types[typeId] = (types[typeId] ?? 0) + line.amount
      typesTotal += line.amount
    } else {
      extras[line.department] = (extras[line.department] ?? 0) + line.amount
      extrasTotal += line.amount
    }
  }

  const guestsPerRoom = recordedRooms > 0 ? recordedGuests / recordedRooms : 1.8
  for (const night of hotel.history) {
    const figures = at(night.date)
    const extra = night.roomRevenue * (HISTORY_EXTRAS - 1)
    figures.roomsSold += night.roomsSold
    figures.roomRevenue += night.roomRevenue
    figures.revenue += night.roomRevenue * HISTORY_EXTRAS
    figures.guests += Math.round(night.roomsSold * guestsPerRoom)
    figures.byDepartment.Room = (figures.byDepartment.Room ?? 0) + night.roomRevenue
    for (const [department, amount] of Object.entries(extras) as [FolioDepartment, number][]) {
      figures.byDepartment[department] = (figures.byDepartment[department] ?? 0) + (extrasTotal > 0 ? (extra * amount) / extrasTotal : 0)
    }
    for (const [typeId, amount] of Object.entries(types)) {
      figures.byRoomType[typeId] = (figures.byRoomType[typeId] ?? 0) + (typesTotal > 0 ? (night.roomRevenue * amount) / typesTotal : 0)
    }
  }
  return nights
}

/** Rooms that can be sold on a day: all rooms less those out of order on it. */
export function roomsAvailable(hotel: HotelData, date: Date): number {
  const day = nightKey(date)
  return hotel.rooms.filter((room) => !(room.status === 'out-of-order' && (!room.outOfOrder || nightKey(room.outOfOrder.since) <= day))).length
}

export interface BooksFigures {
  roomsSold: number
  roomRevenue: number
  guests: number
}

/** What is on the books for a night that has not been posted yet: guests in the house who stay, and reservations still expected. */
export function onTheBooks(hotel: HotelData, date: Date): BooksFigures {
  const night = startOfDay(date)
  const figures: BooksFigures = { roomsSold: 0, roomRevenue: 0, guests: 0 }
  for (const reservation of hotel.reservations) {
    if (!(reservation.status === 'in-house' || isExpected(reservation))) continue
    if (reservation.arrival > night || reservation.departure <= night) continue
    figures.roomsSold += 1
    figures.roomRevenue += reservation.rate
    figures.guests += reservation.adults + reservation.children
  }
  return figures
}
