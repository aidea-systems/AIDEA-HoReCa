import { itemCostAt } from '../domain/costing'
import { eventStockForecast } from '../domain/forecast'
import { BEEF_ITEM_KEYS } from '../seed/reference'
import type { SeedUnit } from '../types/organization'
import type { PurchaseOrder, PurchaseOrderStatus, StockItem, Supplier } from '../types/shared'
import { hoursBefore, round, unitsOfCompany, type Gen } from './gen'
import { signerOf, staffOf } from './people'
import { PLANTED } from './planted'
import type { Rng } from './rng'

const HOUR = 3_600_000

/** Thirty orders per company (spec 7.3). Exactly two of them wait for approval. */
const STATUS_MIX: [status: PurchaseOrderStatus, count: number][] = [
  ['received', 20],
  ['sent', 3],
  ['approved', 2],
  ['draft', 1],
  ['rejected', 1],
  ['changes-requested', 1],
]

/** The two orders awaiting approval in each company: which unit, what kind of supplier, and why. */
const AWAITING: Record<string, { unitId: string; supplier: string; itemKeys?: string[]; note: string; hoursAgo: number }[]> = {
  'navela-hotels': [
    { unitId: 'hotel-navela', supplier: 'Tekstil Dalma', note: 'Towels and bed linen to bring floors 3 and 4 back to par before the holidays.', hoursAgo: 20 },
    { unitId: 'navela-terrace', supplier: 'Podrum Lovor', note: 'Wine for the festive dinners.', hoursAgo: 5 },
  ],
  'mlin-coffee': [
    { unitId: 'mlin-centar', supplier: 'Kava Uvoz Adria', note: 'Monthly coffee order, with the single-origin for the retail shelf.', hoursAgo: 7 },
    { unitId: 'mlin-jarun', supplier: 'Papir Pak', note: 'Takeaway cups and lids before the weekend.', hoursAgo: 26 },
  ],
  'sol-i-dim': [
    { unitId: PLANTED.beef.unitId, supplier: PLANTED.beef.supplier, itemKeys: BEEF_ITEM_KEYS, note: `Prices are ${PLANTED.beef.risePct}% above the last order from this supplier.`, hoursAgo: 19 },
    { unitId: 'dim', supplier: 'Ribarnica Val', note: 'Fish for the weekend.', hoursAgo: 4 },
  ],
  'orbita-events': [
    { unitId: PLANTED.club.unitId, supplier: 'Žestoka Pića Trgovina', itemKeys: [PLANTED.club.vodkaKey, 'premium-vodka-0-7-l', 'gin-0-7-l'], note: 'The forecast shows vodka running out before the Saturday event.', hoursAgo: 3 },
    { unitId: PLANTED.club.unitId, supplier: 'Ambalaža Nova', note: 'Wristbands, cups and cloakroom rolls.', hoursAgo: 22 },
  ],
}

const REASONS = ['Below the reorder point', 'Extra stock for the weekend', 'Replacement for damaged items', 'Needed for a new menu item', 'Running low after a busy week']
const COLD_CHAIN = ['fresh', 'dairy', 'fish', 'butcher']

export function generateProcurement(gen: Gen): void {
  const { anchor } = gen
  const owner = gen.world.users.find((user) => user.grants.some((grant) => grant.roleId === 'owner'))?.name ?? 'Owner'
  const controller = gen.world.users.find((user) => user.grants.some((grant) => grant.roleId === 'finance'))?.name ?? owner

  for (const company of gen.world.companies) {
    const rng = gen.rng.fork(`procurement/${company.id}`)
    const units = unitsOfCompany(gen.world, company.id)
    const suppliers = gen.world.suppliers.filter((supplier) => supplier.companyId === company.id)
    const itemsOf = (unit: SeedUnit, supplier: Supplier) => gen.world.stockItems.filter((item) => item.unitId === unit.id && item.supplierId === supplier.id)
    const managerOf = (unit: SeedUnit) => staffOf(gen, unit.id, 'Management').find((employee) => employee.userId)?.name ?? owner
    const orders: PurchaseOrder[] = []

    const build = (unit: SeedUnit, supplier: Supplier, status: PurchaseOrderStatus, createdAt: Date, picked: StockItem[], note?: string): PurchaseOrder => {
      const lines = picked.map((item) => {
        const cover = item.perishable ? rng.float(1.5, 3) : rng.float(4, 9)
        const qty = Math.max(1, item.unit === 'pcs' ? Math.ceil(item.dailyUsage * cover) : round(item.dailyUsage * cover, 1))
        return { itemId: item.id, name: item.name, qty, unit: item.unit, price: itemCostAt(gen.world, item, createdAt) }
      })
      const order: PurchaseOrder = {
        id: gen.id('po', unit.code),
        number: '',
        unitId: unit.id,
        companyId: company.id,
        supplierId: supplier.id,
        status,
        createdAt,
        createdBy: signerOf(gen, rng, unit.id, unit.industry === 'restaurant' ? 'Kitchen' : unit.industry === 'hotel' ? 'Finance' : 'Management'),
        expectedAt: new Date(createdAt.getTime() + (supplier.leadTimeDays * 24 + rng.int(6, 14)) * HOUR),
        lines,
        total: round(lines.reduce((sum, line) => sum + line.qty * line.price, 0), 2),
        note,
      }
      orders.push(order)
      return order
    }

    const anyOrder = (status: PurchaseOrderStatus, createdAt: Date) => {
      for (let attempt = 0; attempt < 40; attempt++) {
        const unit = rng.weighted(units.map((entry) => [entry, entry.industry === 'hotel' ? 3 : 2] as const))
        const supplier = rng.pick(suppliers)
        const available = itemsOf(unit, supplier)
        if (available.length < 2) continue
        return build(unit, supplier, status, createdAt, rng.sample(available, Math.min(available.length, rng.int(2, 6))))
      }
      throw new Error(`No supplier with items in ${company.name}`)
    }

    for (const [status, count] of STATUS_MIX) {
      for (let index = 0; index < count; index++) {
        if (status === 'received') {
          const receivedAt = hoursBefore(anchor, rng.float(3, 56 * 24))
          const order = anyOrder(status, new Date(receivedAt.getTime() - rng.float(30, 150) * HOUR))
          const supplier = suppliers.find((entry) => entry.id === order.supplierId)
          const unit = units.find((entry) => entry.id === order.unitId)
          order.expectedAt = new Date(receivedAt.getTime() - (rng.chance(supplier?.onTime ?? 0.9) ? rng.float(0, 5) : -rng.float(8, 30)) * HOUR)
          order.decision = { outcome: 'approved', by: order.total > 1500 ? controller : unit ? managerOf(unit) : owner, at: new Date(order.createdAt.getTime() + rng.float(1, 20) * HOUR) }
          order.receipt = {
            at: receivedAt,
            by: signerOf(gen, rng, order.unitId),
            temperatureC: unit?.industry === 'restaurant' && COLD_CHAIN.includes(supplier?.category ?? '') ? round(rng.float(1.5, 4.5), 1) : undefined,
            complete: rng.chance(0.92),
          }
        } else if (status === 'sent' || status === 'approved') {
          const order = anyOrder(status, hoursBefore(anchor, status === 'sent' ? rng.float(8, 44) : rng.float(4, 22)))
          const unit = units.find((entry) => entry.id === order.unitId)
          order.decision = { outcome: 'approved', by: order.total > 1500 ? controller : unit ? managerOf(unit) : owner, at: new Date(Math.min(anchor.getTime() - 20 * 60_000, order.createdAt.getTime() + rng.float(1, 6) * HOUR)) }
          order.expectedAt = new Date(anchor.getTime() + rng.float(6, 70) * HOUR)
        } else if (status === 'draft') {
          anyOrder(status, hoursBefore(anchor, rng.float(0.5, 5))).expectedAt = new Date(anchor.getTime() + rng.float(30, 90) * HOUR)
        } else {
          const order = anyOrder(status, hoursBefore(anchor, status === 'rejected' ? rng.float(80, 300) : rng.float(26, 70)))
          order.decision = {
            outcome: status === 'rejected' ? 'rejected' : 'changes-requested',
            by: controller,
            at: new Date(order.createdAt.getTime() + rng.float(2, 18) * HOUR),
            comment: status === 'rejected' ? 'Over budget for this month. Split the order across two months.' : 'Reduce the quantities to two weeks of cover.',
          }
        }
      }
    }

    // The two that wait for approval.
    for (const plan of AWAITING[company.id] ?? []) {
      const unit = units.find((entry) => entry.id === plan.unitId)
      const supplier = suppliers.find((entry) => entry.name === plan.supplier)
      if (!unit || !supplier) throw new Error(`Planned order has no unit or supplier: ${plan.unitId}, ${plan.supplier}`)
      const available = itemsOf(unit, supplier)
      const picked = plan.itemKeys ? available.filter((item) => plan.itemKeys?.includes(item.key)) : rng.sample(available, Math.min(available.length, rng.int(4, 6)))
      if (picked.length === 0) throw new Error(`${supplier.name} delivers nothing to ${unit.name}`)
      const order = build(unit, supplier, 'awaiting-approval', hoursBefore(anchor, plan.hoursAgo), picked, plan.note)
      order.expectedAt = new Date(anchor.getTime() + (supplier.leadTimeDays * 24 + 8) * HOUR)
      if (unit.id === PLANTED.beef.unitId && supplier.name === PLANTED.beef.supplier) {
        // The Head Chef placed it, so the manager sees who is asking.
        order.createdBy = staffOf(gen, unit.id, 'Kitchen').find((employee) => employee.userId)?.name ?? order.createdBy
      }
      if (unit.id === PLANTED.club.unitId && plan.itemKeys?.includes(PLANTED.club.vodkaKey)) {
        // Enough vodka to cover the forecast, in cases of six.
        const vodka = picked.find((item) => item.key === PLANTED.club.vodkaKey)
        const line = order.lines.find((entry) => entry.itemId === vodka?.id)
        const need = vodka ? (eventStockForecast(gen.world, unit.id, anchor)?.need.get(vodka.id) ?? 0) : 0
        const onHand = vodka ? Object.values(vodka.balances).reduce((sum, qty) => sum + qty, 0) : 0
        if (line) line.qty = Math.max(12, Math.ceil(((need - onHand) * 1.6) / 6) * 6)
        order.total = round(order.lines.reduce((sum, entry) => sum + entry.qty * entry.price, 0), 2)
      }
    }

    // Number them per unit, oldest first.
    const counters = new Map<string, number>()
    orders.sort((a, b) => a.createdAt.getTime() - b.createdAt.getTime())
    for (const order of orders) {
      const unit = units.find((entry) => entry.id === order.unitId)
      const next = (counters.get(order.unitId) ?? 0) + 1
      counters.set(order.unitId, next)
      order.number = `PO-${unit?.code ?? 'XX'}-${String(next).padStart(4, '0')}`
    }
    gen.world.purchaseOrders.push(...orders)
    generateRequests(gen, rng, units, orders)
  }
  gen.world.purchaseOrders.sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime())
}

function generateRequests(gen: Gen, rng: Rng, units: SeedUnit[], orders: PurchaseOrder[]): void {
  const statuses = ['open', 'open', 'converted', 'converted', 'declined'] as const
  statuses.forEach((status, index) => {
    const order = status === 'converted' ? orders.filter((entry) => entry.status === 'received' || entry.status === 'sent')[index] : undefined
    const unit = units.find((entry) => entry.id === order?.unitId) ?? rng.pick(units)
    const items = gen.world.stockItems.filter((item) => item.unitId === unit.id)
    const lines = order
      ? order.lines.slice(0, 3).map((line) => ({ itemId: line.itemId, name: line.name, qty: line.qty, unit: line.unit }))
      : rng.sample(items, rng.int(1, 3)).map((item) => ({ itemId: item.id, name: item.name, qty: Math.max(1, Math.ceil(item.dailyUsage * rng.float(3, 7))), unit: item.unit }))
    gen.world.purchaseRequests.push({
      id: gen.id('pr', unit.code),
      unitId: unit.id,
      requestedBy: signerOf(gen, rng, unit.id),
      requestedAt: order ? new Date(order.createdAt.getTime() - rng.float(2, 20) * HOUR) : hoursBefore(gen.anchor, status === 'open' ? rng.float(1, 30) : rng.float(60, 200)),
      status,
      reason: rng.pick(REASONS),
      lines,
      orderId: order?.id,
    })
  })
}
