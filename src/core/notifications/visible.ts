import type { Access } from '@/core/access/useAccess'
import type { DataCategoryView, LinkTarget, RequiredPermissionView } from '@/data/repositories'

/** A notification, an exception or a line of a home screen: anything that points at a record of a unit. */
export interface Pointer {
  unitId: string
  target: LinkTarget
  fallback?: LinkTarget
  category: DataCategoryView
  requires?: RequiredPermissionView
}

/**
 * Where a notification or exception leads for this persona, or null when it is not theirs to
 * see: they may not open its screen (nor the fallback), may not see its data
 * category, or may not do what it asks for. Hidden means absent (spec 6).
 */
export function notificationHref(entry: Pointer, access: Access): string | null {
  const href = access.hrefFor(entry.target, entry.unitId) ?? (entry.fallback ? access.hrefFor(entry.fallback, entry.unitId) : null)
  if (!href || !access.canSee(entry.category, entry.unitId)) return null
  if (entry.requires && !access.can(entry.requires.action, { type: 'module', module: entry.requires.module }, entry.unitId)) return null
  return href
}
