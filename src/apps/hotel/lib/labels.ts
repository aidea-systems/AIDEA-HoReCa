import { addDays, format } from 'date-fns'

import { formatDate } from '@/core/format'
import type { FlowStatus, FlowTransition, Tone } from '@/design/patterns'
import type { HotelReservationView, HousekeepingTaskView, PaymentMethod, RoomView } from '@/data/repositories'

/**
 * The words of a hotel reservation, a room and a room to clean (Hotel PRD 4, 5
 * and 6). The shared patterns draw whatever they are given: the statuses, the
 * steps between them and their tones are data, and this is it.
 */

type ReservationStatus = HotelReservationView['status']

export const RESERVATION_STATUS: Record<ReservationStatus, { label: string; tone: Tone }> = {
  booked: { label: 'Pending confirmation', tone: 'warn' },
  confirmed: { label: 'Confirmed', tone: 'accent' },
  'in-house': { label: 'In house', tone: 'good' },
  'checked-out': { label: 'Checked out', tone: 'neutral' },
  'no-show': { label: 'No-show', tone: 'bad' },
  cancelled: { label: 'Cancelled', tone: 'neutral' },
}

export const RESERVATION_STATUSES: FlowStatus[] = (Object.keys(RESERVATION_STATUS) as ReservationStatus[]).map((id) => ({ id, ...RESERVATION_STATUS[id] }))

/** The normal course of a stay, drawn as steps. */
export const RESERVATION_PATH: ReservationStatus[] = ['booked', 'confirmed', 'in-house', 'checked-out']

export const RESERVATION_TRANSITIONS: FlowTransition[] = [
  { from: 'booked', to: 'confirmed', label: 'Confirm', emphasis: 'primary' },
  { from: 'booked', to: 'in-house', label: 'Check in' },
  { from: 'booked', to: 'cancelled', label: 'Cancel reservation', emphasis: 'destructive' },
  { from: 'confirmed', to: 'in-house', label: 'Check in', emphasis: 'primary' },
  { from: 'confirmed', to: 'no-show', label: 'Mark as no-show' },
  { from: 'confirmed', to: 'cancelled', label: 'Cancel reservation', emphasis: 'destructive' },
  { from: 'in-house', to: 'checked-out', label: 'Check out', emphasis: 'primary' },
]

type RoomStatus = RoomView['status']

/** Ready rooms read as good, rooms that need work as a warning, a room that cannot be sold as bad. */
export const ROOM_STATUS: Record<RoomStatus, { label: string; tone: Tone; hint: string }> = {
  occupied: { label: 'Occupied', tone: 'accent', hint: 'A guest is in the room' },
  inspected: { label: 'Inspected', tone: 'good', hint: 'Cleaned and checked: ready for a guest' },
  clean: { label: 'Clean', tone: 'good', hint: 'Cleaned, waiting for the inspection' },
  dirty: { label: 'Dirty', tone: 'warn', hint: 'Needs a clean before the next guest' },
  'out-of-order': { label: 'Out of order', tone: 'bad', hint: 'Cannot be sold' },
}

export const ROOM_STATUSES = Object.keys(ROOM_STATUS) as RoomStatus[]

type TaskStatus = HousekeepingTaskView['status']

export const TASK_STATUS: Record<TaskStatus, { label: string; tone: Tone }> = {
  pending: { label: 'To clean', tone: 'warn' },
  'in-progress': { label: 'In progress', tone: 'accent' },
  done: { label: 'To inspect', tone: 'neutral' },
  inspected: { label: 'Inspected', tone: 'good' },
}

export const TASK_STATUSES = Object.keys(TASK_STATUS) as TaskStatus[]

export const TASK_TYPE: Record<HousekeepingTaskView['type'], string> = { checkout: 'Departure clean', stayover: 'Stayover clean' }

export const PAYMENT_METHOD: Record<PaymentMethod, string> = { card: 'Card', cash: 'Cash', 'bank transfer': 'Bank transfer' }

/** What every payment form of the hotel says: the one exception to "no till" is a plain entry (spec 1). */
export const PAYMENT_NOTE = 'A payment is a plain entry on the bill. No card is charged and no fiscal receipt is issued.'

/** The label of the invoice preview (spec 8.4). */
export const DEMO_DOCUMENT = 'Demo — not a fiscal document'

/** Days are chosen from a list, written day first: a native date field writes them the way the browser likes. */
export const DATE_PARAM = 'yyyy-MM-dd'
export const dayLabel = (day: Date) => `${format(day, 'EEE')} ${formatDate(day)}`
export const daysFrom = (from: Date, count: number) => Array.from({ length: count }, (_, index) => addDays(from, index))
export const dayOptions = (from: Date, count: number) => daysFrom(from, count).map((day) => ({ value: format(day, DATE_PARAM), label: dayLabel(day) }))

export const guestsOf = (reservation: Pick<HotelReservationView, 'adults' | 'children'>) =>
  `${reservation.adults} ${reservation.adults === 1 ? 'adult' : 'adults'}${reservation.children > 0 ? `, ${reservation.children} ${reservation.children === 1 ? 'child' : 'children'}` : ''}`
