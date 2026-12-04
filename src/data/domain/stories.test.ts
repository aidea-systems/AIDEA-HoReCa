import { describe, expect, it } from 'vitest'

import { buildWorld } from '../generators/world'
import type { DemoWorld } from '../types/world'
import { countVariances, eventStockCover, noShowByWeekday, onHandOf, overdueWorkOrders, promoterStats, recentPriceChanges, roomConsumption, temperatureWatch } from './analysis'
import { listExceptions, type Exception, type ExceptionKind } from './stories'

/**
 * The planted stories (spec 7.4) must be present on every run. "Every run"
 * means any moment the demo may be opened at, so each story is checked against
 * worlds built for different weekdays, seasons and hours, including the hours
 * after midnight when Klub Orbita is still in the previous business day.
 */
const MOMENTS: [label: string, at: Date][] = [
  ['the spec example: Saturday 19 Dec 2026, 21:00', new Date(2026, 11, 19, 21, 0)],
  ['a Monday morning', new Date(2026, 11, 14, 9, 30)],
  ['a Wednesday afternoon in summer', new Date(2026, 6, 8, 14, 0)],
  ['a Friday night', new Date(2027, 0, 8, 23, 15)],
  ['Sunday 02:30, the club still in Saturday', new Date(2026, 11, 20, 2, 30)],
  ['Sunday 05:30, the Saturday event just over', new Date(2026, 11, 20, 5, 30)],
  ['ten past midnight on a Thursday', new Date(2026, 2, 5, 0, 10)],
  ['a Tuesday evening', new Date(2026, 11, 1, 18, 30)],
]

const worlds = new Map<string, { world: DemoWorld; exceptions: Exception[] }>()
const at = (label: string) => {
  let entry = worlds.get(label)
  if (!entry) {
    const moment = MOMENTS.find(([name]) => name === label)
    if (!moment) throw new Error(`Unknown moment: ${label}`)
    const world = buildWorld(moment[1])
    entry = { world, exceptions: listExceptions(world) }
    worlds.set(label, entry)
  }
  return entry
}

const ofKind = (exceptions: Exception[], kind: ExceptionKind) => exceptions.filter((exception) => exception.kind === kind)
const only = (exceptions: Exception[], kind: ExceptionKind): Exception => {
  const found = ofKind(exceptions, kind)
  expect(found, `exactly one "${kind}" exception`).toHaveLength(1)
  return found[0]
}

describe.each(MOMENTS)('planted stories at %s', (label) => {
  it('Hotel Navela: 6 maintenance work orders overdue; room 304 out of order', () => {
    const { world, exceptions } = at(label)
    const overdue = overdueWorkOrders(world, 'hotel-navela', world.anchor)
    expect(overdue).toHaveLength(6)
    expect(overdue.map((order) => order.title)).toContain('Room 304: air conditioning fault')

    const room = world.hotels['hotel-navela'].rooms.find((entry) => entry.number === '304')
    expect(room?.status).toBe('out-of-order')
    expect(world.hotels['hotel-navela'].rooms.filter((entry) => entry.status === 'out-of-order')).toHaveLength(1)

    const maintenance = only(exceptions, 'maintenance-overdue')
    expect(maintenance).toMatchObject({ unitId: 'hotel-navela', value: 6, sentence: '6 maintenance work orders overdue' })
    expect(only(exceptions, 'room-out-of-order')).toMatchObject({ unitId: 'hotel-navela', sentence: 'Room 304 is out of order' })
  })

  it('Hotel Navela: shampoo consumption on floor 3 is 18% above standard', () => {
    const { world, exceptions } = at(label)
    const row = roomConsumption(world, 'hotel-navela').find((entry) => entry.floor === 3 && entry.itemKey === 'shampoo-30-ml')
    expect(row).toBeDefined()
    expect(Math.round((row?.variance ?? 0) * 100)).toBe(18)
    expect(only(exceptions, 'consumption-above-standard')).toMatchObject({
      unitId: 'hotel-navela',
      value: 18,
      sentence: 'Shampoo consumption on floor 3 is 18% above standard',
    })
  })

  it('Mlin Jarun: unexplained milk variance of 7% this week', () => {
    const { world, exceptions } = at(label)
    const milk = countVariances(world, 'mlin-jarun').find((row) => row.item.key === 'whole-milk')
    expect(milk).toBeDefined()
    expect(Math.round((milk?.ofUsage ?? 0) * 100)).toBe(7)
    // The count is last night's, and the period is the week before it.
    expect(milk && milk.count.countedAt < world.anchor).toBe(true)
    expect(milk && (milk.count.countedAt.getTime() - milk.count.periodStart.getTime()) / 86_400_000).toBe(7)
    expect(only(exceptions, 'stock-variance')).toMatchObject({ unitId: 'mlin-jarun', value: 7, sentence: 'Unexplained whole milk variance of 7% this week' })
  })

  it('Mlin Maksimir: POS import failed 3 hours ago', () => {
    const { world, exceptions } = at(label)
    const pos = world.integrations.find((integration) => integration.kind === 'pos' && integration.unitId === 'mlin-maksimir')
    expect(pos?.status).toBe('failed')
    expect(world.integrations.filter((integration) => integration.status === 'failed')).toHaveLength(1)

    const failed = only(exceptions, 'import-failed')
    expect(failed.unitId).toBe('mlin-maksimir')
    expect((world.anchor.getTime() - failed.at.getTime()) / 3_600_000).toBe(3)
    // Nothing was imported after the failure, so the unit's sales stop there.
    expect(world.sales['mlin-maksimir'].importedThrough < failed.at).toBe(true)
    expect(world.sales['mlin-centar'].importedThrough > failed.at).toBe(true)
  })

  it('Sol: beef supplier raised prices 12%; food cost is rising', () => {
    const { world, exceptions } = at(label)
    const rises = recentPriceChanges(world, 'sol', world.anchor).filter((change) => change.change > 0.08)
    expect(rises.map((change) => change.item.key).sort()).toEqual(['beef-cheeks', 'beef-ribeye', 'beef-tenderloin', 'minced-beef'])
    expect(new Set(rises.map((change) => change.supplier.name))).toEqual(new Set(['Mesnica Brdo']))
    for (const change of rises) expect(Math.round(change.change * 100)).toBe(12)

    expect(only(exceptions, 'supplier-price-rise')).toMatchObject({ unitId: 'sol', value: 12, sentence: 'Beef supplier raised prices 12%; food cost is rising' })

    const waiting = world.purchaseOrders.filter((order) => order.unitId === 'sol' && order.status === 'awaiting-approval')
    expect(waiting).toHaveLength(1)
    expect(world.suppliers.find((supplier) => supplier.id === waiting[0].supplierId)?.name).toBe('Mesnica Brdo')
  })

  it('Sol: Friday no-show rate is 14%', () => {
    const { world, exceptions } = at(label)
    const friday = noShowByWeekday(world, 'sol', world.anchor)[5]
    expect(friday.reservations).toBeGreaterThan(100)
    expect(Math.round(friday.rate * 100)).toBe(14)
    expect(only(exceptions, 'no-show-rate')).toMatchObject({ unitId: 'sol', value: 14, sentence: 'Friday no-show rate is 14%' })
  })

  it('Dim: temperature check overdue on the walk-in fridge', () => {
    const { world, exceptions } = at(label)
    const late = temperatureWatch(world, 'dim', world.anchor).filter((watch) => watch.overdue)
    expect(late.map((watch) => watch.equipment.name)).toEqual(['Walk-in fridge'])
    expect(only(exceptions, 'temperature-overdue')).toMatchObject({ unitId: 'dim', sentence: 'Temperature check overdue on the walk-in fridge' })
  })

  it("Klub Orbita: last Saturday's event stock is not reconciled", () => {
    const { world, exceptions } = at(label)
    const club = world.nightclubs['klub-orbita']
    const open = club.eventStock.filter((stock) => stock.status === 'not reconciled')
    expect(open).toHaveLength(1)
    const event = club.events.find((entry) => entry.id === open[0].eventId)
    expect(event?.businessDate.getDay()).toBe(6)
    expect(event && event.endsAt <= world.anchor).toBe(true)
    expect(event && world.anchor.getTime() - event.endsAt.getTime()).toBeLessThan(7 * 86_400_000)
    expect(only(exceptions, 'event-stock-unreconciled')).toMatchObject({ unitId: 'klub-orbita', sentence: "Last Saturday's event stock is not reconciled" })
  })

  it("Klub Orbita: one promoter's guest-list no-show rate is 41%", () => {
    const { world, exceptions } = at(label)
    const club = world.nightclubs['klub-orbita']
    const stats = promoterStats(world, 'klub-orbita', world.anchor)
    const high = stats.filter((entry) => entry.noShowRate >= 0.35)
    expect(high).toHaveLength(1)
    expect(Math.round(high[0].noShowRate * 100)).toBe(41)
    const promoter = club.promoters.find((entry) => entry.id === high[0].promoterId)
    expect(promoter?.name).toBe('Bruno Jelić')
    expect(promoter?.userId, 'the planted promoter is not the demo persona').toBeUndefined()
    expect(only(exceptions, 'promoter-no-show')).toMatchObject({ unitId: 'klub-orbita', value: 41 })
  })

  it('Klub Orbita: vodka predicted to run out before Saturday', () => {
    const { world, exceptions } = at(label)
    const cover = eventStockCover(world, 'klub-orbita', world.anchor)
    const vodka = cover?.rows.find((row) => row.item.key === 'vodka-0-7-l')
    expect(vodka).toBeDefined()
    expect(vodka && onHandOf(vodka.item)).toBeGreaterThan(0)
    expect(vodka?.cover).toBeGreaterThan(0.55)
    expect(vodka?.cover).toBeLessThan(0.6)
    // Nothing else behind the bar is forecast to run out.
    expect(cover?.rows.filter((row) => row.cover < 1).map((row) => row.item.key)).toEqual(['vodka-0-7-l'])

    const story = only(exceptions, 'stock-out-forecast')
    expect(story.unitId).toBe('klub-orbita')
    expect(story.sentence).toBe(cover?.tonight ? 'Vodka predicted to run out tonight' : 'Vodka predicted to run out before Saturday')

    const waiting = world.purchaseOrders.filter((order) => order.unitId === 'klub-orbita' && order.status === 'awaiting-approval')
    expect(waiting.some((order) => order.lines.some((line) => line.itemId === vodka?.item.id))).toBe(true)
  })

  it('the feed holds the planted stories and nothing else', () => {
    const { exceptions } = at(label)
    expect(exceptions.map((exception) => exception.kind).sort()).toEqual(
      [
        'consumption-above-standard',
        'event-stock-unreconciled',
        'import-failed',
        'maintenance-overdue',
        'no-show-rate',
        'promoter-no-show',
        'room-out-of-order',
        'stock-out-forecast',
        'stock-variance',
        'supplier-price-rise',
        'temperature-overdue',
      ].sort(),
    )
  })
})
