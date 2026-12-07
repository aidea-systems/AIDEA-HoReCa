import { formatDayMonth } from '@/core/format/dates'
import { formatNumber } from '@/core/format/numbers'

import { onHandOf } from '../domain/analysis'
import type { DataCategoryView, LinkTarget } from './links'
import { read } from './runtime'

export type SearchResultType = 'guest' | 'reservation' | 'item' | 'supplier' | 'employee' | 'event' | 'work-order'

export interface SearchResultView {
  id: string
  type: SearchResultType
  title: string
  subtitle: string
  unitId: string
  target: LinkTarget
  category: DataCategoryView
}

const LABEL = (text: string) => text.charAt(0).toUpperCase() + text.slice(1).replace(/-/g, ' ')

/**
 * Search across the records inside units (spec 5.5). Units themselves are
 * searched by the shell from the organization.
 *
 * `unitIds` are the units the reader may open; at most `perUnit` results of each
 * type come back per unit, best matches first, and the shell drops what the
 * reader may not see.
 */
export function searchEntities(query: string, scope: { unitIds?: string[]; perUnit?: number } = {}): Promise<SearchResultView[]> {
  return read((world, { asOf }) => {
    const needle = query.trim().toLowerCase()
    if (needle.length < 2) return []
    const perUnit = scope.perUnit ?? 5
    const allowed = scope.unitIds ? new Set(scope.unitIds) : null
    const results: SearchResultView[] = []
    const taken = new Map<string, number>()

    /** Lower is better: the text starts with the query, a word starts with it, or it is somewhere inside. */
    const rank = (text: string) => {
      const hay = text.toLowerCase()
      const at = hay.indexOf(needle)
      if (at < 0) return -1
      return at === 0 ? 0 : hay[at - 1] === ' ' ? 1 : 2
    }
    const collect = <T>(type: SearchResultType, records: readonly T[], unitOfRecord: (record: T) => string, text: (record: T) => string, view: (record: T) => Omit<SearchResultView, 'type' | 'unitId'>, order?: (record: T) => number) => {
      const matches: { record: T; rank: number }[] = []
      for (const record of records) {
        if (allowed && !allowed.has(unitOfRecord(record))) continue
        const score = rank(text(record))
        if (score >= 0) matches.push({ record, rank: score })
      }
      matches.sort((a, b) => a.rank - b.rank || (order ? order(a.record) - order(b.record) : 0))
      for (const { record } of matches) {
        const unitId = unitOfRecord(record)
        const key = `${type}|${unitId}`
        const count = taken.get(key) ?? 0
        if (count >= perUnit) continue
        taken.set(key, count + 1)
        results.push({ type, unitId, ...view(record) })
      }
    }
    const nearest = (date: Date) => Math.abs(date.getTime() - asOf.getTime())

    collect('guest', world.people, (person) => person.unitId, (person) => `${person.name} ${person.email}`, (person) => ({
      id: person.id,
      title: person.name,
      subtitle: `${person.visits} ${person.visits === 1 ? 'visit' : 'visits'} · ${person.city}`,
      target: { kind: 'unit', path: 'guests' },
      category: 'guest-personal',
    }), (person) => -person.visits)

    for (const hotel of Object.values(world.hotels)) {
      collect('reservation', hotel.reservations, (reservation) => reservation.unitId, (reservation) => `${reservation.guestName} ${reservation.code}`, (reservation) => ({
        id: reservation.id,
        title: `${reservation.guestName}, ${reservation.code}`,
        subtitle: `${formatDayMonth(reservation.arrival)} to ${formatDayMonth(reservation.departure)} · ${LABEL(reservation.status)}`,
        target: { kind: 'unit', path: 'reservations' },
        category: 'guest-personal',
      }), (reservation) => nearest(reservation.arrival))
    }
    for (const restaurant of Object.values(world.restaurants)) {
      collect('reservation', restaurant.reservations, (reservation) => reservation.unitId, (reservation) => `${reservation.guestName} ${reservation.code}`, (reservation) => ({
        id: reservation.id,
        title: `${reservation.guestName}, ${reservation.code}`,
        subtitle: `${formatDayMonth(reservation.at)} · table for ${reservation.partySize} · ${LABEL(reservation.status)}`,
        target: { kind: 'unit', path: 'reservations' },
        category: 'guest-personal',
      }), (reservation) => nearest(reservation.at))
    }
    for (const club of Object.values(world.nightclubs)) {
      const events = new Map(club.events.map((event) => [event.id, event]))
      collect('reservation', club.vipReservations, () => club.unitId, (reservation) => `${reservation.hostName} ${reservation.code}`, (reservation) => ({
        id: reservation.id,
        title: `${reservation.hostName}, ${reservation.code}`,
        subtitle: `VIP table · ${formatDayMonth(events.get(reservation.eventId)?.businessDate ?? asOf)} · ${LABEL(reservation.status)}`,
        target: { kind: 'unit', path: 'vip' },
        category: 'guest-personal',
      }), (reservation) => nearest(events.get(reservation.eventId)?.doorsAt ?? asOf))
      collect('event', club.events, () => club.unitId, (event) => `${event.name} ${event.performers.join(' ')}`, (event) => ({
        id: event.id,
        title: event.name,
        subtitle: `${formatDayMonth(event.businessDate)} · ${LABEL(event.status)}`,
        // Every event has a page of its own.
        target: { kind: 'unit', path: `events/${event.id}` },
        category: 'operational',
      }), (event) => nearest(event.doorsAt))
    }

    collect('item', world.stockItems, (item) => item.unitId, (item) => item.name, (item) => ({
      id: item.id,
      title: item.name,
      subtitle: `${item.category} · ${formatNumber(onHandOf(item), 1)} ${item.unit} on hand`,
      target: { kind: 'unit', path: 'inventory' },
      category: 'operational',
    }))

    const companyOf = new Map(world.units.map((unit) => [unit.id, unit.companyId]))
    for (const unit of world.units) {
      if (allowed && !allowed.has(unit.id)) continue
      // Suppliers belong to a company; they are listed under the units that buy from them.
      const buysFrom = new Set(world.stockItems.filter((item) => item.unitId === unit.id && item.supplierId).map((item) => item.supplierId))
      collect('supplier', world.suppliers.filter((supplier) => supplier.companyId === companyOf.get(unit.id) && buysFrom.has(supplier.id)), () => unit.id, (supplier) => supplier.name, (supplier) => ({
        id: `${supplier.id}@${unit.id}`,
        title: supplier.name,
        subtitle: `${supplier.category} · ${supplier.city}`,
        target: { kind: 'unit', path: 'procurement/suppliers' },
        category: 'supplier-terms',
      }))
    }

    collect('employee', world.employees, (employee) => employee.unitId, (employee) => employee.name, (employee) => ({
      id: employee.id,
      title: employee.name,
      subtitle: `${employee.jobTitle} · ${employee.department}`,
      target: { kind: 'unit', path: 'team' },
      category: 'hr',
    }))

    collect('work-order', world.workOrders, (order) => order.unitId, (order) => `${order.title} ${order.number}`, (order) => ({
      id: order.id,
      title: order.title,
      subtitle: `${order.number} · ${LABEL(order.priority)} · ${LABEL(order.status)}`,
      target: { kind: 'unit', path: 'maintenance' },
      category: 'operational',
    }), (order) => (order.status === 'done' ? 1 : 0))

    return results
  })
}
