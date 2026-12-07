import type { Tone } from '@/design/patterns'
import type { EventAllocationView, StockItemView, StockMovementView, StockTransferView } from '@/data/repositories'

/** Words and tones of the stock screens. */

export const MOVEMENT_LABELS: Record<StockMovementView['type'], string> = {
  receipt: 'Receipt',
  usage: 'Use',
  waste: 'Waste',
  'transfer-in': 'Transfer in',
  'transfer-out': 'Transfer out',
  'count-adjustment': 'Count adjustment',
  issue: 'Issue',
}

export const TRANSFER_STATUS: Record<StockTransferView['status'], { label: string; tone: Tone }> = {
  requested: { label: 'Requested', tone: 'neutral' },
  'in-transit': { label: 'In transit', tone: 'accent' },
  received: { label: 'Received', tone: 'good' },
}

export const ALLOCATION_STATUS: Record<EventAllocationView['status'], { label: string; tone: Tone }> = {
  allocated: { label: 'Handed out', tone: 'accent' },
  reconciled: { label: 'Reconciled', tone: 'good' },
  'not reconciled': { label: 'Not reconciled', tone: 'warn' },
}

export type StockLevel = 'out' | 'low' | 'ok'

export const levelOf = (item: Pick<StockItemView, 'onHand' | 'low'>): StockLevel => (item.onHand <= 0 ? 'out' : item.low ? 'low' : 'ok')

export const LEVELS: Record<StockLevel, { label: string; tone: Tone }> = {
  out: { label: 'Out of stock', tone: 'bad' },
  low: { label: 'Below reorder point', tone: 'warn' },
  ok: { label: 'In stock', tone: 'good' },
}

/** "about 3 days", "less than a day": how long the stock on hand lasts. */
export function coverText(days: number | null): string {
  if (days === null) return 'Not in use'
  if (days < 1) return 'Less than a day'
  const whole = Math.round(days)
  return `${whole} ${whole === 1 ? 'day' : 'days'}`
}

/** Is a count variance large enough to flag? Missing stock worth mentioning, as a share of expected use. The stock alerts use the same rule. */
export const isFlagged = (variance: StockItemView['variance'], share: number) =>
  variance !== undefined && variance.missing > 0 && variance.value >= 5 && (variance.ofUsage ?? 0) >= share
