import type { PurchaseOrder, PurchaseOrderStatus } from '../types/shared'
import type { DemoWorld } from '../types/world'
import { ActionError, found, read, write } from './runtime'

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
}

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
  }
}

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
