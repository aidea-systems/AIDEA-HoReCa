import { matchRoutes } from 'react-router'

import { ADMIN_SCREEN_LABELS, type Access } from '@/core/access'
import { isUnitNode, type OrgIndex } from '@/core/context'
import { notificationHref } from '@/core/notifications/visible'
import type { PackRegistry } from '@/core/packs'
import type { ExceptionView } from '@/data/repositories'
import { moduleRoutes } from '@/modules/routes'

/** Exceptions whose record opens in a drawer on the screen they lead to: a stock item, an event's stock allocation, a piece of cold storage, a room. */
const RECORD_KINDS = new Set<string>(['stock-variance', 'stock-out-forecast', 'event-stock-unreconciled', 'promoter-no-show', 'temperature-overdue', 'room-out-of-order'])

/** An exception this persona may see, with where it leads. */
export interface OpenException extends ExceptionView {
  href: string
  /** The screen its record lives on: "Integrations", "Inventory". */
  screen: string
  /** false while that screen is not built: the link opens the unit instead. */
  opensRecord: boolean
}

/**
 * Where an exception leads for this persona, or null when it is not theirs to
 * see. The access decision is `notificationHref`, the same one the notification
 * panel uses.
 *
 * A failed import opens its connector on Administration > Integrations. An
 * exception inside a unit opens the screen of its record once that screen is
 * built: an industry screen from the pack's routes, or a shared module the
 * pack configures. Until then (the unit applications arrive in Phases 3 to 6)
 * it opens the unit, at the screen the persona lands on.
 */
export function resolveException(entry: ExceptionView, access: Access, org: OrgIndex, packs: PackRegistry): OpenException | null {
  const allowed = notificationHref(entry, access)
  if (!allowed) return null
  const target = access.hrefFor(entry.target, entry.unitId) !== null ? entry.target : (entry.fallback ?? entry.target)

  if (target.kind === 'admin') {
    const record = target.screen === 'integrations' && entry.recordId ? `?connector=${encodeURIComponent(entry.recordId)}` : ''
    return { ...entry, href: `${allowed}${record}`, screen: ADMIN_SCREEN_LABELS[target.screen], opensRecord: true }
  }

  const node = org.byId.get(entry.unitId)
  const pack = isUnitNode(node) ? packs[node.industry] : undefined
  const built = pack ? matchRoutes([...pack.routes, ...moduleRoutes(pack.modules)], `/${target.path}`) !== null : false
  // The record of a stock exception is a stock item, and the stock list opens its drawer; the same for cold storage on its screen.
  const record = built && entry.recordId && target === entry.target && RECORD_KINDS.has(entry.kind) ? `?${entry.recordParam ?? 'record'}=${encodeURIComponent(entry.recordId)}` : ''
  return {
    ...entry,
    href: built ? `${allowed}${record}` : (access.unitLanding(entry.unitId) ?? allowed),
    screen: access.navItemAt(entry.unitId, target.path)?.label ?? 'Home',
    opensRecord: built,
  }
}

const SEVERITY_RANK = { critical: 0, warning: 1, info: 2 } as const

/** The worst severity among some exceptions, for the chip on a unit card. */
export function worstSeverity(entries: OpenException[]): OpenException['severity'] | null {
  return entries.reduce<OpenException['severity'] | null>(
    (worst, entry) => (worst === null || SEVERITY_RANK[entry.severity] < SEVERITY_RANK[worst] ? entry.severity : worst),
    null,
  )
}
