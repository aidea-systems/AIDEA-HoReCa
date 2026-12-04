import { ArrowDownRight, ArrowUpRight, Info, Minus } from 'lucide-react'
import type { ReactNode } from 'react'

import { cn } from '@/design/lib/utils'
import { Button } from '@/design/ui/button'
import { Popover, PopoverContent, PopoverTrigger } from '@/design/ui/popover'
import { Skeleton } from '@/design/ui/skeleton'

import { LoadingRegion } from './Skeleton'
import { StatusChip } from './StatusChip'
import type { AsyncStateProps } from './state'

/** The PRDs require every KPI to explain itself. All four fields are mandatory. */
export interface KpiDefinition {
  definition: string
  source: string
  calculatedAt: string
  completeness: string
}

export interface KpiChange {
  /** Already formatted, with its sign: "+4.2%". */
  label: string
  direction: 'up' | 'down' | 'flat'
  /** Whether the movement is good news. Up is not always good (cost, no-shows). */
  sentiment: 'good' | 'bad' | 'neutral'
  /** What it is compared with: "vs last Friday". */
  comparison: string
}

export interface KpiTarget {
  /** "Target €12,000" */
  label: string
  /** Value divided by target. May exceed 1. */
  progress: number
}

export interface KpiCardProps extends AsyncStateProps {
  label: string
  /** Already formatted: "€9,840", "74%". */
  value?: string
  change?: KpiChange
  target?: KpiTarget
  definition: KpiDefinition
  /** Marks margins, lifetime value and attribution as estimates (spec 2.3). */
  estimate?: boolean
  /** Slot for a FreshnessChip when the figure is imported. */
  footer?: ReactNode
  className?: string
}

const CHANGE_ICON = { up: ArrowUpRight, down: ArrowDownRight, flat: Minus }
const SENTIMENT_COLOUR = { good: 'text-good', bad: 'text-bad', neutral: 'text-muted-foreground' }

export function KpiCard({
  label,
  value,
  change,
  target,
  definition,
  estimate,
  footer,
  status,
  error,
  empty,
  className,
}: KpiCardProps) {
  const resolved = status ?? (value === undefined ? 'empty' : 'ready')
  const shell = cn('flex min-h-[132px] flex-col gap-2 rounded-lg border border-border bg-surface p-4', className)

  if (resolved === 'loading') {
    return (
      <LoadingRegion label={`Loading ${label}`} className={shell}>
        <Skeleton className="h-3.5 w-24" />
        <Skeleton className="mt-2 h-7 w-28" />
        <Skeleton className="mt-2 h-3.5 w-36" />
      </LoadingRegion>
    )
  }

  const ChangeIcon = change ? CHANGE_ICON[change.direction] : null

  return (
    <section data-slot="kpi-card" data-status={resolved} aria-label={label} className={shell}>
      <div className="flex items-center justify-between gap-2">
        <div className="flex min-w-0 items-center gap-2">
          <h3 className="truncate text-sm font-medium text-muted-foreground">{label}</h3>
          {estimate ? <StatusChip label="Estimate" size="sm" /> : null}
        </div>
        <Popover>
          <PopoverTrigger asChild>
            <Button variant="ghost" size="icon-sm" className="-mr-1.5 -mt-1 text-muted-foreground" aria-label={`About ${label}`}>
              <Info aria-hidden />
            </Button>
          </PopoverTrigger>
          <PopoverContent align="end" className="w-80 p-4">
            <p className="text-base font-medium">{label}</p>
            <dl className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-2 text-sm">
              <dt className="text-muted-foreground">Definition</dt>
              <dd>{definition.definition}</dd>
              <dt className="text-muted-foreground">Source</dt>
              <dd>{definition.source}</dd>
              <dt className="text-muted-foreground">Calculated</dt>
              <dd>{definition.calculatedAt}</dd>
              <dt className="text-muted-foreground">Completeness</dt>
              <dd>{definition.completeness}</dd>
            </dl>
          </PopoverContent>
        </Popover>
      </div>

      {resolved === 'error' ? (
        <div role="alert" className="flex flex-1 flex-col justify-center gap-1">
          <p className="text-base font-medium text-foreground">{error?.title ?? 'Could not load this figure'}</p>
          {error?.onRetry ? (
            <button type="button" onClick={error.onRetry} className="w-fit text-sm font-medium text-primary hover:underline">
              Try again
            </button>
          ) : (
            <p className="text-sm text-muted-foreground">{error?.message ?? 'The sample data did not arrive.'}</p>
          )}
        </div>
      ) : resolved === 'empty' ? (
        <div className="flex flex-1 flex-col justify-center gap-1">
          <p className="text-2xl font-semibold text-muted-foreground" aria-hidden>
            —
          </p>
          <p className="text-sm text-muted-foreground">{empty?.title ?? 'No data for this period'}</p>
        </div>
      ) : (
        <>
          <p className="text-2xl font-semibold tracking-tight text-foreground">{value}</p>
          {change && ChangeIcon ? (
            <p className="flex flex-wrap items-center gap-x-1.5 text-sm">
              <span className={cn('inline-flex items-center gap-0.5 font-medium', SENTIMENT_COLOUR[change.sentiment])}>
                <ChangeIcon className="size-3.5" aria-hidden />
                {change.label}
              </span>
              <span className="text-muted-foreground">{change.comparison}</span>
            </p>
          ) : null}
          {target ? (
            <div className="mt-auto space-y-1 pt-1">
              <div
                role="progressbar"
                aria-label={`${label} against target`}
                aria-valuemin={0}
                aria-valuemax={100}
                aria-valuenow={Math.round(Math.min(target.progress, 1) * 100)}
                className="h-1.5 overflow-hidden rounded-full bg-surface-muted"
              >
                <div className="h-full rounded-full bg-primary" style={{ width: `${Math.min(target.progress, 1) * 100}%` }} />
              </div>
              <p className="flex justify-between text-xs text-muted-foreground">
                <span>{target.label}</span>
                <span>{Math.round(target.progress * 100)}%</span>
              </p>
            </div>
          ) : null}
        </>
      )}

      {footer ? <div className={cn('pt-1', target ? '' : 'mt-auto')}>{footer}</div> : null}
    </section>
  )
}
