import type { UnitPerformanceView } from '@/data/repositories'

import type { OpenExceptions } from '../lib/queries'
import { UnitCard, UnitCardSkeleton } from './UnitCard'

const GRID = 'grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3'

export interface UnitCardsProps {
  units: UnitPerformanceView[]
  /** null for a persona who may not see operational data. */
  exceptions: OpenExceptions | null
  headingLevel?: 3 | 4
}

/** The unit cards of one company. */
export function UnitCards({ units, exceptions, headingLevel }: UnitCardsProps) {
  return (
    <div className={GRID}>
      {units.map((unit) => (
        <UnitCard
          key={unit.unitId}
          unit={unit}
          headingLevel={headingLevel}
          showOperations={exceptions !== null}
          exceptions={exceptions?.entries.filter((entry) => entry.unitId === unit.unitId) ?? []}
          exceptionsStatus={exceptions?.status ?? 'empty'}
        />
      ))}
    </div>
  )
}

export function UnitCardsSkeleton({ count = 3 }: { count?: number }) {
  return (
    <div className={GRID}>
      {Array.from({ length: count }, (_, index) => (
        <UnitCardSkeleton key={index} />
      ))}
    </div>
  )
}
