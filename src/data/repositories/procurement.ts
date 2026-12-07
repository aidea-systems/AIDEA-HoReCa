import { priceHistory } from '../domain/costing'
import type { PurchaseOrder, PurchaseOrderStatus, StockItem, Supplier } from '../types/shared'
import type { DemoWorld } from '../types/world'
import { nextId } from '../store'
import { ActionError, found, read, round2, unitOf, write } from './runtime'

const DAY = 86_400_000

/* ---------- Views ---------- */

export interface PurchaseOrderView {
  id: string
  number: string
  unitId: string
  companyId: string
  supplierId: string
  supplierName: string
  status: PurchaseOrderStatus
  createdAt: Date
  createdBy: string
  expectedAt: Date
  lines: { itemId: string; name: string; qty: number; unit: string; price: number; amount: number }[]
  total: number
  note?: string
  decision?: { outcome: 'approved' | 'rejected' | 'changes-requested'; by: string; at: Date; comment?: string }
  /** Set once the goods have been received. */
  receipt?: { at: Date; by: string; temperatureC?: number; complete: boolean }
}

export interface PurchaseRequestView {
  id: string
  unitId: string
  requestedBy: string
  requestedAt: Date
  status: 'open' | 'converted' | 'declined'
  reason: string
  lines: { itemId: string; name: string; qty: number; unit: string }[]
  /** The order it became. */
  order?: { id: string; number: string }
}

export interface SupplierView {
  id: string
  name: string
  category: string
  city: string
  contactName: string
  email: string
  phone: string
  paymentTermsDays: number
  leadTimeDays: number
  /** Share of deliveries on time, 0 to 1. */
  onTime: number
  /** 1 to 5. */
  rating: number
  /** Stock items this unit buys from the supplier. */
  items: number
  /** Orders of this unit that are not yet received, rejected or still a draft. */
  openOrders: number
  /** Ordered by this unit over the last 90 days, EUR. */
  spend: number
  /** The most recent price change on this unit's items: the average change, as a ratio. */
  lastPriceChange?: { at: Date; change: number; items: number }
}

export interface SupplierPriceView {
  itemId: string
  itemName: string
  unit: string
  price: number
  previousPrice?: number
  /** (price - previous) / previous. */
  change?: number
  changedAt?: Date
  /** Oldest first. */
  history: { from: Date; price: number }[]
}

export interface SupplierDetailView extends SupplierView {
  prices: SupplierPriceView[]
  /** Orders of this unit with the supplier, newest first. */
  orders: PurchaseOrderView[]
}

/* ---------- Helpers ---------- */

function toOrderView(world: DemoWorld, order: PurchaseOrder): PurchaseOrderView {
  return {
    id: order.id,
    number: order.number,
    unitId: order.unitId,
    companyId: order.companyId,
    supplierId: order.supplierId,
    supplierName: world.suppliers.find((supplier) => supplier.id === order.supplierId)?.name ?? 'Supplier',
    status: order.status,
    createdAt: order.createdAt,
    createdBy: order.createdBy,
    expectedAt: order.expectedAt,
    lines: order.lines.map((line) => ({ ...line, amount: Math.round(line.qty * line.price * 100) / 100 })),
    total: order.total,
    note: order.note,
    decision: order.decision ? { ...order.decision } : undefined,
    receipt: order.receipt ? { ...order.receipt } : undefined,
  }
}

const OPEN_STATUSES: PurchaseOrderStatus[] = ['awaiting-approval', 'changes-requested', 'approved', 'sent']

/** The latest price change of a supplier on some items, averaged over the items that changed on that day. */
function lastPriceChangeOf(world: DemoWorld, items: StockItem[], asOf: Date): SupplierView['lastPriceChange'] {
  const changes: { at: Date; change: number }[] = []
  for (const item of items) {
    const history = priceHistory(world, item).filter((price) => price.from <= asOf)
    const latest = history[history.length - 1]
    const previous = history[history.length - 2]
    if (latest && previous && previous.price > 0) changes.push({ at: latest.from, change: (latest.price - previous.price) / previous.price })
  }
  if (changes.length === 0) return undefined
  const newest = Math.max(...changes.map((change) => change.at.getTime()))
  const same = changes.filter((change) => newest - change.at.getTime() < DAY)
  return { at: new Date(newest), change: same.reduce((total, change) => total + change.change, 0) / same.length, items: same.length }
}

function toSupplierView(world: DemoWorld, supplier: Supplier, unitId: string, asOf: Date): SupplierView {
  const items = world.stockItems.filter((item) => item.unitId === unitId && item.supplierId === supplier.id)
  const orders = world.purchaseOrders.filter((order) => order.unitId === unitId && order.supplierId === supplier.id)
  const since = asOf.getTime() - 90 * DAY
  return {
    id: supplier.id,
    name: supplier.name,
    category: supplier.category,
    city: supplier.city,
    contactName: supplier.contactName,
    email: supplier.email,
    phone: supplier.phone,
    paymentTermsDays: supplier.paymentTermsDays,
    leadTimeDays: supplier.leadTimeDays,
    onTime: supplier.onTime,
    rating: supplier.rating,
    items: items.length,
    openOrders: orders.filter((order) => OPEN_STATUSES.includes(order.status)).length,
    spend: round2(orders.filter((order) => order.createdAt.getTime() >= since && order.status !== 'rejected' && order.status !== 'draft').reduce((total, order) => total + order.total, 0)),
    lastPriceChange: lastPriceChangeOf(world, items, asOf),
  }
}

/* ---------- Reads ---------- */

/** Purchase orders, newest first. Narrow by unit or by status. */
export function listPurchaseOrders(filter: { unitIds?: string[]; statuses?: PurchaseOrderStatus[] } = {}): Promise<PurchaseOrderView[]> {
  return read((world) =>
    world.purchaseOrders
      .filter((order) => (!filter.unitIds || filter.unitIds.includes(order.unitId)) && (!filter.statuses || filter.statuses.includes(order.status)))
      .sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime())
      .map((order) => toOrderView(world, order)),
  )
}

export function getPurchaseOrder(orderId: string): Promise<PurchaseOrderView> {
  return read((world) => toOrderView(world, found(world.purchaseOrders.find((order) => order.id === orderId), 'The purchase order')))
}

/** Purchase requests of a unit, newest first. */
export function listPurchaseRequests(unitId: string): Promise<PurchaseRequestView[]> {
  return read((world) => {
    unitOf(world, unitId)
    return world.purchaseRequests
      .filter((request) => request.unitId === unitId)
      .sort((a, b) => b.requestedAt.getTime() - a.requestedAt.getTime())
      .map((request) => {
        const order = request.orderId ? world.purchaseOrders.find((entry) => entry.id === request.orderId) : undefined
        return {
          id: request.id,
          unitId: request.unitId,
          requestedBy: request.requestedBy,
          requestedAt: request.requestedAt,
          status: request.status,
          reason: request.reason,
          lines: request.lines.map((line) => ({ ...line })),
          order: order ? { id: order.id, number: order.number } : undefined,
        }
      })
  })
}

/** The suppliers a unit buys from: those of its company that supply at least one of its stock items. */
export function listSuppliers(unitId: string): Promise<SupplierView[]> {
  return read((world, { asOf }) => {
    const unit = unitOf(world, unitId)
    return world.suppliers
      .filter((supplier) => supplier.companyId === unit.companyId)
      .map((supplier) => toSupplierView(world, supplier, unit.id, asOf))
      .filter((supplier) => supplier.items > 0 || supplier.openOrders > 0)
      .sort((a, b) => a.name.localeCompare(b.name))
  })
}

/** One supplier as a unit sees it: its prices on the unit's items, with their history, and the unit's orders. */
export function getSupplier(unitId: string, supplierId: string): Promise<SupplierDetailView> {
  return read((world, { asOf }) => {
    const unit = unitOf(world, unitId)
    const supplier = found(world.suppliers.find((entry) => entry.id === supplierId && entry.companyId === unit.companyId), 'The supplier')
    const prices = world.stockItems
      .filter((item) => item.unitId === unit.id && item.supplierId === supplier.id)
      .map((item): SupplierPriceView => {
        const history = priceHistory(world, item).filter((price) => price.from <= asOf)
        const latest = history[history.length - 1]
        const previous = history[history.length - 2]
        return {
          itemId: item.id,
          itemName: item.name,
          unit: item.unit,
          price: item.cost,
          previousPrice: previous?.price,
          change: latest && previous && previous.price > 0 ? (latest.price - previous.price) / previous.price : undefined,
          changedAt: previous ? latest?.from : undefined,
          history: history.map((price) => ({ from: price.from, price: price.price })),
        }
      })
      .sort((a, b) => (b.changedAt?.getTime() ?? 0) - (a.changedAt?.getTime() ?? 0) || a.itemName.localeCompare(b.itemName))
    return {
      ...toSupplierView(world, supplier, unit.id, asOf),
      prices,
      orders: world.purchaseOrders
        .filter((order) => order.unitId === unit.id && order.supplierId === supplier.id)
        .sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime())
        .map((order) => toOrderView(world, order)),
    }
  })
}

/* ---------- Demo actions ---------- */

/**
 * Decides a purchase order that is waiting for approval (spec 7.5). Once
 * decided, it is no longer in the notification panel.
 */
export function decidePurchaseOrder(orderId: string, decision: { outcome: 'approved' | 'rejected' | 'changes-requested'; by: string; comment?: string }): Promise<PurchaseOrderView> {
  return write((world, { now }) => {
    const order = found(world.purchaseOrders.find((entry) => entry.id === orderId), 'The purchase order')
    if (order.status !== 'awaiting-approval') throw new ActionError(`Purchase order ${order.number} is not waiting for approval.`)
    const comment = decision.comment?.trim() || undefined
    if (decision.outcome !== 'approved' && !comment) throw new ActionError('Say why, so the person who ordered knows what to change.')
    order.status = decision.outcome
    order.decision = { outcome: decision.outcome, by: decision.by, at: now, comment }
    return toOrderView(world, order)
  })
}

/** Approves a purchase order. */
export const approvePurchaseOrder = (orderId: string, options: { by: string; comment?: string }) => decidePurchaseOrder(orderId, { outcome: 'approved', ...options })

/**
 * Records the goods receipt of an approved or sent order: the order is closed
 * and what was delivered is booked into stock, at the place the item is kept.
 */
export function receivePurchaseOrder(orderId: string, receipt: { by: string; complete: boolean; temperatureC?: number }): Promise<PurchaseOrderView> {
  return write((world, { now }) => {
    const order = found(world.purchaseOrders.find((entry) => entry.id === orderId), 'The purchase order')
    if (order.status !== 'approved' && order.status !== 'sent') throw new ActionError(`Purchase order ${order.number} cannot be received: it is ${order.status.replace(/-/g, ' ')}.`)
    if (receipt.temperatureC !== undefined && !Number.isFinite(receipt.temperatureC)) throw new ActionError('Enter the delivery temperature as a number.')
    order.status = 'received'
    order.receipt = { at: now, by: receipt.by, complete: receipt.complete, temperatureC: receipt.temperatureC }
    for (const line of order.lines) {
      const item = world.stockItems.find((entry) => entry.id === line.itemId)
      const locationId = item ? Object.keys(item.balances)[0] : undefined
      if (!item || !locationId) continue
      item.balances[locationId] = round2((item.balances[locationId] ?? 0) + line.qty)
      world.stockMovements.push({ id: nextId(world, 'mov'), unitId: order.unitId, itemId: item.id, locationId, at: now, type: 'receipt', qty: line.qty, reference: order.number, note: 'Goods receipt', by: receipt.by })
    }
    return toOrderView(world, order)
  })
}

/* ---------- Quote comparison ---------- */

export interface OrderQuoteView {
  supplierId: string
  supplierName: string
  total: number
  /** Against the supplier the order went to, as a ratio. */
  difference: number
  leadTimeDays: number
  paymentTermsDays: number
  /** Share of deliveries on time, 0 to 1. */
  onTime: number
  /** The supplier the order went to. */
  chosen: boolean
  lowest: boolean
}

export interface OrderQuotesView {
  /** Lowest first. */
  quotes: OrderQuoteView[]
  /** Why the order did not go to the lowest quote. */
  reason?: string
}

/** Suppliers that sell the same kind of goods and can be asked to quote against each other. */
const QUOTE_GROUPS = [
  ['amenities', 'linen', 'cleaning', 'office'],
  ['drinks', 'wine', 'coffee'],
  ['fresh', 'butcher', 'fish', 'dairy', 'dry', 'bakery'],
]

/** A steady number between 0 and 1 from a text, so a quote reads the same every time. */
function steady(text: string): number {
  let hash = 2166136261
  for (let index = 0; index < text.length; index++) hash = Math.imul(hash ^ text.charCodeAt(index), 16777619)
  return ((hash >>> 0) % 10_000) / 10_000
}

/**
 * The quotes an order was compared on: the supplier it went to, and up to two
 * others who sell the same kind of goods. The sample set keeps no requests for
 * quotation, so the other quotes are worked out from the order: within a few
 * percent of it, the same every time.
 */
export function getOrderQuotes(orderId: string): Promise<OrderQuotesView> {
  return read((world) => {
    const order = found(world.purchaseOrders.find((entry) => entry.id === orderId), 'The purchase order')
    const chosen = found(world.suppliers.find((supplier) => supplier.id === order.supplierId), 'The supplier')
    const group = QUOTE_GROUPS.find((entry) => entry.includes(chosen.category)) ?? [chosen.category]
    const others = world.suppliers
      .filter((supplier) => supplier.companyId === chosen.companyId && supplier.id !== chosen.id && group.includes(supplier.category))
      .sort((a, b) => Number(b.category === chosen.category) - Number(a.category === chosen.category) || steady(order.id + a.id) - steady(order.id + b.id))
      .slice(0, 2)
    const quotes: OrderQuoteView[] = [chosen, ...others].map((supplier) => {
      const total = supplier.id === chosen.id ? order.total : round2(order.total * (0.96 + steady(`${order.id}|${supplier.id}`) * 0.13))
      return {
        supplierId: supplier.id,
        supplierName: supplier.name,
        total,
        difference: order.total > 0 ? (total - order.total) / order.total : 0,
        leadTimeDays: supplier.leadTimeDays,
        paymentTermsDays: supplier.paymentTermsDays,
        onTime: supplier.onTime,
        chosen: supplier.id === chosen.id,
        lowest: false,
      }
    })
    quotes.sort((a, b) => a.total - b.total)
    if (quotes.length > 0) quotes[0].lowest = true
    const lowest = quotes[0]
    const own = quotes.find((quote) => quote.chosen)
    let reason: string | undefined
    if (own && lowest && lowest.supplierId !== own.supplierId) {
      reason = own.leadTimeDays < lowest.leadTimeDays ? `${own.supplierName} delivers sooner: ${own.leadTimeDays} days against ${lowest.leadTimeDays}.` : own.onTime > lowest.onTime ? `${own.supplierName} delivers on time more often.` : `${own.supplierName} holds the standing agreement for these items.`
    }
    return { quotes, reason }
  })
}
