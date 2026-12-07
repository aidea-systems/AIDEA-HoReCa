import { useMutation, useQuery } from '@tanstack/react-query'
import { ArrowLeft, ChevronRight, CircleCheck, TriangleAlert } from 'lucide-react'
import { useState } from 'react'
import { Link, useSearchParams } from 'react-router'
import { toast } from 'sonner'

import type { InventoryConfig } from '@/core/packs'
import { demoNow, formatAge, formatDateTime, formatMoney } from '@/core/format'
import { ChecklistRun, EmptyState, ErrorState, LoadingRegion, PageHeader, SkeletonRows, type ChecklistAnswers, type ChecklistItem } from '@/design/patterns'
import { Button } from '@/design/ui/button'
import { getStockCountSheet, listStockLocations, recordStockCount, type StockCountView, type StockLocationView } from '@/data/repositories'

import { actionMessage, countOf, loadError, quantity, statusOf, useUnit } from '../shared'
import { CountVarianceLines } from './StockCountDrawer'

const EVERYTHING = 'all'

/**
 * The stock count flow (spec 9): choose a location, count, submit, see the
 * variance. One column and 44 px targets, so it works on a phone held in one
 * hand in a stockroom; the same screen serves the desktop.
 */
export function StockCountFlow({ config }: { config: InventoryConfig }) {
  const { unitId, unitName, linkTo, may, userName } = useUnit()
  const [params, setParams] = useSearchParams()
  const [answers, setAnswers] = useState<ChecklistAnswers>({})
  const [result, setResult] = useState<StockCountView | null>(null)
  const locationId = params.get('location')
  const section = params.get('section') ?? EVERYTHING
  const back = linkTo('inventory') ?? '..'

  const locations = useQuery({ queryKey: ['unit', unitId, 'stock-locations'], queryFn: () => listStockLocations(unitId) })
  const record = useMutation({
    mutationFn: recordStockCount,
    onSuccess: (count) => {
      setResult(count)
      setAnswers({})
      toast.success(`Count of ${countOf(count.lines.length, 'item')} recorded`)
    },
    onError: (error) => toast.error(actionMessage(error)),
  })

  const choose = (location: string | null, part = EVERYTHING) => {
    setResult(null)
    setAnswers({})
    setParams(location ? { location, ...(part === EVERYTHING ? {} : { section: part }) } : {}, { replace: false })
  }

  if (!may('edit', 'inventory')) {
    return <EmptyState title="Stock counts are recorded by the people who manage stock" description="Your role can read the stock list and the results of earlier counts." action={<Button asChild variant="outline"><Link to={back}>Back to inventory</Link></Button>} />
  }

  const location = locations.data?.find((entry) => entry.id === locationId)
  const step = result ? 3 : locationId ? 2 : 1

  return (
    <div data-slot="stock-count" data-step={step} className="mx-auto max-w-2xl space-y-4">
      <PageHeader title="Count stock" context={`${unitName} · step ${step} of 3`} />

      {result ? (
        <CountResult result={result} backHref={back} onAgain={() => choose(null)} />
      ) : locationId ? (
        <CountSheet
          unitId={unitId}
          locationId={locationId}
          section={section}
          answers={answers}
          onAnswersChange={setAnswers}
          onBack={() => choose(null)}
          submitting={record.isPending}
          onSubmit={(lines) => record.mutate({ unitId, locationId, by: userName, lines })}
        />
      ) : (
        <ChooseLocation
          config={config}
          unitId={unitId}
          locations={locations.data}
          status={statusOf(locations)}
          onRetry={() => void locations.refetch()}
          onChoose={choose}
          backHref={back}
        />
      )}
      {locationId && !result && locations.data && !location ? <p className="text-sm text-muted-foreground">This stock location is not part of {unitName}.</p> : null}
    </div>
  )
}

function ChooseLocation({
  config,
  unitId,
  locations,
  status,
  onRetry,
  onChoose,
  backHref,
}: {
  config: InventoryConfig
  unitId: string
  locations: StockLocationView[] | undefined
  status: 'loading' | 'error' | 'empty' | 'ready' | undefined
  onRetry: () => void
  onChoose: (locationId: string, section?: string) => void
  backHref: string
}) {
  if (status === 'loading') {
    return (
      <LoadingRegion label="Loading stock locations" className="rounded-lg border border-border bg-surface">
        <SkeletonRows rows={3} />
      </LoadingRegion>
    )
  }
  if (status === 'error') return <ErrorState title="The stock locations could not be loaded" message="Nothing was lost. Try again to read the sample data." onRetry={onRetry} />
  if (!locations || locations.length === 0) {
    return <EmptyState title="No stock locations" description="A place to keep stock has to be set up before it can be counted." action={<Button asChild variant="outline"><Link to={backHref}>Back to inventory</Link></Button>} />
  }
  const now = demoNow()
  return (
    <section aria-label="Choose a stock location" className="space-y-3">
      <h2 className="text-base font-semibold text-foreground">Where are you counting?</h2>
      <ul className="space-y-3">
        {locations.map((location) => (
          <li key={location.id} className="rounded-lg border border-border bg-surface">
            <button
              type="button"
              onClick={() => onChoose(location.id)}
              className="flex min-h-14 w-full items-center justify-between gap-3 rounded-t-lg px-4 py-3 text-left hover:bg-surface-muted"
            >
              <span className="min-w-0">
                <span className="block text-base font-medium text-foreground">{location.name}</span>
                <span className="block text-sm text-muted-foreground">
                  {[config.locationKinds[location.kind], countOf(location.items, 'item'), location.lastCountedAt ? `counted ${formatAge(location.lastCountedAt, now)}` : 'never counted'].filter(Boolean).join(' · ')}
                </span>
              </span>
              <span className="inline-flex shrink-0 items-center gap-1 text-sm font-medium text-primary">
                Count everything
                <ChevronRight className="size-4" aria-hidden />
              </span>
            </button>
            <LocationSections unitId={unitId} locationId={location.id} onChoose={(part) => onChoose(location.id, part)} />
          </li>
        ))}
      </ul>
    </section>
  )
}

/** The parts of a location: counting one shelf at a time is how a count is done on foot. */
function LocationSections({ unitId, locationId, onChoose }: { unitId: string; locationId: string; onChoose: (section: string) => void }) {
  const sheet = useQuery({ queryKey: ['unit', unitId, 'count-sheet', locationId], queryFn: () => getStockCountSheet(unitId, locationId) })
  if (!sheet.data) return null
  const sections = new Map<string, number>()
  for (const line of sheet.data.lines) sections.set(line.category, (sections.get(line.category) ?? 0) + 1)
  if (sections.size < 2) return null
  return (
    <div className="border-t border-border p-3">
      <p className="px-1 pb-2 text-sm text-muted-foreground">Or count one part of it</p>
      <ul className="grid gap-2 sm:grid-cols-2">
        {[...sections.entries()].map(([name, items]) => (
          <li key={name}>
            <Button variant="outline" size="touch" onClick={() => onChoose(name)} className="w-full justify-between text-base font-normal">
              <span className="truncate">{name}</span>
              <span className="text-sm text-muted-foreground">{items}</span>
            </Button>
          </li>
        ))}
      </ul>
    </div>
  )
}

function CountSheet({
  unitId,
  locationId,
  section,
  answers,
  onAnswersChange,
  onBack,
  onSubmit,
  submitting,
}: {
  unitId: string
  locationId: string
  section: string
  answers: ChecklistAnswers
  onAnswersChange: (answers: ChecklistAnswers) => void
  onBack: () => void
  onSubmit: (lines: { itemId: string; counted: number }[]) => void
  submitting: boolean
}) {
  const sheet = useQuery({ queryKey: ['unit', unitId, 'count-sheet', locationId], queryFn: () => getStockCountSheet(unitId, locationId), retry: false })
  const lines = (sheet.data?.lines ?? []).filter((line) => section === EVERYTHING || line.category === section)
  const items: ChecklistItem[] = lines.map((line) => ({
    id: line.itemId,
    label: line.name,
    hint: `Books: ${quantity(line.expected, line.unit)}`,
    section: section === EVERYTHING ? line.category : undefined,
    kind: 'number',
    unit: line.unit,
    expected: { min: 0 },
  }))
  const submit = () =>
    onSubmit(
      lines.flatMap((line) => {
        const value = answers[line.itemId]?.value
        return typeof value === 'number' && Number.isFinite(value) ? [{ itemId: line.itemId, counted: value }] : []
      }),
    )

  return (
    <div className="space-y-3">
      <Button variant="ghost" size="touch" onClick={onBack} className="-ml-3">
        <ArrowLeft aria-hidden />
        Choose another location
      </Button>
      <ChecklistRun
        title={sheet.data ? `${sheet.data.location.name}${section === EVERYTHING ? '' : ` · ${section}`}` : 'Count sheet'}
        subtitle={sheet.data ? `Enter what is on the shelf. Period from ${formatDateTime(sheet.data.periodStart)}.` : undefined}
        items={items}
        answers={answers}
        onAnswersChange={onAnswersChange}
        onSubmit={submitting ? undefined : submit}
        submitLabel="Record count"
        partial
        status={statusOf(sheet)}
        error={loadError('The count sheet', sheet)}
        empty={{ title: 'Nothing is kept here', description: 'Items appear on the sheet once they have a balance at this location.' }}
      />
      {submitting ? <p role="status" className="text-sm text-muted-foreground">Recording the count…</p> : null}
    </div>
  )
}

function CountResult({ result, backHref, onAgain }: { result: StockCountView; backHref: string; onAgain: () => void }) {
  const differing = result.lines.filter((line) => line.variance !== 0).length
  const clean = differing === 0
  return (
    <section data-slot="count-result" aria-label="Count result" className="space-y-4">
      <div className="rounded-lg border border-border bg-surface p-4">
        <p className="flex items-center gap-2 text-lg font-semibold text-foreground">
          {clean ? <CircleCheck className="size-5 text-good" aria-hidden /> : <TriangleAlert className="size-5 text-warn" aria-hidden />}
          {clean ? 'The count agrees with the books' : `${countOf(differing, 'line')} differ from the books`}
        </p>
        <p className="mt-1 text-sm text-muted-foreground">
          {result.location.name} · {countOf(result.lines.length, 'item')} counted by {result.by} · {formatDateTime(result.countedAt)}
        </p>
        <dl className="mt-4 grid grid-cols-2 gap-4">
          <div>
            <dt className="text-xs text-muted-foreground">Missing at cost</dt>
            <dd className="text-xl font-semibold text-foreground">{formatMoney(result.missingValue)}</dd>
          </div>
          <div>
            <dt className="text-xs text-muted-foreground">Surplus at cost</dt>
            <dd className="text-xl font-semibold text-foreground">{formatMoney(result.surplusValue)}</dd>
          </div>
        </dl>
      </div>

      <div className="rounded-lg border border-border bg-surface px-4 py-2">
        <h2 className="py-2 text-base font-semibold text-foreground">Variance</h2>
        <CountVarianceLines lines={result.lines} />
      </div>
      <p className="text-sm text-muted-foreground">The books now hold what was counted. Each difference is in the stock movements as a count adjustment.</p>

      <div className="flex flex-wrap gap-2">
        <Button asChild size="touch" className="max-md:flex-1">
          <Link to={`${backHref}?tab=counts`}>Back to inventory</Link>
        </Button>
        <Button variant="outline" size="touch" onClick={onAgain} className="max-md:flex-1">
          Count another part
        </Button>
      </div>
    </section>
  )
}
