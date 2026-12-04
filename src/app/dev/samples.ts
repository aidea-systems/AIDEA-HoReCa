import { addDays, addMinutes, startOfDay, subDays, subHours, subMinutes } from 'date-fns'
import { BedDouble, CalendarDays, Check, Mail, MessageSquareText, StickyNote } from 'lucide-react'

import type {
  ChecklistItem,
  ExceptionItem,
  FloorArea,
  FloorStatus,
  FloorTable,
  FlowHistoryEntry,
  FlowStatus,
  FlowTransition,
  QuadrantPoint,
  SchedulerItem,
  SchedulerLegendEntry,
  SchedulerResource,
  TimelineEvent,
  TimelineEventType,
} from '@/design/patterns'

/**
 * Small local samples for the pattern gallery only (/dev/patterns). They are
 * not the demo's sample data: that lives in src/data and arrives in Phase 1.
 */

/* ---------- ExceptionList ---------- */

export const sampleExceptions: ExceptionItem[] = [
  { id: 'e1', severity: 'critical', sentence: 'POS import failed', location: 'Mlin Maksimir · Integrations', age: '3 h ago', href: '/dev/patterns' },
  { id: 'e2', severity: 'critical', sentence: 'Temperature check overdue on the walk-in fridge', location: 'Dim · Food safety', age: '2 h ago', href: '/dev/patterns' },
  { id: 'e3', severity: 'warning', sentence: 'Unexplained milk variance of 7% this week', location: 'Mlin Jarun · Inventory', age: '5 h ago', href: '/dev/patterns' },
  { id: 'e4', severity: 'warning', sentence: 'Vodka predicted to run out before Saturday', location: 'Klub Orbita · Inventory', age: '45 min ago', href: '/dev/patterns' },
  { id: 'e5', severity: 'info', sentence: 'Friday no-show rate is 14%', location: 'Sol · Reservations', age: '1 d ago', href: '/dev/patterns' },
]

/* ---------- DataTable ---------- */

export interface SampleStockRow {
  id: string
  name: string
  category: string
  location: string
  onHand: number
  unit: string
  value: number
  status: 'ok' | 'low' | 'out'
}

const stock = (
  id: string,
  name: string,
  category: string,
  location: string,
  onHand: number,
  unit: string,
  value: number,
  status: SampleStockRow['status'],
): SampleStockRow => ({ id, name, category, location, onHand, unit, value, status })

export const sampleStock: SampleStockRow[] = [
  stock('i1', 'Whole milk 1 L', 'Dairy', 'Stockroom', 46, 'L', 41.4, 'ok'),
  stock('i2', 'Oat drink 1 L', 'Dairy', 'Stockroom', 8, 'L', 14.8, 'low'),
  stock('i3', 'Espresso beans', 'Coffee', 'Stockroom', 22, 'kg', 418, 'ok'),
  stock('i4', 'Decaf beans', 'Coffee', 'Stockroom', 0, 'kg', 0, 'out'),
  stock('i5', 'Croissant, frozen', 'Bakery', 'Freezer', 120, 'pcs', 66, 'ok'),
  stock('i6', 'Butter 250 g', 'Dairy', 'Fridge', 14, 'pcs', 30.8, 'ok'),
  stock('i7', 'Sugar sticks', 'Dry goods', 'Stockroom', 900, 'pcs', 18, 'ok'),
  stock('i8', 'Takeaway cups 250 ml', 'Packaging', 'Stockroom', 150, 'pcs', 12, 'low'),
  stock('i9', 'Takeaway lids', 'Packaging', 'Stockroom', 600, 'pcs', 21, 'ok'),
  stock('i10', 'Orange juice 1 L', 'Drinks', 'Fridge', 18, 'L', 32.4, 'ok'),
  stock('i11', 'Sparkling water 0.25 L', 'Drinks', 'Stockroom', 96, 'pcs', 38.4, 'ok'),
  stock('i12', 'Chocolate syrup', 'Dry goods', 'Stockroom', 3, 'L', 17.1, 'low'),
  stock('i13', 'Green tea', 'Tea', 'Stockroom', 40, 'pcs', 8, 'ok'),
  stock('i14', 'Cinnamon rolls, frozen', 'Bakery', 'Freezer', 48, 'pcs', 43.2, 'ok'),
]

/* ---------- SchedulerGrid ---------- */

export function sampleBookingChart(now: Date) {
  const start = subDays(startOfDay(now), 2)
  const resources: SchedulerResource[] = [
    { id: '101', label: '101', sublabel: 'Standard Double', group: 'Floor 1' },
    { id: '102', label: '102', sublabel: 'Standard Double', group: 'Floor 1' },
    { id: '103', label: '103', sublabel: 'Family', group: 'Floor 1' },
    { id: '104', label: '104', sublabel: 'Superior Sea View', group: 'Floor 1' },
    { id: '301', label: '301', sublabel: 'Superior Sea View', group: 'Floor 3' },
    { id: '302', label: '302', sublabel: 'Suite', group: 'Floor 3' },
    { id: '304', label: '304', sublabel: 'Standard Double', group: 'Floor 3' },
  ]
  const stay = (
    id: string,
    room: string,
    fromDay: number,
    nights: number,
    guest: string,
    tone: SchedulerItem['tone'],
    statusLabel: string,
  ): SchedulerItem => ({
    id,
    resourceId: room,
    start: addMinutes(addDays(start, fromDay), 14 * 60),
    end: addMinutes(addDays(start, fromDay + nights), 11 * 60),
    label: guest,
    tone,
    statusLabel,
  })
  const items: SchedulerItem[] = [
    stay('b1', '101', -1, 3, 'Lončar', 'neutral', 'Checked out'),
    stay('b2', '101', 2, 4, 'Novosel', 'good', 'In house'),
    stay('b3', '102', 1, 2, 'Vidović', 'good', 'In house'),
    stay('b4', '102', 4, 5, 'Perković', 'accent', 'Confirmed'),
    stay('b5', '103', 2, 6, 'Jurić family', 'good', 'In house'),
    stay('b6', '104', 0, 2, 'Kralj', 'neutral', 'Checked out'),
    stay('b7', '104', 3, 3, 'Babić', 'accent', 'Confirmed'),
    stay('b8', '301', 1, 7, 'Radman', 'good', 'In house'),
    stay('b9', '302', 5, 4, 'Šarić', 'accent', 'Confirmed'),
    stay('b10', '302', 10, 6, 'Tomić', 'accent', 'Confirmed'),
    { id: 'ooo', resourceId: '304', start: addDays(start, 1), end: addDays(start, 6), label: 'Air conditioning fault', tone: 'bad', statusLabel: 'Out of order' },
  ]
  const legend: SchedulerLegendEntry[] = [
    { label: 'Confirmed', tone: 'accent' },
    { label: 'In house', tone: 'good' },
    { label: 'Checked out', tone: 'neutral' },
    { label: 'Out of order', tone: 'bad' },
  ]
  return { start, columns: 14, resources, items, legend }
}

export function sampleServiceChart(now: Date) {
  const start = addMinutes(startOfDay(now), 17 * 60)
  const resources: SchedulerResource[] = [
    { id: 't1', label: 'Table 1', sublabel: '2 seats', group: 'Dining room' },
    { id: 't2', label: 'Table 2', sublabel: '4 seats', group: 'Dining room' },
    { id: 't3', label: 'Table 3', sublabel: '4 seats', group: 'Dining room' },
    { id: 't4', label: 'Table 4', sublabel: '6 seats', group: 'Dining room' },
    { id: 't11', label: 'Table 11', sublabel: '4 seats', group: 'Terrace' },
    { id: 't12', label: 'Table 12', sublabel: '2 seats', group: 'Terrace' },
  ]
  const booking = (
    id: string,
    table: string,
    fromMinutes: number,
    minutes: number,
    label: string,
    tone: SchedulerItem['tone'],
    statusLabel: string,
  ): SchedulerItem => ({
    id,
    resourceId: table,
    start: addMinutes(start, fromMinutes),
    end: addMinutes(start, fromMinutes + minutes),
    label,
    tone,
    statusLabel,
  })
  const items: SchedulerItem[] = [
    booking('r1', 't1', 30, 90, 'Marić, 2', 'good', 'Seated'),
    booking('r2', 't1', 150, 120, 'Horvat, 2', 'accent', 'Booked'),
    booking('r3', 't2', 60, 120, 'Vidović, 4', 'good', 'Seated'),
    booking('r4', 't3', 90, 90, 'Knežević, 3', 'warn', 'Late'),
    booking('r5', 't3', 210, 120, 'Pavić, 4', 'accent', 'Booked'),
    booking('r6', 't4', 120, 150, 'Birthday, 6', 'accent', 'Booked'),
    booking('r7', 't11', 0, 90, 'Walk-in, 3', 'neutral', 'Finished'),
    booking('r8', 't12', 180, 120, 'Zorić, 2', 'bad', 'No-show'),
  ]
  return { start, columns: 12, resources, items }
}

/* ---------- FloorPlan ---------- */

export const sampleFloorAreas: FloorArea[] = [
  { id: 'dining', label: 'Dining room' },
  { id: 'terrace', label: 'Terrace' },
  { id: 'bar', label: 'Bar' },
]

export const sampleFloorStatuses: FloorStatus[] = [
  { id: 'free', label: 'Free', tone: 'neutral' },
  { id: 'reserved', label: 'Reserved', tone: 'accent' },
  { id: 'seated', label: 'Seated', tone: 'good' },
  { id: 'reset', label: 'Needs reset', tone: 'warn' },
]

const table = (
  id: string,
  areaId: string,
  seats: number,
  shape: FloorTable['shape'],
  x: number,
  y: number,
  status: string,
  note?: string,
): FloorTable => ({ id, areaId, label: id, seats, shape, x, y, status, note })

export const sampleFloorTables: FloorTable[] = [
  table('1', 'dining', 2, 'round', 12, 20, 'seated', 'Marić'),
  table('2', 'dining', 4, 'square', 32, 20, 'seated', 'Vidović'),
  table('3', 'dining', 4, 'square', 52, 20, 'reserved', '19:30'),
  table('4', 'dining', 6, 'rect', 78, 20, 'reserved', '20:00'),
  table('5', 'dining', 2, 'round', 12, 52, 'free'),
  table('6', 'dining', 4, 'square', 32, 52, 'free'),
  table('7', 'dining', 4, 'square', 52, 52, 'reset'),
  table('8', 'dining', 8, 'rect', 78, 52, 'free'),
  table('9', 'dining', 2, 'round', 22, 82, 'free'),
  table('10', 'dining', 2, 'round', 42, 82, 'seated', 'Walk-in'),
  table('11', 'terrace', 4, 'square', 20, 30, 'free'),
  table('12', 'terrace', 2, 'round', 45, 30, 'reserved', '20:30'),
  table('13', 'terrace', 4, 'square', 70, 30, 'free'),
  table('14', 'terrace', 6, 'rect', 35, 70, 'seated', 'Pavić'),
  table('B1', 'bar', 2, 'round', 20, 40, 'seated'),
  table('B2', 'bar', 2, 'round', 40, 40, 'free'),
  table('B3', 'bar', 2, 'round', 60, 40, 'free'),
  table('B4', 'bar', 2, 'round', 80, 40, 'reset'),
]

/* ---------- ChecklistRun ---------- */

export const sampleHousekeepingChecklist: ChecklistItem[] = [
  { id: 'h1', section: 'Bedroom', label: 'Change bed linen' },
  { id: 'h2', section: 'Bedroom', label: 'Dust surfaces and vacuum the floor' },
  { id: 'h3', section: 'Bedroom', label: 'Check the minibar', hint: 'Record anything used on the guest bill.' },
  { id: 'h4', section: 'Bathroom', label: 'Clean and disinfect the bathroom' },
  { id: 'h5', section: 'Bathroom', label: 'Replace towels' },
  { id: 'h6', section: 'Consumables', label: 'Shampoo bottles replaced', kind: 'number', unit: 'pcs', expected: { min: 0, max: 2 } },
  { id: 'h7', section: 'Consumables', label: 'Soap bars replaced', kind: 'number', unit: 'pcs', expected: { min: 0, max: 2 } },
  { id: 'h8', section: 'Consumables', label: 'Leave a welcome note', required: false },
]

export const sampleTemperatureChecklist: ChecklistItem[] = [
  { id: 't1', label: 'Walk-in fridge', hint: 'Probe thermometer, centre shelf.', kind: 'number', unit: '°C', expected: { min: 0, max: 5 } },
  { id: 't2', label: 'Fish fridge', kind: 'number', unit: '°C', expected: { min: 0, max: 2 } },
  { id: 't3', label: 'Freezer', kind: 'number', unit: '°C', expected: { max: -18 } },
  { id: 't4', label: 'Probe thermometer wiped and stored' },
]

/* ---------- QuadrantChart ---------- */

export const sampleQuadrantPoints: QuadrantPoint[] = [
  { id: 'q1', label: 'Flat white', x: 412, y: 78 },
  { id: 'q2', label: 'Cappuccino', x: 388, y: 76 },
  { id: 'q3', label: 'Espresso', x: 301, y: 84 },
  { id: 'q4', label: 'Iced latte', x: 244, y: 71 },
  { id: 'q5', label: 'Croissant', x: 356, y: 52 },
  { id: 'q6', label: 'Cinnamon roll', x: 190, y: 58 },
  { id: 'q7', label: 'Avocado toast', x: 96, y: 49 },
  { id: 'q8', label: 'Matcha latte', x: 88, y: 74 },
  { id: 'q9', label: 'Fresh orange juice', x: 142, y: 44 },
  { id: 'q10', label: 'Chai latte', x: 71, y: 69 },
  { id: 'q11', label: 'Bottled water', x: 265, y: 81 },
  { id: 'q12', label: 'Granola bowl', x: 54, y: 41 },
]

/* ---------- PersonTimeline ---------- */

export const sampleTimelineTypes: TimelineEventType[] = [
  { id: 'stay', label: 'Stay', icon: BedDouble, tone: 'accent' },
  { id: 'reservation', label: 'Reservation', icon: CalendarDays },
  { id: 'feedback', label: 'Feedback', icon: MessageSquareText, tone: 'good' },
  { id: 'message', label: 'Message', icon: Mail },
  { id: 'note', label: 'Note', icon: StickyNote, tone: 'warn' },
]

export function sampleTimeline(now: Date): TimelineEvent[] {
  return [
    { id: 'p1', typeId: 'reservation', at: subHours(now, 5), title: 'Booked 3 nights, Superior Sea View', detail: 'Direct booking, flexible rate', meta: '€540.00' },
    { id: 'p2', typeId: 'message', at: subDays(now, 3), title: 'Pre-arrival email opened', detail: 'Campaign: Winter weekend' },
    { id: 'p3', typeId: 'note', at: subDays(now, 20), title: 'Allergy: tree nuts', detail: 'Told reception at check-in. Kitchen informed.', sensitive: true },
    { id: 'p4', typeId: 'feedback', at: subDays(now, 21), title: 'Rated the stay 5 of 5', detail: '"Quiet room, great breakfast."' },
    { id: 'p5', typeId: 'stay', at: subDays(now, 24), title: 'Stayed 2 nights, room 214', detail: 'Standard Double', meta: '€298.00' },
    { id: 'p6', typeId: 'reservation', at: subDays(now, 52), title: 'Dinner at Navela Terrace, table for 2', meta: '2 covers' },
    { id: 'p7', typeId: 'stay', at: subDays(now, 80), title: 'Stayed 4 nights, room 118', detail: 'Family room', meta: '€712.00' },
  ]
}

/* ---------- ReservationStatusFlow ---------- */

export const sampleFlowStatuses: FlowStatus[] = [
  { id: 'booked', label: 'Booked', tone: 'neutral' },
  { id: 'confirmed', label: 'Confirmed', tone: 'accent' },
  { id: 'in-house', label: 'In house', tone: 'good' },
  { id: 'checked-out', label: 'Checked out', tone: 'neutral', icon: Check },
  { id: 'cancelled', label: 'Cancelled', tone: 'bad' },
  { id: 'no-show', label: 'No-show', tone: 'warn' },
]

export const sampleFlowTransitions: FlowTransition[] = [
  { from: 'booked', to: 'confirmed', label: 'Confirm', emphasis: 'primary' },
  { from: 'booked', to: 'cancelled', label: 'Cancel reservation', emphasis: 'destructive' },
  { from: 'confirmed', to: 'in-house', label: 'Check in', emphasis: 'primary' },
  { from: 'confirmed', to: 'no-show', label: 'Mark as no-show' },
  { from: 'confirmed', to: 'cancelled', label: 'Cancel reservation', emphasis: 'destructive' },
  { from: 'in-house', to: 'checked-out', label: 'Check out', emphasis: 'primary' },
]

export const sampleFlowPath = ['booked', 'confirmed', 'in-house', 'checked-out']

export function sampleFlowHistory(now: Date): FlowHistoryEntry[] {
  return [
    { id: 'f1', statusId: 'booked', at: subDays(now, 9), by: 'Booking engine', note: 'Direct booking, flexible rate' },
    { id: 'f2', statusId: 'confirmed', at: subMinutes(subDays(now, 9), -12), by: 'Lucija Perić' },
  ]
}
