import { theoreticalUsageBetween, theoreticalUsageOnDay } from '../domain/costing'
import { eventStockForecast } from '../domain/forecast'
import { dayOfIndex, dayTotals, slotStart } from '../domain/sales'
import { catalogueFor } from '../seed/catalogue'
import type { SeedUnit } from '../types/organization'
import type { StockCount, StockItem, StockMovement, StockTransfer } from '../types/shared'
import { atHour, businessToday, dayAt, dayKey, round, type Gen } from './gen'
import { signerOf } from './people'
import { PLANTED } from './planted'
import type { Rng } from './rng'

/** Where an item is kept, by industry and catalogue store. The last place in a split is where it is used. */
const SPLITS: Record<string, Record<string, [location: string, share: number][]>> = {
  hotel: {
    housekeeping: [['warehouse', 0.6], ['housekeeping', 0.4]],
    minibar: [['warehouse', 0.5], ['minibar', 0.5]],
  },
  restaurant: { cellar: [['cellar', 0.85], ['bar', 0.15]] },
  nightclub: { bars: [['stockroom', 0.5], ['main-bar', 0.25], ['terrace-bar', 0.13], ['vip-bar', 0.12]] },
}

/** The stock locations that are counted every week. */
const COUNTED: Record<SeedUnit['industry'], string[]> = {
  hotel: ['housekeeping', 'minibar'],
  cafe: ['stockroom'],
  restaurant: ['kitchen', 'cellar', 'bar'],
  nightclub: ['stockroom'],
}

const storeOf = (unit: SeedUnit) => {
  const catalogue = catalogueFor(unit.industry, { barMenu: unit.barMenu, services: unit.restaurant?.services.map((service) => service.id) })
  return new Map(catalogue.stock.map((entry) => [entry.key, entry.store]))
}

const placesOf = (unit: SeedUnit, store: string): [location: string, share: number][] => SPLITS[unit.industry]?.[store] ?? [[store, 1]]
const locationId = (unit: SeedUnit, id: string) => `loc-${unit.code}-${id}`
const whole = (item: StockItem, qty: number) => (item.unit === 'pcs' ? Math.round(qty) : round(qty, 2))

function spread(unit: SeedUnit, item: StockItem, store: string, total: number, exact = false): Record<string, number> {
  const places = placesOf(unit, store)
  const balances: Record<string, number> = {}
  let rest = total
  places.forEach(([place, share], index) => {
    const last = index === places.length - 1
    const qty = last ? rest : exact ? round(total * share, 2) : whole(item, total * share)
    balances[locationId(unit, place)] = Math.max(0, exact ? round(qty, 2) : whole(item, qty))
    rest -= qty
  })
  return balances
}

/** A typical daily use for something no recipe draws on: cleaning, packaging, spares. */
function typicalUse(rng: Rng, unit: SeedUnit, item: StockItem): number {
  const size = unit.industry === 'hotel' ? 2.2 : unit.industry === 'nightclub' ? 1.6 : (unit.itemsPerDay ?? 500) / 600
  if (/Glassware|Maintenance spares|Staff|Guest services|Safety and production/.test(item.category)) return round(rng.float(0.05, 0.6) * size, 2)
  if (item.category === 'Linen') return round(rng.float(0.2, 1.5), 2)
  if (item.category === 'Minibar') return round(rng.float(3, 14), 1)
  if (item.unit === 'pcs') return round(rng.float(2, 28) * size, 1)
  return round(rng.float(0.15, 1.6) * size, 2)
}

/**
 * Daily use, par level, reorder point and what is on hand now. Runs after the
 * sales exist, because use follows what was sold.
 */
export function generateStockLevels(gen: Gen): void {
  for (const unit of gen.world.units) {
    const rng = gen.rng.fork(`stock/${unit.id}`)
    const stores = storeOf(unit)
    const items = gen.world.stockItems.filter((item) => item.unitId === unit.id)
    const cube = gen.world.sales[unit.id]

    // Average use per trading day over the four weeks before today.
    const recipeUse = new Map<string, number>()
    let tradingDays = 0
    if (cube) {
      const last = cube.days - 1
      for (let day = last - 28; day < last; day++) if (dayTotals(cube, day).items > 0) tradingDays++
      const usage = theoreticalUsageBetween(gen.world, unit, slotStart(cube, unit, last - 28, unit.businessDay.startHour), slotStart(cube, unit, last, unit.businessDay.startHour))
      for (const [itemId, qty] of usage) recipeUse.set(itemId, qty / Math.max(1, tradingDays))
    }

    // What the hotel's rooms use, from the housekeeping records of the last two weeks.
    const hotel = gen.world.hotels[unit.id]
    const roomUse = new Map<string, number>()
    if (hotel) {
      for (const task of hotel.housekeeping) {
        if (!task.consumables || task.date < dayAt(gen.today, -14)) continue
        for (const [key, qty] of Object.entries(task.consumables)) roomUse.set(key, (roomUse.get(key) ?? 0) + qty / 14)
      }
    }

    const forecast = unit.industry === 'nightclub' ? eventStockForecast(gen.world, unit.id, gen.anchor) : null
    // A few items sit below their reorder point, so the alerts have something to say.
    const low = new Set(rng.sample(items.filter((item) => !item.perishable && !recipeUse.has(item.id)), 4).map((item) => item.id))

    for (const item of items) {
      const store = stores.get(item.key) ?? 'stockroom'
      const sold = recipeUse.get(item.id) ?? 0
      item.dailyUsage = sold > 0 ? round(sold, 3) : (roomUse.get(item.key) ? round(roomUse.get(item.key) ?? 0, 1) : typicalUse(rng, unit, item))
      const cover = unit.industry === 'nightclub' ? 4 : item.perishable ? 2.5 : 12
      item.par = Math.max(1, item.unit === 'pcs' ? Math.ceil(item.dailyUsage * cover) : round(item.dailyUsage * cover, 1))
      item.reorderPoint = whole(item, item.par * (item.perishable ? 0.35 : 0.4))

      const need = forecast?.need.get(item.id) ?? 0
      if (unit.id === PLANTED.club.unitId && item.key === PLANTED.club.vodkaKey && need > 0) {
        // Vodka covers a little over half of what the nights up to Saturday are forecast to pour (spec 7.4).
        item.balances = spread(unit, item, store, round(need * PLANTED.club.vodkaCover, 2), true)
      } else if (need > 0) {
        item.balances = spread(unit, item, store, Math.ceil(need * rng.float(1.3, 2.2)) + 1)
      } else {
        const level = low.has(item.id) ? rng.float(0.1, 0.32) : rng.float(0.45, 0.95)
        item.balances = spread(unit, item, store, whole(item, item.par * level))
      }
    }
  }
}

/**
 * Two weeks of stock movements, the last two weekly counts and the transfers
 * between locations. Counts are worked back from what is on hand now, so the
 * figures since the last count add up.
 */
export function generateStockHistory(gen: Gen): void {
  const { anchor, today } = gen
  for (const unit of gen.world.units) {
    const rng = gen.rng.fork(`stock-history/${unit.id}`)
    const stores = storeOf(unit)
    const items = gen.world.stockItems.filter((item) => item.unitId === unit.id)
    const itemById = new Map(items.map((item) => [item.id, item]))
    const itemByKey = new Map(items.map((item) => [item.key, item]))
    const cube = gen.world.sales[unit.id]
    const tonight = businessToday(unit, anchor)
    const movements: StockMovement[] = []
    let note = 4000

    const move = (item: StockItem, place: string, at: Date, type: StockMovement['type'], qty: number, extra: Partial<StockMovement> = {}) => {
      if (qty === 0 || at > anchor) return
      movements.push({ id: gen.id('mov', unit.code), unitId: unit.id, itemId: item.id, locationId: locationId(unit, place), at, type, qty: round(qty, 3), ...extra })
    }
    const usedAt = (item: StockItem) => placesOf(unit, stores.get(item.key) ?? 'stockroom').slice(-1)[0][0]
    const receivedAt = (item: StockItem) => placesOf(unit, stores.get(item.key) ?? 'stockroom')[0][0]

    /* ----- Use: what the recipes say each day's sales drew down ----- */
    const usedOn = new Map<string, Map<string, number>>()
    if (cube) {
      for (let day = cube.days - 15; day < cube.days; day++) {
        const usage = theoreticalUsageOnDay(gen.world, unit.id, day)
        if (usage.size === 0) continue
        const date = dayOfIndex(cube, day)
        const closing = atHour(date, Math.min(unit.closes, 29) + 0.25)
        const at = closing > cube.importedThrough ? cube.importedThrough : closing
        usedOn.set(dayKey(date), usage)
        for (const [itemId, qty] of usage) {
          const item = itemById.get(itemId)
          if (!item) continue
          if (unit.industry === 'nightclub' && (stores.get(item.key) ?? '') === 'bars') {
            // Poured across the three bars.
            for (const [place, share] of placesOf(unit, 'bars').slice(1)) move(item, place, at, 'usage', -qty * (share / 0.5), { reference: 'POS import', note: 'Theoretical use from sales' })
          } else move(item, usedAt(item), at, 'usage', -qty, { reference: 'POS import', note: 'Theoretical use from sales' })
        }
      }
    }

    /* ----- Hotel: what housekeeping issued to the floors ----- */
    const hotel = gen.world.hotels[unit.id]
    if (hotel) {
      const issued = new Map<string, Map<string, number>>()
      for (const task of hotel.housekeeping) {
        if (!task.consumables || task.date < dayAt(today, -15)) continue
        const key = dayKey(task.date)
        const day = issued.get(key) ?? new Map<string, number>()
        for (const [itemKey, qty] of Object.entries(task.consumables)) {
          const item = itemByKey.get(itemKey)
          if (item) day.set(item.id, (day.get(item.id) ?? 0) + qty)
        }
        issued.set(key, day)
      }
      for (let offset = -14; offset <= 0; offset++) {
        const date = dayAt(today, offset)
        const day = issued.get(dayKey(date))
        if (!day) continue
        usedOn.set(dayKey(date), day)
        for (const [itemId, qty] of day) {
          const item = itemById.get(itemId)
          if (item) move(item, 'housekeeping', atHour(date, 15.75), 'issue', -qty, { note: 'Used in rooms, from housekeeping records' })
        }
      }
    }

    /* ----- Receipts ----- */
    const supplierName = (item: StockItem) => gen.world.suppliers.find((supplier) => supplier.id === item.supplierId)?.name
    for (let offset = -14; offset <= 0; offset++) {
      const date = dayAt(tonight, offset)
      // A night venue takes deliveries on Wednesdays, before the weekend, and never on the day itself.
      if (unit.industry === 'nightclub' && (date.getDay() !== 3 || offset === 0)) continue
      const by = signerOf(gen, rng, unit.id)
      for (const item of items) {
        const daily = item.perishable && unit.industry !== 'nightclub'
        const weekly = !daily && (unit.industry === 'nightclub' ? item.dailyUsage > 0 : (offset + 14 + item.name.length) % 7 === 0)
        if (!daily && !weekly) continue
        if (daily && rng.chance(0.25)) continue
        if (weekly && unit.industry !== 'nightclub' && rng.chance(0.3)) continue
        const qty = whole(item, item.dailyUsage * (daily ? rng.float(0.9, 1.6) : unit.industry === 'nightclub' ? rng.float(2.4, 3.2) : rng.float(5, 9)))
        move(item, receivedAt(item), atHour(date, unit.industry === 'nightclub' ? 11 : rng.float(6.2, 9.5)), 'receipt', Math.max(item.unit === 'pcs' ? 1 : 0.5, qty), { reference: `DN-${unit.code}-${++note}`, note: supplierName(item), by })
      }
    }
    for (const order of gen.world.purchaseOrders) {
      if (order.unitId !== unit.id || !order.receipt || order.receipt.at < dayAt(today, -14)) continue
      // The club's stock is counted before each night; its orders are booked in with the Wednesday delivery.
      if (unit.industry === 'nightclub') continue
      for (const line of order.lines) {
        const item = itemById.get(line.itemId)
        if (item) move(item, receivedAt(item), order.receipt.at, 'receipt', line.qty, { reference: order.number, note: supplierName(item), by: order.receipt.by })
      }
    }

    /* ----- Waste ----- */
    const perishables = items.filter((item) => item.perishable)
    for (let offset = -14; offset <= 0; offset++) {
      const date = dayAt(tonight, offset)
      if (unit.industry === 'hotel' || (cube && !usedOn.has(dayKey(date)))) continue
      const by = signerOf(gen, rng, unit.id)
      if (unit.industry === 'nightclub') {
        const spirits = items.filter((item) => item.category === 'Spirits' && item.key !== PLANTED.club.vodkaKey)
        if (spirits.length > 0) move(rng.pick(spirits), 'main-bar', atHour(date, 26 + rng.float(0, 2)), 'waste', -1, { note: 'Broken bottle', by })
        continue
      }
      for (const item of rng.sample(perishables, unit.industry === 'cafe' ? 4 : 3)) {
        const bakery = item.category === 'Bakery'
        move(item, usedAt(item), atHour(date, bakery ? unit.closes : rng.float(11, 22)), 'waste', -(item.unit === 'pcs' ? rng.int(1, 4) : round(rng.float(0.1, 0.9), 2)), { note: bakery ? 'Unsold at close' : rng.pick(['Past its date', 'Spoiled', 'Dropped', 'Overproduction']), by })
      }
    }

    /* ----- Transfers between locations ----- */
    const transfers: StockTransfer[] = []
    const transfer = (from: string, to: string, at: Date, status: StockTransfer['status'], lines: { item: StockItem; qty: number }[], eventId?: string) => {
      if (lines.length === 0) return
      const record: StockTransfer = {
        id: gen.id('tr', unit.code),
        unitId: unit.id,
        fromLocationId: locationId(unit, from),
        toLocationId: locationId(unit, to),
        at,
        status,
        by: signerOf(gen, rng, unit.id),
        lines: lines.map((line) => ({ itemId: line.item.id, qty: line.qty })),
        eventId,
      }
      transfers.push(record)
      if (status !== 'received') return
      for (const line of lines) {
        move(line.item, from, at, 'transfer-out', -line.qty, { reference: record.id })
        move(line.item, to, at, 'transfer-in', line.qty, { reference: record.id })
      }
    }
    const some = (store: string, count: number, qty: (item: StockItem) => number) =>
      rng.sample(items.filter((item) => stores.get(item.key) === store), count).map((item) => ({ item, qty: Math.max(1, whole(item, qty(item))) }))

    if (unit.industry === 'hotel') {
      for (const offset of [-12, -5]) {
        transfer('warehouse', 'housekeeping', atHour(dayAt(today, offset), 8.5), 'received', some('housekeeping', 12, (item) => item.dailyUsage * 7))
        transfer('warehouse', 'minibar', atHour(dayAt(today, offset), 9), 'received', some('minibar', 8, (item) => item.dailyUsage * 6))
      }
      transfers.push({ id: gen.id('tr', unit.code), unitId: unit.id, fromLocationId: locationId(unit, 'warehouse'), toLocationId: locationId(unit, 'housekeeping'), at: new Date(anchor.getTime() - 50 * 60_000), status: 'requested', by: signerOf(gen, rng, unit.id, 'Housekeeping'), lines: some('housekeeping', 6, (item) => item.dailyUsage * 4).map((line) => ({ itemId: line.item.id, qty: line.qty })) })
    } else if (unit.industry === 'restaurant') {
      for (const offset of [-11, -6, -2]) transfer('cellar', 'bar', atHour(dayAt(today, offset), 16.5), 'received', some('cellar', 6, (item) => item.dailyUsage * 4))
    } else if (unit.industry === 'nightclub') {
      const bars = placesOf(unit, 'bars').slice(1)
      for (const event of gen.world.nightclubs[unit.id]?.events ?? []) {
        const daysAway = (event.doorsAt.getTime() - anchor.getTime()) / 86_400_000
        if (daysAway < -14 || daysAway > 1) continue
        const hoursToDoors = (event.doorsAt.getTime() - anchor.getTime()) / 3_600_000
        const status: StockTransfer['status'] = hoursToDoors <= 1 ? 'received' : hoursToDoors <= 3 ? 'in-transit' : 'requested'
        const at = new Date(Math.min(anchor.getTime() - 20 * 60_000, event.doorsAt.getTime() - (status === 'requested' ? 6 : 2) * 3_600_000))
        for (const [bar, share] of bars) {
          // What is handed to a bar for the night; tonight's handover is already in the bar's balance.
          transfer('stockroom', bar, at, status, some('bars', 9, (item) => item.dailyUsage * share * 2 * event.fill).filter((line) => line.item.key !== PLANTED.club.vodkaKey), event.id)
        }
      }
    }

    /* ----- Counts: one last night, one a week before ----- */
    const counts: StockCount[] = []
    const countHour = unit.industry === 'nightclub' ? 17 : unit.industry === 'hotel' ? 16 : Math.min(unit.closes, 23) + 0.5
    const lastCount = atHour(dayAt(tonight, -1), countHour)
    const previousCount = atHour(dayAt(tonight, -8), countHour)
    const before = atHour(dayAt(tonight, -15), countHour)
    const usedBetween = (from: Date, to: Date): Map<string, number> => {
      if (cube) return theoreticalUsageBetween(gen.world, unit, from, to)
      const total = new Map<string, number>()
      for (const task of hotel?.housekeeping ?? []) {
        if (!task.consumables || !task.completedAt || task.completedAt < from || task.completedAt >= to) continue
        for (const [key, qty] of Object.entries(task.consumables)) {
          const item = itemByKey.get(key)
          if (item) total.set(item.id, (total.get(item.id) ?? 0) + qty)
        }
      }
      return total
    }
    const story = PLANTED.milk

    for (const place of COUNTED[unit.industry]) {
      const location = locationId(unit, place)
      const counted = items.filter((item) => item.balances[location] !== undefined)
      if (counted.length === 0) continue
      const since = new Map<string, number>()
      for (const movement of movements) {
        if (movement.locationId === location && movement.at > lastCount) since.set(movement.itemId, (since.get(movement.itemId) ?? 0) + movement.qty)
      }

      for (const [at, from, isLast] of [[previousCount, before, false], [lastCount, previousCount, true]] as const) {
        const usage = usedBetween(from, at)
        const count: StockCount = { id: gen.id('count', unit.code), unitId: unit.id, locationId: location, countedAt: at, periodStart: from, by: signerOf(gen, rng, unit.id), lines: [] }
        for (const item of counted) {
          // Use is booked where the item is used; a split item's other stores see none.
          const used = usedAt(item) === place ? round(usage.get(item.id) ?? 0, 2) : 0
          const onHand = isLast ? Math.max(0, (item.balances[location] ?? 0) - (since.get(item.id) ?? 0)) : item.par * rng.float(0.4, 0.95) * (item.balances[location] !== undefined && placesOf(unit, stores.get(item.key) ?? '').length > 1 ? 0.5 : 1)
          const countedQty = whole(item, onHand)
          let missing = 0
          if (isLast && unit.id === story.unitId && item.key === story.itemKey) {
            // Mlin Jarun's milk: 7% of the week's use cannot be explained (spec 7.4).
            missing = round((used * story.variancePct) / 100, 2)
          } else if (used > 0 && rng.chance(0.2)) {
            missing = whole(item, used * rng.float(-0.01, 0.015))
          } else if (used === 0 && item.unit === 'pcs' && rng.chance(0.04)) {
            missing = rng.pick([-1, 1, 1, 2])
          }
          count.lines.push({ itemId: item.id, expected: round(countedQty + missing, 2), counted: countedQty, usage: used })
          if (missing !== 0) move(item, place, at, 'count-adjustment', -missing, { reference: count.id, note: 'Stock count', by: count.by })
        }
        counts.push(count)
      }
    }

    movements.sort((a, b) => b.at.getTime() - a.at.getTime())
    gen.world.stockMovements.push(...movements)
    gen.world.stockCounts.push(...counts)
    gen.world.stockTransfers.push(...transfers)
  }
}
