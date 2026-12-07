import { useMutation, useQuery } from '@tanstack/react-query'
import { Star } from 'lucide-react'
import { toast } from 'sonner'

import type { FeedbackConfig } from '@/core/packs'
import { formatDate, formatDayMonth, formatNumber, formatPercent } from '@/core/format'
import { DataTable, EmptyState, ErrorState, KpiCard, LoadingRegion, PageHeader, RecordDrawer, SkeletonBlock, StatusChip, SummaryFacts, type DataTableColumn, type KpiChange, type Tone } from '@/design/patterns'
import { Button } from '@/design/ui/button'
import { getFeedbackOverview, listFeedback, setFeedbackStatus, type FeedbackEntryView } from '@/data/repositories'

import { BarList, ColumnChart, Panel, actionMessage, countOf, define, loadError, statusOf, useRecordParam, useUnit, wordsOf } from '../shared'

const SOURCE = 'Surveys, review sites and direct feedback collected here'
const DAYS = 90
const STATUS: Record<FeedbackEntryView['status'], { label: string; tone: Tone }> = {
  open: { label: 'Open', tone: 'warn' },
  replied: { label: 'Answered', tone: 'accent' },
  closed: { label: 'Closed', tone: 'good' },
}
const rating = (value: number) => value.toFixed(1)

function ratingChange(current: number | null, previous: number | null): KpiChange | undefined {
  if (current === null || previous === null) return undefined
  const difference = current - previous
  const flat = Math.abs(difference) < 0.05
  return { label: `${difference > 0 ? '+' : ''}${difference.toFixed(1)}`, direction: flat ? 'flat' : difference > 0 ? 'up' : 'down', sentiment: flat ? 'neutral' : difference > 0 ? 'good' : 'bad', comparison: `vs the ${DAYS} days before` }
}

function Stars({ value }: { value: number }) {
  return (
    <span className="inline-flex items-center gap-1 whitespace-nowrap text-foreground">
      <Star className="size-3.5 text-muted-foreground" aria-hidden />
      {value} of 5
    </span>
  )
}

/**
 * Feedback and reviews (spec 8.3): the rating trend, what complaints are
 * about, and the items nobody has answered. What ratings are broken down by
 * comes from the pack.
 */
export function Feedback({ config }: { config: FeedbackConfig }) {
  const { unitId, unitName, labelOf, sees, may, t } = useUnit()
  const [recordId, setRecord] = useRecordParam()
  const includePersonal = sees('guest-personal')
  const overview = useQuery({ queryKey: ['unit', unitId, 'feedback-overview'], queryFn: () => getFeedbackOverview(unitId, DAYS) })
  const entries = useQuery({ queryKey: ['unit', unitId, 'feedback', includePersonal], queryFn: () => listFeedback(unitId, { includePersonal }) })
  const answer = useMutation({
    mutationFn: (input: { id: string; status: 'replied' | 'closed' }) => setFeedbackStatus(input.id, input.status),
    onSuccess: (_, input) => toast.success(input.status === 'replied' ? 'Marked as answered' : 'Closed'),
    onError: (error) => toast.error(actionMessage(error)),
  })

  const view = overview.data
  const low = view ? view.distribution.filter((entry) => entry.rating <= 3).reduce((total, entry) => total + entry.count, 0) : 0
  const rows = entries.data ?? []
  const open = rows.find((entry) => entry.id === recordId)
  const period = `Last ${DAYS} days`
  const dimension = config.dimension.label

  const columns: DataTableColumn<FeedbackEntryView>[] = [
    { id: 'at', header: 'Received', sortValue: (entry) => entry.at, cell: (entry) => formatDate(entry.at) },
    { id: 'rating', header: 'Rating', sortValue: (entry) => entry.rating, cell: (entry) => <Stars value={entry.rating} /> },
    { id: 'text', header: 'What was said', cell: (entry) => <span className="line-clamp-1 max-w-md text-muted-foreground">{entry.text}</span>, className: 'whitespace-normal' },
    { id: 'category', header: 'About', hideOnPhone: true, sortValue: (entry) => entry.category, cell: (entry) => entry.category },
    { id: 'dimension', header: dimension, hideOnPhone: true, sortValue: (entry) => entry.dimension, cell: (entry) => entry.dimension },
    { id: 'source', header: 'Source', hideOnPhone: true, sortValue: (entry) => entry.source, cell: (entry) => wordsOf(entry.source) },
    { id: 'status', header: 'Status', sortValue: (entry) => entry.status, cell: (entry) => <StatusChip tone={STATUS[entry.status].tone} label={STATUS[entry.status].label} /> },
  ]

  return (
    <div data-slot="feedback" className="space-y-6">
      <PageHeader title={labelOf('feedback', 'Feedback')} context={`${unitName} · ${period.toLowerCase()}`} />

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <KpiCard
          label="Average rating"
          value={view ? (view.average === null ? undefined : `${rating(view.average)} of 5`) : undefined}
          change={view ? ratingChange(view.average, view.previousAverage) : undefined}
          status={statusOf(overview)}
          error={loadError('The ratings', overview)}
          empty={{ title: 'No ratings in this period' }}
          definition={define(`The mean of all ratings received in the last ${DAYS} days, on a scale of 1 to 5.`, SOURCE, view?.calculatedAt, `${countOf(view?.count ?? 0, 'rating')}. Sources are not weighted.`)}
        />
        <KpiCard label="Ratings received" value={view ? formatNumber(view.count) : undefined} status={statusOf(overview)} error={loadError('The ratings', overview)} definition={define(`Ratings from every source in the last ${DAYS} days.`, SOURCE, view?.calculatedAt, 'Surveys, review sites, email and direct feedback.')} />
        <KpiCard
          label="Rated 3 or lower"
          value={view ? (view.count > 0 ? formatPercent(low / view.count) : undefined) : undefined}
          status={statusOf(overview)}
          error={loadError('The ratings', overview)}
          empty={{ title: 'No ratings in this period' }}
          definition={define('Ratings of 1, 2 or 3 as a share of all ratings in the period. These are the ones counted as complaints.', SOURCE, view?.calculatedAt, `${countOf(low, 'low rating')} of ${view?.count ?? 0}.`)}
        />
        <KpiCard label="Waiting for an answer" value={view ? String(view.open) : undefined} status={statusOf(overview)} error={loadError('The ratings', overview)} definition={define('Feedback nobody has answered or closed yet, whenever it was received.', SOURCE, view?.calculatedAt, 'All feedback on record.')} />
      </div>

      {overview.isPending ? (
        <LoadingRegion label="Loading the rating trend">
          <SkeletonBlock className="h-72" />
        </LoadingRegion>
      ) : overview.isError ? (
        <div className="rounded-lg border border-border bg-surface">
          <ErrorState {...loadError('The rating trend', overview)} />
        </div>
      ) : view && view.count > 0 ? (
        <div className="grid gap-4 xl:grid-cols-3">
          <Panel title="Rating trend" description={`Average rating by week, ${period.toLowerCase()}`} className="xl:col-span-2">
            <ColumnChart
              label="Average rating by week"
              data={view.weeks.map((week) => ({ key: week.weekStart.toISOString(), label: formatDayMonth(week.weekStart), title: `Week of ${formatDate(week.weekStart)} · ${countOf(week.count, 'rating')}`, value: week.average === null ? null : Math.round(week.average * 100) / 100 }))}
              valueLabel="Average rating"
              format={rating}
            />
          </Panel>
          <Panel title="What low ratings are about" description="Ratings of 3 or lower, by category">
            {view.complaints.length > 0 ? (
              <BarList label="Complaint categories" rows={view.complaints.map((entry) => ({ id: entry.category, label: entry.category, value: entry.count, note: `${formatPercent(entry.share)} of low ratings` }))} format={(value) => formatNumber(value)} />
            ) : (
              <EmptyState size="sm" title="No low ratings" description="Nothing was rated 3 or lower in this period." />
            )}
          </Panel>
          <Panel title={`By ${dimension.toLowerCase()}`} description="Average rating, lowest first" className="xl:col-span-3">
            <BarList label={`Average rating by ${dimension.toLowerCase()}`} rows={view.dimensions.map((entry) => ({ id: entry.dimension, label: entry.dimension, value: Math.round(entry.average * 100) / 100, note: countOf(entry.count, 'rating') }))} format={rating} className="sm:grid sm:grid-cols-3 sm:gap-x-6 sm:space-y-0" />
          </Panel>
        </div>
      ) : (
        <div className="rounded-lg border border-border bg-surface">
          <EmptyState title="No ratings in this period" description={`Ratings appear here as ${t('person', { plural: true, lower: true })} leave them.`} />
        </div>
      )}

      <DataTable
        label="Feedback"
        rows={rows}
        columns={columns}
        getRowId={(entry) => entry.id}
        searchText={(entry) => `${entry.text} ${entry.category} ${entry.personName ?? ''}`}
        searchPlaceholder="Search feedback"
        filters={[
          { id: 'status', label: 'Status', options: Object.entries(STATUS).map(([value, entry]) => ({ value, label: entry.label })), matches: (entry, value) => entry.status === value },
          { id: 'rating', label: 'Rating', options: [{ value: 'low', label: '3 or lower' }, { value: 'high', label: '4 or 5' }], matches: (entry, value) => (value === 'low' ? entry.rating <= 3 : entry.rating >= 4) },
          { id: 'dimension', label: dimension, options: [...new Set(rows.map((entry) => entry.dimension))].sort().map((value) => ({ value, label: value })), matches: (entry, value) => entry.dimension === value },
        ]}
        onRowClick={(entry) => setRecord(entry.id)}
        selectedRowId={recordId ?? undefined}
        status={statusOf(entries)}
        error={loadError('The feedback', entries)}
        empty={{ title: 'No feedback yet', description: 'Surveys, reviews and direct feedback appear here.' }}
      />

      <RecordDrawer
        open={recordId !== null}
        onOpenChange={(next) => (next ? undefined : setRecord(null))}
        title={open ? `Rated ${open.rating} of 5` : 'Feedback'}
        subtitle={open ? `${wordsOf(open.source)} · ${formatDate(open.at)}` : undefined}
        chip={open ? <StatusChip tone={STATUS[open.status].tone} label={STATUS[open.status].label} /> : undefined}
        status={entries.isPending ? 'loading' : open ? 'ready' : 'empty'}
        empty={{ title: 'Feedback not found', description: 'It may belong to another unit, or the demo data was reset.' }}
        summary={
          open ? (
            <div className="space-y-4">
              <p className="text-base text-foreground">{open.text}</p>
              <SummaryFacts
                facts={[
                  { label: 'About', value: open.category },
                  { label: dimension, value: open.dimension },
                  ...(open.personName ? [{ label: t('person'), value: open.personName }] : []),
                ]}
              />
            </div>
          ) : undefined
        }
        actions={
          open && open.status !== 'closed' && may('edit', 'feedback') ? (
            <div className="flex flex-wrap gap-2">
              {open.status === 'open' ? (
                <Button variant="outline" disabled={answer.isPending} onClick={() => answer.mutate({ id: open.id, status: 'replied' })} className="max-md:h-11 max-md:flex-1">
                  Mark as answered
                </Button>
              ) : null}
              <Button disabled={answer.isPending} onClick={() => answer.mutate({ id: open.id, status: 'closed' })} className="max-md:h-11 max-md:flex-1">
                Close
              </Button>
            </div>
          ) : undefined
        }
      />
    </div>
  )
}
