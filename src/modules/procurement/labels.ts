import type { Tone } from '@/design/patterns'
import type { PurchaseOrderView, PurchaseRequestView } from '@/data/repositories'

export const ORDER_STATUS: Record<PurchaseOrderView['status'], { label: string; tone: Tone; rank: number }> = {
  'awaiting-approval': { label: 'Awaiting approval', tone: 'warn', rank: 0 },
  'changes-requested': { label: 'Changes requested', tone: 'warn', rank: 1 },
  approved: { label: 'Approved', tone: 'accent', rank: 2 },
  sent: { label: 'Sent to supplier', tone: 'accent', rank: 3 },
  draft: { label: 'Draft', tone: 'neutral', rank: 4 },
  received: { label: 'Received', tone: 'good', rank: 5 },
  rejected: { label: 'Rejected', tone: 'bad', rank: 6 },
}

export const REQUEST_STATUS: Record<PurchaseRequestView['status'], { label: string; tone: Tone }> = {
  open: { label: 'Open', tone: 'warn' },
  converted: { label: 'Ordered', tone: 'good' },
  declined: { label: 'Declined', tone: 'neutral' },
}

/** Orders that have been approved and are on their way. */
export const isOnOrder = (order: Pick<PurchaseOrderView, 'status'>) => order.status === 'approved' || order.status === 'sent'
