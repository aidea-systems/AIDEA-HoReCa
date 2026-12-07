import { useQuery } from '@tanstack/react-query'

import { demoNow, formatAge } from '@/core/format'
import { notificationHref } from '@/core/notifications/visible'
import type { ExceptionItem } from '@/design/patterns'
import { listUnitAttention, type AttentionItemView } from '@/data/repositories'

import { useUnit } from './useUnit'

/** Screens that open a record from `?record=`: a finding about one of their records leads straight to it. */
const RECORD_SCREENS = new Set(['inventory', 'food-safety', 'rooms', 'promoters'])

/** A line of the list, with the screen of the unit it is about: a home screen may show the lines of one screen in a block of their own. */
export type AttentionEntry = ExceptionItem & { path: string | null }

/**
 * What needs attention at the unit, for the "Needs attention" list of its home
 * screen: the unit's findings, and the incidents and faults of the last day
 * that are still open. An entry the reader may not open is left out, and each
 * leads to its record where the screen has a drawer for it.
 */
export function useUnitAttention() {
  const { unitId, labelOf, access, sees, t } = useUnit()
  const includeRestricted = sees('security-incident')
  const query = useQuery({ queryKey: ['unit', unitId, 'attention', includeRestricted], queryFn: () => listUnitAttention(unitId, { includeRestricted }) })
  const now = demoNow()

  const hrefOf = (item: AttentionItemView): string | null => {
    const href = notificationHref({ ...item, unitId }, access)
    if (!href || !item.recordId || href !== access.hrefFor(item.target, unitId)) return href
    const record = encodeURIComponent(item.recordId)
    if (item.source === 'incident') return `${href}?tab=incidents&incident=${record}`
    if (item.source === 'fault') return `${href}?record=${record}`
    return item.target.kind === 'unit' && RECORD_SCREENS.has(item.target.path) ? `${href}?${item.recordParam ?? 'record'}=${record}` : href
  }

  const items: AttentionEntry[] = (query.data ?? []).flatMap((item) => {
    const href = hrefOf(item)
    if (!href) return []
    const path = item.target.kind === 'unit' ? item.target.path : null
    const screen = path !== null ? labelOf(path, `This ${t('location', { lower: true })}`) : 'Administration'
    return [{ id: item.id, severity: item.severity, sentence: item.sentence, location: screen, age: formatAge(item.at, now), href, path }]
  })

  return { query, items }
}
