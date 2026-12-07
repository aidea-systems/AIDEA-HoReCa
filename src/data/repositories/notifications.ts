import { formatMoney } from '@/core/format/numbers'

import { listExceptions as findExceptions } from '../domain/stories'
import { toExceptionView } from './exceptions'
import type { DataCategoryView, LinkTarget, RequiredPermissionView, SeverityView } from './links'
import { read } from './runtime'

export interface NotificationView {
  id: string
  severity: SeverityView
  sentence: string
  unitId: string
  target: LinkTarget
  /** Where to go instead when the reader may not open the target. */
  fallback?: LinkTarget
  category: DataCategoryView
  at: Date
  /** Set when only someone who may do this should be told: an approval is for approvers. */
  requires?: RequiredPermissionView
}

/**
 * The notification panel (spec 5.5): the exceptions, and the purchase orders
 * waiting for a decision. An order leaves the panel once it is decided.
 */
export function listNotifications(): Promise<NotificationView[]> {
  return read((world) => {
    const suppliers = new Map(world.suppliers.map((supplier) => [supplier.id, supplier.name]))
    const approvals: NotificationView[] = world.purchaseOrders
      .filter((order) => order.status === 'awaiting-approval')
      .sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime())
      .map((order) => ({
        id: `approval:${order.id}`,
        severity: 'info',
        sentence: `Purchase order ${order.number} awaits approval: ${suppliers.get(order.supplierId) ?? 'supplier'}, ${formatMoney(order.total, { whole: true })}`,
        unitId: order.unitId,
        target: { kind: 'unit', path: 'procurement' },
        category: 'supplier-terms',
        at: order.createdAt,
        requires: { action: 'approve', module: 'procurement' },
      }))
    const exceptions: NotificationView[] = findExceptions(world).map((exception) => {
      const { kind: _kind, recordId: _recordId, recordParam: _recordParam, ...view } = toExceptionView(exception)
      return view
    })
    const rank = { critical: 0, warning: 1, info: 2 }
    return [...exceptions, ...approvals].sort((a, b) => rank[a.severity] - rank[b.severity] || b.at.getTime() - a.at.getTime())
  })
}
