import { format } from 'date-fns'

import { formatDate } from '@/core/format'

interface Night {
  id: string
  name: string
  businessDate: Date
  endsAt: Date
}

/**
 * The event a screen opens on: the one named in the address, otherwise the
 * night that is on or comes next, otherwise the last one kept.
 */
export function chooseEvent<T extends Night>(events: T[], requested: string | null, now: Date): T | undefined {
  return events.find((event) => event.id === requested) ?? events.find((event) => event.endsAt > now) ?? events[events.length - 1]
}

/** "Fri 04.12.2026 · <name>": how an event is named in a picker. */
export const eventOption = (event: Pick<Night, 'name' | 'businessDate'>) => `${format(event.businessDate, 'EEE')} ${formatDate(event.businessDate)} · ${event.name}`

/** "<name> · Friday 04.12.2026": how a screen names the night it shows. */
export const nightOf = (event: Pick<Night, 'name' | 'businessDate'>) => `${event.name} · ${format(event.businessDate, 'EEEE')} ${formatDate(event.businessDate)}`
