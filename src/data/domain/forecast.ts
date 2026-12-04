import { businessDateOf } from '@/core/format/business-day'

import type { ClubEvent } from '../types/industry'
import type { DemoWorld } from '../types/world'
import { theoreticalUsageOnDay } from './costing'
import { dayIndexOf } from './sales'

/**
 * What the coming events are forecast to pour (nightclub PRD: stock forecast per
 * event). Past nights give the use per guest; the plan gives the guests.
 * An estimate: the screens that show it say so.
 */
export interface EventStockForecast {
  /** Events still to be served, up to and including the next Saturday. */
  horizon: ClubEvent[]
  /** True when the Saturday in question is tonight. */
  tonight: boolean
  /** Forecast use per stock item over the horizon. */
  need: Map<string, number>
}

export function eventStockForecast(world: DemoWorld, unitId: string, now: Date): EventStockForecast | null {
  const club = world.nightclubs[unitId]
  const cube = world.sales[unitId]
  const unit = world.units.find((entry) => entry.id === unitId)
  if (!club || !cube || !unit) return null

  // Use per guest, from the nights already served.
  const used = new Map<string, number>()
  let guests = 0
  for (const event of club.events) {
    if (event.endsAt > now) continue
    const day = dayIndexOf(cube, event.businessDate)
    if (day < 0 || day >= cube.days) continue
    guests += event.fill * event.capacity
    for (const [itemId, qty] of theoreticalUsageOnDay(world, unitId, day)) used.set(itemId, (used.get(itemId) ?? 0) + qty)
  }
  if (guests === 0) return null

  const upcoming = club.events.filter((event) => event.endsAt > now).sort((a, b) => a.doorsAt.getTime() - b.doorsAt.getTime())
  const saturday = upcoming.find((event) => event.businessDate.getDay() === 6)
  if (!saturday) return null
  const horizon = upcoming.filter((event) => event.doorsAt <= saturday.doorsAt)

  // Guests still to be served: all of a night that has not started, the rest of one that has.
  let expected = 0
  for (const event of horizon) {
    const length = event.endsAt.getTime() - event.doorsAt.getTime()
    const remaining = Math.min(1, Math.max(0, (event.endsAt.getTime() - now.getTime()) / length))
    expected += event.expectedAttendance * remaining
  }

  const need = new Map<string, number>()
  for (const [itemId, qty] of used) need.set(itemId, (qty / guests) * expected)
  const today = businessDateOf(now, unit.businessDay)
  return { horizon, tonight: saturday.businessDate.getTime() === today.getTime(), need }
}
