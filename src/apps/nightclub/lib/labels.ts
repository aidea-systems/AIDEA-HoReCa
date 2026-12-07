import type { FloorStatus, FlowStatus, FlowTransition, Tone } from '@/design/patterns'
import type { ClubEventView, GuestListEntryView, GuestListView, VipReservationView, VipTableStatusView } from '@/data/repositories'

/**
 * The words of AIDEA Nightclub (Nightclub PRD 5.2, 6.4, 7.3): event, guest-list
 * and VIP statuses with their tones. The shared SchedulerGrid, FloorPlan and
 * ReservationStatusFlow draw whatever they are given; this is what they get.
 */

export const EVENT_STATUS: Record<ClubEventView['status'], { label: string; tone: Tone }> = {
  planned: { label: 'Planned', tone: 'neutral' },
  announced: { label: 'Announced', tone: 'neutral' },
  'on sale': { label: 'On sale', tone: 'accent' },
  live: { label: 'Live', tone: 'good' },
  closed: { label: 'Closed', tone: 'neutral' },
  reviewed: { label: 'Reviewed', tone: 'neutral' },
}

export const ENTRY_STATUS: Record<GuestListEntryView['status'], { label: string; tone: Tone }> = {
  registered: { label: 'Registered', tone: 'accent' },
  'checked-in': { label: 'Checked in', tone: 'good' },
  'no-show': { label: 'No-show', tone: 'bad' },
  cancelled: { label: 'Cancelled', tone: 'neutral' },
}

export const LIST_TYPE: Record<GuestListView['type'], string> = {
  general: 'General',
  promoter: 'Promoter',
  birthday: 'Birthday',
  staff: 'Staff',
}

/** Shown wherever names on a guest list are shown (spec 8.7). */
export const NOT_PROOF = 'A guest-list entry is not proof of identity or admission. Door policy, age checks and capacity decide who comes in.'

type VipStatus = VipReservationView['status']

export const VIP_STATUS: Record<VipStatus, { label: string; tone: Tone }> = {
  requested: { label: 'Requested', tone: 'warn' },
  confirmed: { label: 'Confirmed', tone: 'accent' },
  arrived: { label: 'Arrived', tone: 'good' },
  completed: { label: 'Completed', tone: 'neutral' },
  'no-show': { label: 'No-show', tone: 'bad' },
  cancelled: { label: 'Cancelled', tone: 'neutral' },
}

export const VIP_STATUSES: FlowStatus[] = (Object.keys(VIP_STATUS) as VipStatus[]).map((id) => ({ id, ...VIP_STATUS[id] }))

/** The normal course of a VIP reservation, drawn as steps. */
export const VIP_PATH: VipStatus[] = ['requested', 'confirmed', 'arrived', 'completed']

/** The steps the repository allows. Nothing is charged at any of them: minimum spend and deposits are information only. */
export const VIP_TRANSITIONS: FlowTransition[] = [
  { from: 'requested', to: 'confirmed', label: 'Confirm', emphasis: 'primary' },
  { from: 'requested', to: 'cancelled', label: 'Cancel reservation', emphasis: 'destructive' },
  { from: 'confirmed', to: 'arrived', label: 'Mark as arrived', emphasis: 'primary' },
  { from: 'confirmed', to: 'no-show', label: 'Mark as no-show' },
  { from: 'confirmed', to: 'cancelled', label: 'Cancel reservation', emphasis: 'destructive' },
  { from: 'arrived', to: 'completed', label: 'Close the table', emphasis: 'primary' },
]

export const TABLE_STATUS: Record<VipTableStatusView, { label: string; tone: Tone }> = {
  free: { label: 'Free', tone: 'good' },
  held: { label: 'Held', tone: 'warn' },
  confirmed: { label: 'Confirmed', tone: 'accent' },
  arrived: { label: 'Party in', tone: 'neutral' },
  completed: { label: 'Closed', tone: 'neutral' },
  'no-show': { label: 'No-show', tone: 'bad' },
}

export const TABLE_STATUSES: FloorStatus[] = (Object.keys(TABLE_STATUS) as VipTableStatusView[]).map((id) => ({ id, ...TABLE_STATUS[id] }))
