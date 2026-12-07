import { listExceptions as findExceptions, type Exception } from '../domain/stories'
import type { DataCategoryView, LinkTarget, RequiredPermissionView, SeverityView } from './links'
import { read } from './runtime'

export interface ExceptionView {
  id: string
  /** What kind of finding it is: 'maintenance-overdue', 'import-failed' and so on. */
  kind: string
  severity: SeverityView
  /** One sentence. */
  sentence: string
  unitId: string
  /** When it started. */
  at: Date
  target: LinkTarget
  /** Where to go instead when the reader may not open the target. */
  fallback?: LinkTarget
  category: DataCategoryView
  /** The record behind it, when there is one. */
  recordId?: string
  /** The address parameter its screen opens the record with, when that is not `record`. */
  recordParam?: string
  requires?: RequiredPermissionView
}

export const toExceptionView = (exception: Exception): ExceptionView => ({
  id: exception.id,
  kind: exception.kind,
  severity: exception.severity,
  sentence: exception.sentence,
  unitId: exception.unitId,
  at: exception.at,
  target: exception.target,
  fallback: exception.fallback,
  category: exception.category,
  recordId: exception.recordId,
  recordParam: exception.recordParam,
  requires: exception.requires,
})

/**
 * The exceptions feed (spec 7.4), most severe first. Found in the records each
 * time it is read, so a demo action that fixes a record removes its exception.
 */
export function listExceptions(filter: { unitIds?: string[] } = {}): Promise<ExceptionView[]> {
  return read((world) =>
    findExceptions(world)
      .filter((exception) => !filter.unitIds || filter.unitIds.includes(exception.unitId))
      .map(toExceptionView),
  )
}
