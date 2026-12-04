import { Plus } from 'lucide-react'
import { useMemo, useState, type ReactNode } from 'react'
import { Link, useSearchParams } from 'react-router'

import { useAccentSync } from '@/core/context/current'
import { demoNow, formatDateTime, formatMoney } from '@/core/format'
import { cn } from '@/design/lib/utils'
import {
  ApprovalBar,
  ChecklistRun,
  DataTable,
  EmptyState,
  ErrorState,
  ExceptionList,
  FloorPlan,
  FreshnessChip,
  KpiCard,
  LoadingRegion,
  PageHeader,
  PersonTimeline,
  QuadrantChart,
  RecordDrawer,
  ReservationStatusFlow,
  SchedulerGrid,
  SkeletonBlock,
  SkeletonRows,
  SkeletonText,
  StatusChip,
  SummaryFacts,
  type ApprovalOutcome,
  type AsyncStatus,
  type ChecklistAnswers,
  type DataTableColumn,
  type DataTableFilter,
  type FloorTable,
  type FlowHistoryEntry,
  type SchedulerItem,
  type Tone,
} from '@/design/patterns'
import { useThemeStore } from '@/design/theme/theme'
import { ACCENT_TOKENS, type AccentToken } from '@/design/tokens/accent'
import { Button } from '@/design/ui/button'

import {
  sampleBookingChart,
  sampleExceptions,
  sampleFloorAreas,
  sampleFloorStatuses,
  sampleFloorTables,
  sampleFlowHistory,
  sampleFlowPath,
  sampleFlowStatuses,
  sampleFlowTransitions,
  sampleHousekeepingChecklist,
  sampleQuadrantPoints,
  sampleServiceChart,
  sampleStock,
  sampleTemperatureChecklist,
  sampleTimeline,
  sampleTimelineTypes,
  type SampleStockRow,
} from './samples'

/**
 * /dev/patterns — every shared pattern (spec 4.4) in its loading, empty, error
 * and filled state, in both themes and all five accents. Internal: it is
 * removed from the production build in Phase 7.
 */

const STATES: { value: AsyncStatus; label: string }[] = [
  { value: 'loading', label: 'Loading' },
  { value: 'empty', label: 'Empty' },
  { value: 'error', label: 'Error' },
  { value: 'ready', label: 'Filled' },
]

function Segmented<Value extends string>({
  label,
  value,
  options,
  onChange,
}: {
  label: string
  value: Value
  options: { value: Value; label: string }[]
  onChange: (value: Value) => void
}) {
  return (
    <div role="group" aria-label={label} className="flex min-w-0 items-center gap-2">
      <span className="text-xs font-medium text-muted-foreground">{label}</span>
      <div className="flex flex-wrap rounded-lg bg-surface-muted p-[3px]">
        {options.map((option) => (
          <button
            key={option.value}
            type="button"
            aria-pressed={option.value === value}
            data-value={option.value}
            onClick={() => onChange(option.value)}
            className={cn(
              'h-7 rounded-md px-2.5 text-sm font-medium capitalize',
              option.value === value ? 'bg-surface text-foreground' : 'text-muted-foreground hover:text-foreground',
            )}
          >
            {option.label}
          </button>
        ))}
      </div>
    </div>
  )
}

function Section({ id, title, note, children }: { id: string; title: string; note?: string; children: ReactNode }) {
  return (
    <section id={id} data-pattern={id} aria-labelledby={`${id}-title`} className="scroll-mt-32 space-y-3">
      <div>
        <h2 id={`${id}-title`} className="text-xl font-semibold text-foreground">
          {title}
        </h2>
        {note ? <p className="text-sm text-muted-foreground">{note}</p> : null}
      </div>
      {children}
    </section>
  )
}

const retry = { onRetry: () => undefined }
const fail = () => new Promise<void>((_, reject) => setTimeout(() => reject(new Error('Sample failure')), 400))
const wait = () => new Promise<void>((resolve) => setTimeout(resolve, 400))

const STOCK_STATUS: Record<SampleStockRow['status'], { label: string; tone: Tone }> = {
  ok: { label: 'In stock', tone: 'good' },
  low: { label: 'Low', tone: 'warn' },
  out: { label: 'Out of stock', tone: 'bad' },
}

const stockColumns: DataTableColumn<SampleStockRow>[] = [
  { id: 'name', header: 'Item', cell: (row) => <span className="font-medium">{row.name}</span>, sortValue: (row) => row.name },
  { id: 'category', header: 'Category', cell: (row) => row.category, sortValue: (row) => row.category, hideOnPhone: true },
  { id: 'location', header: 'Location', cell: (row) => row.location, sortValue: (row) => row.location, hideOnPhone: true },
  { id: 'onHand', header: 'On hand', align: 'right', cell: (row) => `${row.onHand} ${row.unit}`, sortValue: (row) => row.onHand },
  { id: 'value', header: 'Value', align: 'right', cell: (row) => formatMoney(row.value), sortValue: (row) => row.value, hideOnPhone: true },
  {
    id: 'status',
    header: 'Status',
    cell: (row) => <StatusChip label={STOCK_STATUS[row.status].label} tone={STOCK_STATUS[row.status].tone} size="sm" />,
    sortValue: (row) => row.status,
  },
]

const unique = (values: string[]) => [...new Set(values)].sort().map((value) => ({ value, label: value }))

const stockFilters: DataTableFilter<SampleStockRow>[] = [
  { id: 'category', label: 'Category', options: unique(sampleStock.map((row) => row.category)), matches: (row, value) => row.category === value },
  { id: 'location', label: 'Location', options: unique(sampleStock.map((row) => row.location)), matches: (row, value) => row.location === value },
]

export default function PatternGallery() {
  const [params, setParams] = useSearchParams()
  const requested = params.get('state')
  const state: AsyncStatus = STATES.some((entry) => entry.value === requested) ? (requested as AsyncStatus) : 'ready'
  const requestedAccent = params.get('accent')
  const accent: AccentToken = ACCENT_TOKENS.includes(requestedAccent as AccentToken) ? (requestedAccent as AccentToken) : 'hotel'
  const theme = useThemeStore((store) => store.preference)
  const setTheme = useThemeStore((store) => store.setPreference)
  useAccentSync(accent)

  const setParam = (key: string, value: string) => {
    const next = new URLSearchParams(params)
    next.set(key, value)
    setParams(next, { replace: true })
  }

  const now = useMemo(() => demoNow(), [])
  const booking = useMemo(() => sampleBookingChart(now), [now])
  const service = useMemo(() => sampleServiceChart(now), [now])
  const timeline = useMemo(() => sampleTimeline(now), [now])

  const ready = state === 'ready'
  const dataStatus = ready ? undefined : state

  // Local interaction state for the filled samples.
  const [selectedBooking, setSelectedBooking] = useState<SchedulerItem | null>(null)
  const [drawerRow, setDrawerRow] = useState<SampleStockRow | null>(null)
  const [drawerOpen, setDrawerOpen] = useState(false)
  const [tables, setTables] = useState(sampleFloorTables)
  const [selectedTable, setSelectedTable] = useState<FloorTable | null>(null)
  const [assigning, setAssigning] = useState(false)
  const [housekeeping, setHousekeeping] = useState<ChecklistAnswers>({ h1: { done: true }, h2: { done: true }, h6: { value: 3 } })
  const [housekeepingDone, setHousekeepingDone] = useState(false)
  const [temperatures, setTemperatures] = useState<ChecklistAnswers>({ t1: { value: 3.5 }, t2: { value: 4 } })
  const [selectedPoint, setSelectedPoint] = useState<string | undefined>('q1')
  const [flowStatus, setFlowStatus] = useState('confirmed')
  const [flowHistory, setFlowHistory] = useState<FlowHistoryEntry[]>(() => sampleFlowHistory(now))
  const [approval, setApproval] = useState<ApprovalOutcome | undefined>(undefined)

  const kpiDefinition = {
    definition: 'Net sales excluding VAT, from imported till data.',
    source: 'POS import',
    calculatedAt: formatDateTime(now),
    completeness: 'All trading hours imported. Today is partial.',
  }

  return (
    <div data-slot="pattern-gallery" data-state={state} className="min-h-dvh bg-background">
      <header className="sticky top-0 z-30 border-b border-border bg-surface">
        <div className="mx-auto flex max-w-[1440px] flex-wrap items-center gap-x-6 gap-y-2 px-4 py-3 md:px-6">
          <div className="mr-auto">
            <h1 className="text-lg font-semibold text-foreground">Pattern gallery</h1>
            <p className="text-xs text-muted-foreground">
              Internal. Shared patterns of spec 4.4. <Link to="/" className="font-medium text-primary hover:underline">Open the application</Link>
            </p>
          </div>
          <Segmented label="State" value={state} options={STATES} onChange={(value) => setParam('state', value)} />
          <Segmented
            label="Theme"
            value={theme === 'dark' ? 'dark' : theme === 'light' ? 'light' : 'system'}
            options={[
              { value: 'light', label: 'Light' },
              { value: 'dark', label: 'Dark' },
              { value: 'system', label: 'System' },
            ]}
            onChange={setTheme}
          />
          <Segmented
            label="Accent"
            value={accent}
            options={ACCENT_TOKENS.map((token) => ({ value: token, label: token }))}
            onChange={(value) => setParam('accent', value)}
          />
        </div>
      </header>

      <main className="mx-auto max-w-[1440px] space-y-12 px-4 py-6 md:px-6">
        <Section id="page-header" title="PageHeader" note="Title, one line of context, one primary action, overflow menu. It has a loading state; empty and error belong to the content below it.">
          <div className="rounded-lg border border-border bg-surface p-4">
            <PageHeader
              loading={state === 'loading'}
              title="Reservations"
              context="Hotel Navela · Today"
              meta={<FreshnessChip source="PMS import" updatedAt={new Date(now.getTime() - 12 * 60_000)} now={now} />}
              primaryAction={
                <Button>
                  <Plus aria-hidden />
                  New reservation
                </Button>
              }
              menu={[
                { label: 'Print arrivals list', onSelect: () => undefined },
                { label: 'Export', onSelect: () => undefined },
              ]}
            />
          </div>
        </Section>

        <Section id="kpi-card" title="KpiCard" note="Label, value, change against the comparison period, optional target bar. The info icon opens definition, source, calculated-at time and completeness.">
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
            <KpiCard
              status={dataStatus}
              error={retry}
              label="Revenue today"
              value={ready ? formatMoney(9840, { whole: true }) : undefined}
              change={{ label: '+4.2%', direction: 'up', sentiment: 'good', comparison: 'vs last Friday' }}
              target={{ label: `Target ${formatMoney(12000, { whole: true })}`, progress: 0.82 }}
              definition={kpiDefinition}
              footer={ready ? <FreshnessChip source="POS import" updatedAt={new Date(now.getTime() - 12 * 60_000)} now={now} /> : undefined}
            />
            <KpiCard
              status={dataStatus}
              error={retry}
              label="Occupancy"
              value={ready ? '74%' : undefined}
              change={{ label: '-2.0 pts', direction: 'down', sentiment: 'bad', comparison: 'vs same day last week' }}
              definition={{ ...kpiDefinition, definition: 'Occupied rooms divided by available rooms. Out-of-order rooms are excluded.', source: 'Reservations' }}
            />
            <KpiCard
              status={dataStatus}
              error={retry}
              label="Food cost share"
              value={ready ? '31.4%' : undefined}
              estimate
              change={{ label: '+2.1 pts', direction: 'up', sentiment: 'bad', comparison: 'vs last month' }}
              definition={{ ...kpiDefinition, definition: 'Cost of ingredients used divided by food revenue. An estimate from recipes and sales.', source: 'Recipes and POS import' }}
            />
            <KpiCard
              status={dataStatus}
              error={retry}
              label="Covers booked"
              value={ready ? '86' : undefined}
              change={{ label: '0', direction: 'flat', sentiment: 'neutral', comparison: 'vs last Friday' }}
              definition={{ ...kpiDefinition, definition: 'Guests on reservations for today, all service periods.', source: 'Reservations' }}
            />
          </div>
        </Section>

        <Section id="exception-list" title="ExceptionList" note="Severity icon, one sentence, where it is, age. Each row opens the record behind it.">
          <div className="max-w-2xl rounded-lg border border-border bg-surface">
            <ExceptionList label="Exceptions" items={ready ? sampleExceptions : []} status={dataStatus} error={retry} />
          </div>
        </Section>

        <Section id="data-table" title="DataTable" note="Search, up to three filters, column sort, pagination. A row opens the RecordDrawer.">
          <DataTable
            label="Stock on hand"
            rows={ready ? sampleStock : []}
            columns={stockColumns}
            getRowId={(row) => row.id}
            searchText={(row) => `${row.name} ${row.category}`}
            searchPlaceholder="Search items"
            filters={stockFilters}
            pageSize={8}
            initialSort={{ columnId: 'name', direction: 'asc' }}
            selectedRowId={drawerOpen ? drawerRow?.id : undefined}
            onRowClick={(row) => {
              setDrawerRow(row)
              setDrawerOpen(true)
            }}
            status={dataStatus}
            error={retry}
            empty={{ title: 'No stock items yet', description: 'Items appear here after the first delivery is received.' }}
          />
        </Section>

        <Section id="record-drawer" title="RecordDrawer" note="Right-side drawer: summary first, tabs for detail, history last. Opens in the state selected above.">
          <Button
            variant="outline"
            data-slot="open-record-drawer"
            onClick={() => {
              setDrawerRow(sampleStock[0])
              setDrawerOpen(true)
            }}
          >
            Open the drawer
          </Button>
          <RecordDrawer
            open={drawerOpen}
            onOpenChange={setDrawerOpen}
            status={state}
            error={retry}
            title={drawerRow?.name ?? 'Stock item'}
            subtitle={drawerRow ? `${drawerRow.category} · ${drawerRow.location}` : undefined}
            chip={drawerRow ? <StatusChip label={STOCK_STATUS[drawerRow.status].label} tone={STOCK_STATUS[drawerRow.status].tone} /> : undefined}
            fullPageHref="/dev/patterns"
            summary={
              drawerRow ? (
                <SummaryFacts
                  facts={[
                    { label: 'On hand', value: `${drawerRow.onHand} ${drawerRow.unit}` },
                    { label: 'Stock value', value: formatMoney(drawerRow.value) },
                    { label: 'Location', value: drawerRow.location },
                    { label: 'Category', value: drawerRow.category },
                  ]}
                />
              ) : undefined
            }
            tabs={[
              { id: 'movements', label: 'Movements', content: <p className="text-sm text-muted-foreground">Deliveries, transfers and counts for this item.</p> },
              { id: 'suppliers', label: 'Suppliers', content: <p className="text-sm text-muted-foreground">Who delivers this item and at what price.</p> },
            ]}
            history={<p className="text-sm text-muted-foreground">Last counted 3 days ago by Josip Barić.</p>}
            actions={<Button className="max-md:h-11">Record a count</Button>}
          />
        </Section>

        <Section id="status-chip" title="StatusChip" note="Icon, word and colour. It has no data states: these are its tones.">
          <div className="flex flex-wrap gap-2 rounded-lg border border-border bg-surface p-4">
            <StatusChip label="Clean" tone="good" />
            <StatusChip label="Low stock" tone="warn" />
            <StatusChip label="Out of order" tone="bad" />
            <StatusChip label="Draft" tone="neutral" />
            <StatusChip label="Confirmed" tone="accent" />
            <StatusChip label="Small" tone="good" size="sm" />
          </div>
        </Section>

        <Section id="freshness-chip" title="FreshnessChip" note="Source, age, completeness. Turns amber when stale and red when the import failed.">
          <div className="flex flex-wrap gap-2 rounded-lg border border-border bg-surface p-4">
            {state === 'loading' ? (
              <FreshnessChip source="POS import" now={now} status="loading" />
            ) : state === 'empty' ? (
              <FreshnessChip source="POS import" now={now} status="empty" />
            ) : state === 'error' ? (
              <FreshnessChip source="POS import" updatedAt={new Date(now.getTime() - 180 * 60_000)} now={now} status="error" />
            ) : (
              <>
                <FreshnessChip source="POS import" updatedAt={new Date(now.getTime() - 12 * 60_000)} now={now} />
                <FreshnessChip source="POS import" updatedAt={new Date(now.getTime() - 200 * 60_000)} now={now} />
                <FreshnessChip source="Ticketing import" updatedAt={new Date(now.getTime() - 25 * 60_000)} now={now} completeness={0.92} />
              </>
            )}
          </div>
        </Section>

        <Section id="approval-bar" title="ApprovalBar" note="Approve, reject, request changes, with comment. A comment is required to reject or request changes. In the error state, saving fails.">
          <div className="max-w-2xl">
            {state === 'loading' ? (
              <ApprovalBar subject="Purchase order PO-1042" onDecide={wait} loading />
            ) : state === 'error' ? (
              <ApprovalBar subject="Purchase order PO-1042" onDecide={fail} />
            ) : state === 'empty' ? (
              <ApprovalBar subject="Purchase order PO-1042" onDecide={wait} />
            ) : (
              <div className="space-y-3">
                <ApprovalBar
                  subject="Purchase order PO-1042"
                  outcome={approval}
                  onDecide={async (result) => {
                    await wait()
                    setApproval({ ...result, by: 'Ivan Radić', at: formatDateTime(demoNow()) })
                  }}
                />
                {approval ? (
                  <Button variant="outline" size="sm" onClick={() => setApproval(undefined)}>
                    Decide again
                  </Button>
                ) : null}
                <ApprovalBar
                  subject="Purchase order PO-1038"
                  onDecide={wait}
                  outcome={{ decision: 'request-changes', comment: 'Split the beef order across two deliveries.', by: 'Petra Vuković', at: formatDateTime(now) }}
                />
              </div>
            )}
          </div>
        </Section>

        <Section id="states" title="EmptyState, Skeleton, ErrorState" note="Every screen has all three. They are the building blocks of the states above.">
          <div className="grid gap-4 lg:grid-cols-3">
            <div className="rounded-lg border border-border bg-surface">
              <EmptyState title="No reservations yet" description="New reservations appear here as soon as they are made." action={<Button>New reservation</Button>} />
            </div>
            <LoadingRegion className="space-y-4 rounded-lg border border-border bg-surface p-4">
              <SkeletonText lines={3} />
              <SkeletonBlock className="h-20" />
              <SkeletonRows rows={2} />
            </LoadingRegion>
            <div className="rounded-lg border border-border bg-surface">
              <ErrorState onRetry={() => undefined} />
            </div>
          </div>
        </Section>

        <Section id="scheduler-grid" title="SchedulerGrid" note="Time on one axis, resources on the other. The same component draws a booking chart by day and a service by half hour.">
          <SchedulerGrid
            label="Booking chart"
            resourceHeader="Room"
            resources={ready ? booking.resources : state === 'empty' ? [] : booking.resources}
            items={booking.items}
            start={booking.start}
            columns={booking.columns}
            step="day"
            now={now}
            legend={booking.legend}
            selectedItemId={selectedBooking?.id}
            onItemSelect={setSelectedBooking}
            onSlotSelect={() => undefined}
            status={dataStatus}
            error={retry}
            empty={{ title: 'No rooms to show', description: 'Rooms appear here once the property has been set up.' }}
          />
          {ready ? (
            <>
              <p className="text-sm text-muted-foreground" aria-live="polite">
                {selectedBooking ? `Selected: ${selectedBooking.label}, ${selectedBooking.statusLabel}` : 'Select a booking to see it highlighted.'}
              </p>
              <SchedulerGrid
                label="Dinner service"
                resourceHeader="Table"
                resources={service.resources}
                items={service.items}
                start={service.start}
                columns={service.columns}
                step="half-hour"
                now={now}
              />
            </>
          ) : null}
        </Section>

        <Section id="floor-plan" title="FloorPlan" note="Areas, tables, status colours, select and assign. Statuses always carry an icon and a word.">
          {ready ? (
            <div className="flex flex-wrap items-center gap-3">
              <Button variant="outline" onClick={() => setAssigning(true)} disabled={assigning}>
                Seat a party of 4
              </Button>
              <p className="text-sm text-muted-foreground" aria-live="polite">
                {selectedTable ? `Selected: table ${selectedTable.label}, ${selectedTable.seats} seats` : 'Select a table.'}
              </p>
            </div>
          ) : null}
          <FloorPlan
            label="Sol floor plan"
            areas={sampleFloorAreas}
            tables={ready ? tables : []}
            statuses={sampleFloorStatuses}
            selectedTableId={selectedTable?.id}
            onTableSelect={setSelectedTable}
            assign={
              assigning
                ? {
                    prompt: 'Seat Horvat, party of 4',
                    isEligible: (entry) => entry.status === 'free' && entry.seats >= 4,
                    onAssign: (entry) => {
                      setTables((current) => current.map((item) => (item.id === entry.id ? { ...item, status: 'seated', note: 'Horvat' } : item)))
                      setAssigning(false)
                    },
                    onCancel: () => setAssigning(false),
                  }
                : undefined
            }
            status={dataStatus}
            error={retry}
          />
        </Section>

        <Section id="checklist-run" title="ChecklistRun" note="Tick steps and measured steps in one list. A measured value outside its expected range is flagged.">
          <div className="grid items-start gap-4 lg:grid-cols-2">
            <ChecklistRun
              title="Departure clean"
              subtitle="Room 214 · Superior Sea View"
              items={ready ? sampleHousekeepingChecklist : []}
              answers={housekeeping}
              onAnswersChange={setHousekeeping}
              onSubmit={() => setHousekeepingDone(true)}
              submitLabel="Mark room as clean"
              completion={housekeepingDone ? { by: 'Marija Jurić', at: formatDateTime(now) } : undefined}
              status={dataStatus}
              error={retry}
            />
            {ready ? (
              <ChecklistRun
                title="Opening temperature check"
                subtitle="Dim · Kitchen"
                items={sampleTemperatureChecklist}
                answers={temperatures}
                onAnswersChange={setTemperatures}
                onSubmit={() => undefined}
                submitLabel="Save temperature log"
              />
            ) : null}
          </div>
        </Section>

        <Section id="quadrant-chart" title="QuadrantChart" note="Volume against margin. Quadrant names come from the pack; the same items are listed below the chart for keyboard use.">
          <QuadrantChart
            label="Product portfolio"
            points={ready ? sampleQuadrantPoints : []}
            xLabel="Units sold"
            yLabel="Margin"
            formatY={(value) => `${value}%`}
            quadrants={{ topRight: 'Stars', topLeft: 'Puzzles', bottomRight: 'Plowhorses', bottomLeft: 'Dogs' }}
            estimate
            selectedId={selectedPoint}
            onPointSelect={(point) => setSelectedPoint(point.id)}
            status={dataStatus}
            error={retry}
            className="max-w-4xl"
          />
        </Section>

        <Section id="person-timeline" title="PersonTimeline" note="Everything that happened with one person, newest first. Event types come from the pack.">
          <div className="max-w-2xl rounded-lg border border-border bg-surface p-4">
            <PersonTimeline
              label="Timeline for Katarina Lončar"
              events={ready ? timeline : []}
              types={sampleTimelineTypes}
              status={dataStatus}
              error={retry}
            />
          </div>
        </Section>

        <Section id="reservation-status-flow" title="ReservationStatusFlow" note="Status chip, allowed next steps, history. Choosing a step moves the status and adds to the history.">
          <div className="max-w-2xl rounded-lg border border-border bg-surface p-4">
            <ReservationStatusFlow
              statuses={sampleFlowStatuses}
              transitions={sampleFlowTransitions}
              path={sampleFlowPath}
              currentId={flowStatus}
              history={flowHistory}
              onTransition={async (transition) => {
                await wait()
                setFlowStatus(transition.to)
                setFlowHistory((current) => [
                  ...current,
                  { id: `f${current.length + 1}`, statusId: transition.to, at: demoNow(), by: 'Lucija Perić' },
                ])
              }}
              status={state}
              error={retry}
            />
            {ready && flowStatus !== 'confirmed' ? (
              <Button
                variant="outline"
                size="sm"
                className="mt-4"
                onClick={() => {
                  setFlowStatus('confirmed')
                  setFlowHistory(sampleFlowHistory(now))
                }}
              >
                Start over
              </Button>
            ) : null}
          </div>
        </Section>
      </main>
    </div>
  )
}
