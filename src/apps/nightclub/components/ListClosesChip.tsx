import { formatTime } from '@/core/format'
import { StatusChip } from '@/design/patterns'

/** Whether a guest list still takes names, and until when. Names are added until the list closes; check-in goes on all night. */
export function ListClosesChip({ list }: { list: { open: boolean; closesAt: Date } }) {
  return list.open ? <StatusChip tone="good" label={`Open until ${formatTime(list.closesAt)}`} /> : <StatusChip label="Closed" />
}
