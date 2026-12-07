import type { FloorStatus, FlowStatus, FlowTransition, Tone } from '@/design/patterns'
import type { ReservationSourceView, RestaurantReservationView, TableStatusView } from '@/data/repositories'

/**
 * The words of a restaurant reservation and of a table (Restaurant PRD 6.2, 7.2).
 * The shared ReservationStatusFlow and FloorPlan draw whatever they are given:
 * the statuses, the steps between them and their tones are data, and this is it.
 */

type Status = RestaurantReservationView['status']

export const RESERVATION_STATUS: Record<Status, { label: string; tone: Tone }> = {
  booked: { label: 'Pending confirmation', tone: 'warn' },
  confirmed: { label: 'Confirmed', tone: 'accent' },
  seated: { label: 'Seated', tone: 'good' },
  completed: { label: 'Completed', tone: 'neutral' },
  'no-show': { label: 'No-show', tone: 'bad' },
  cancelled: { label: 'Cancelled', tone: 'neutral' },
}

export const RESERVATION_STATUSES: FlowStatus[] = (Object.keys(RESERVATION_STATUS) as Status[]).map((id) => ({ id, ...RESERVATION_STATUS[id] }))

/** The normal course of a reservation, drawn as steps. */
export const RESERVATION_PATH: Status[] = ['booked', 'confirmed', 'seated', 'completed']

export const RESERVATION_TRANSITIONS: FlowTransition[] = [
  { from: 'booked', to: 'confirmed', label: 'Confirm', emphasis: 'primary' },
  { from: 'booked', to: 'seated', label: 'Seat on the floor plan' },
  { from: 'booked', to: 'cancelled', label: 'Cancel reservation', emphasis: 'destructive' },
  { from: 'confirmed', to: 'seated', label: 'Seat on the floor plan', emphasis: 'primary' },
  { from: 'confirmed', to: 'no-show', label: 'Mark as no-show' },
  { from: 'confirmed', to: 'cancelled', label: 'Cancel reservation', emphasis: 'destructive' },
  { from: 'seated', to: 'completed', label: 'Release table', emphasis: 'primary' },
]

export const SOURCE_LABEL: Record<ReservationSourceView, string> = { phone: 'Phone', web: 'Website', 'walk-in': 'Walk-in', hotel: 'Hotel', partner: 'Partner' }

/** The sources a booking taken by hand can come from. */
export const BOOKING_SOURCES = ['phone', 'web', 'hotel', 'partner'] as const satisfies readonly ReservationSourceView[]

export const TABLE_STATUS: Record<TableStatusView, { label: string; tone: Tone }> = {
  free: { label: 'Free', tone: 'good' },
  reserved: { label: 'Reserved', tone: 'accent' },
  occupied: { label: 'Occupied', tone: 'neutral' },
  'needs-reset': { label: 'Needs reset', tone: 'warn' },
}

export const TABLE_STATUSES: FloorStatus[] = (Object.keys(TABLE_STATUS) as TableStatusView[]).map((id) => ({ id, ...TABLE_STATUS[id] }))
