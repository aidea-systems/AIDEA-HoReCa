import { zodResolver } from '@hookform/resolvers/zod'
import { useMutation, useQuery } from '@tanstack/react-query'
import { UserPlus } from 'lucide-react'
import { useState } from 'react'
import { useForm, useWatch } from 'react-hook-form'
import { Link } from 'react-router'
import { toast } from 'sonner'
import { z } from 'zod'

import { formatDate, formatNumber, formatPercent, formatTime } from '@/core/format'
import { DataTable, KpiCard, StatusChip, type DataTableColumn, type Tone } from '@/design/patterns'
import { Button } from '@/design/ui/button'
import { Input } from '@/design/ui/input'
import { addToWaitlist, getReservationAnalytics, leaveWaitlist, type WaitlistEntryView } from '@/data/repositories'
import { BarList, ColumnChart, Facts, Field, FormDialog, Panel, SelectField, actionMessage, countOf, define, loadError, statusOf, useUnit } from '@/modules/shared'

import { toNumber, wholeNumber } from '@/modules/shared/forms'
import { SOURCE_LABEL } from '../lib/reservations'

const SOURCE = 'Reservations entered here and by the booking channels'
const WAIT_STATUS: Record<WaitlistEntryView['status'], { label: string; tone: Tone }> = {
  waiting: { label: 'Waiting', tone: 'warn' },
  seated: { label: 'Seated', tone: 'good' },
  left: { label: 'Left', tone: 'neutral' },
}

type Query<Data> = { data?: Data; isPending: boolean; isError: boolean; refetch: () => unknown }

/** The waitlist of today (Restaurant PRD 6.4): who is waiting, for how long, and what they were told. */
export function Waitlist({ waitlist }: { waitlist: Query<WaitlistEntryView[]> }) {
  const { unitId, may, linkTo } = useUnit()
  const [adding, setAdding] = useState(false)
  const canEdit = may('edit', 'reservations') || may('create', 'reservations')
  const leave = useMutation({
    mutationFn: (entry: WaitlistEntryView) => leaveWaitlist(unitId, entry.id),
    onSuccess: (entry) => toast.success(`${entry.guestName} left the waitlist`),
    onError: (error) => toast.error(actionMessage(error)),
  })

  const columns: DataTableColumn<WaitlistEntryView>[] = [
    {
      id: 'guest',
      header: 'Guest',
      sortValue: (entry) => entry.guestName,
      cell: (entry) => (
        <span className="block min-w-0">
          <span className="block truncate font-medium text-foreground">{entry.guestName}</span>
          <span className="block truncate text-sm text-muted-foreground">{entry.position ? `Place ${entry.position} in the queue` : `Added at ${formatTime(entry.addedAt)}`}</span>
        </span>
      ),
    },
    { id: 'party', header: 'Party', align: 'right', sortValue: (entry) => entry.partySize, cell: (entry) => entry.partySize },
    {
      id: 'waited',
      header: 'Waiting',
      hideOnPhone: true,
      sortValue: (entry) => entry.waitedMin,
      cell: (entry) => (entry.status === 'waiting' ? entry.waitedMin > entry.quotedMin ? <StatusChip tone="bad" label={`${entry.waitedMin} min, told ${entry.quotedMin}`} /> : `${entry.waitedMin} min, told ${entry.quotedMin}` : <span className="text-muted-foreground">{`Told ${entry.quotedMin} min`}</span>),
    },
    { id: 'status', header: 'Status', sortValue: (entry) => entry.status, cell: (entry) => <StatusChip tone={WAIT_STATUS[entry.status].tone} label={WAIT_STATUS[entry.status].label} /> },
    ...(canEdit
      ? [
          {
            id: 'actions',
            header: 'Offer',
            cell: (entry: WaitlistEntryView) => {
              const floor = linkTo('floor', { waitlist: entry.id })
              return entry.status === 'waiting' ? (
                <span className="flex flex-wrap gap-2">
                  {floor ? (
                    <Button asChild size="sm" className="max-md:h-11">
                      <Link to={floor}>Seat</Link>
                    </Button>
                  ) : null}
                  <Button variant="outline" size="sm" disabled={leave.isPending} onClick={() => leave.mutate(entry)} className="max-md:h-11">
                    Left
                  </Button>
                </span>
              ) : null
            },
          },
        ]
      : []),
  ]

  return (
    <div data-slot="waitlist" className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-sm text-muted-foreground">Parties that could not be seated at once, in the order they arrived. Seating one opens the floor plan with the tables that fit.</p>
        {canEdit ? (
          <Button variant="outline" onClick={() => setAdding(true)} className="max-md:h-11">
            <UserPlus aria-hidden />
            Add to waitlist
          </Button>
        ) : null}
      </div>
      <DataTable
        label="Waitlist"
        rows={waitlist.data ?? []}
        columns={columns}
        getRowId={(entry) => entry.id}
        pageSize={12}
        status={statusOf(waitlist)}
        error={loadError('The waitlist', waitlist)}
        empty={{ title: 'Nobody is waiting', description: 'A party that cannot be seated at once is added here with the wait they were told.' }}
      />
      {canEdit ? <AddToWaitlist open={adding} onOpenChange={setAdding} /> : null}
    </div>
  )
}

const WAITS = ['10', '15', '20', '30', '45'].map((value) => ({ value, label: `${value} minutes` }))
const waitSchema = z.object({
  guestName: z.string().trim().min(2, 'Enter the name of the guest.').max(60, 'Keep it under 60 characters.'),
  partySize: wholeNumber(1, 20, 'Enter the number of guests, between 1 and 20.'),
  quoted: z.string(),
})
type WaitValues = z.infer<typeof waitSchema>

function AddToWaitlist({ open, onOpenChange }: { open: boolean; onOpenChange: (open: boolean) => void }) {
  const { unitId } = useUnit()
  const form = useForm<WaitValues>({ resolver: zodResolver(waitSchema), defaultValues: { guestName: '', partySize: '2', quoted: '20' } })
  const errors = form.formState.errors
  const quoted = useWatch({ control: form.control, name: 'quoted' })
  return (
    <FormDialog
      open={open}
      onOpenChange={onOpenChange}
      title="Add to waitlist"
      description="The party joins the end of the queue with the wait they were told."
      submitLabel="Add to waitlist"
      form={form}
      onSubmit={async (values) => {
        const entry = await addToWaitlist({ unitId, guestName: values.guestName, partySize: toNumber(values.partySize), quotedMin: Number(values.quoted) })
        toast.success(`${entry.guestName} is on the waitlist${entry.position ? `, place ${entry.position}` : ''}`)
      }}
    >
      <Field label="Guest name" error={errors.guestName?.message}>
        {(control) => <Input {...control} autoComplete="off" className="max-md:h-11" {...form.register('guestName')} />}
      </Field>
      <Field label="Guests" error={errors.partySize?.message}>
        {(control) => <Input {...control} inputMode="numeric" className="w-28 max-md:h-11" {...form.register('partySize')} />}
      </Field>
      <SelectField label="Wait they were told" value={quoted} onChange={(value) => form.setValue('quoted', value)} options={WAITS} />
    </FormDialog>
  )
}

const DAYS = 28

/** No-shows, cancellations and booking sources of the last four weeks (Restaurant PRD 6.5). */
export function ReservationAnalytics() {
  const { unitId } = useUnit()
  const analytics = useQuery({ queryKey: ['unit', unitId, 'reservation-analytics', DAYS], queryFn: () => getReservationAnalytics(unitId, DAYS) })
  const view = analytics.data
  const none = view !== undefined && view.reservations === 0
  const period = view ? `${formatDate(view.period.from)} to ${formatDate(view.period.to)}` : `The last ${DAYS} completed days`
  const completeness = `${period}. Today is left out: its reservations are still arriving.`
  const kept = view ? view.reservations - view.cancelled : 0
  const kpi = { status: statusOf(analytics) ?? (none ? ('empty' as const) : undefined), error: loadError('The reservation figures', analytics), empty: { title: 'No reservations in the period' } }
  const worst = view ? [...view.byWeekday].filter((row) => row.reservations >= 20).sort((a, b) => b.noShowRate - a.noShowRate)[0] : undefined
  const queue = view ? view.waitlist.waiting + view.waitlist.seated + view.waitlist.left : 0
  const blockStatus = statusOf(analytics) ?? (none ? 'empty' : undefined)
  const noData = { title: 'No reservations in the period', description: 'The figures appear once reservations of completed days are on record.' }

  return (
    <div data-slot="reservation-analytics" className="space-y-4">
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <KpiCard
          label="No-show rate"
          value={view && !none ? formatPercent(view.noShowRate, 1) : undefined}
          {...kpi}
          definition={define('Reservations whose party did not come, as a share of the reservations that were not cancelled.', SOURCE, view?.calculatedAt, completeness)}
          footer={view && !none ? <p className="text-sm text-muted-foreground">{`${formatNumber(view.noShows)} of ${formatNumber(kept)} reservations`}</p> : undefined}
        />
        <KpiCard
          label="Cancellation rate"
          value={view && !none ? formatPercent(view.cancellationRate, 1) : undefined}
          {...kpi}
          definition={define('Reservations cancelled by the guest or by the restaurant, as a share of all reservations taken.', SOURCE, view?.calculatedAt, completeness)}
          footer={view && !none ? <p className="text-sm text-muted-foreground">{`${formatNumber(view.cancelled)} of ${formatNumber(view.reservations)} reservations`}</p> : undefined}
        />
        <KpiCard
          label="Average party size"
          value={view && !none ? formatNumber(view.averageParty, 1) : undefined}
          {...kpi}
          definition={define('Guests per reservation, cancellations left out.', SOURCE, view?.calculatedAt, completeness)}
          footer={view && !none ? <p className="text-sm text-muted-foreground">{`${formatNumber(view.covers)} covers reserved, ${formatNumber(view.arrivedCovers)} came`}</p> : undefined}
        />
        <KpiCard
          label="Booking lead time"
          value={view && !none ? `${formatNumber(view.leadDays, 1)} days` : undefined}
          {...kpi}
          definition={define('Average time between taking a reservation and the meal.', SOURCE, view?.calculatedAt, completeness)}
        />
      </div>

      <div className="grid gap-4 xl:grid-cols-3">
        <Panel
          title="No-shows by weekday"
          description={worst ? `Highest on ${worst.weekday}s: ${formatPercent(worst.noShowRate, 0)} of ${formatNumber(worst.reservations)} reservations` : period}
          definition={define('The no-show rate of each weekday: parties that did not come over the reservations that were not cancelled.', SOURCE, view?.calculatedAt, completeness)}
          className="xl:col-span-2"
          status={blockStatus}
          empty={noData}
          error={loadError('The no-show figures', analytics)}
        >
          <ColumnChart
            label="No-show rate by weekday"
            data={(view?.byWeekday ?? []).map((row) => ({ key: row.weekday, label: row.weekday.slice(0, 3), title: `${row.weekday}: ${row.noShows} of ${row.reservations} reservations`, value: row.reservations > 0 ? row.noShowRate : null }))}
            valueLabel="No-show rate"
            format={(value) => formatPercent(value, 0)}
          />
        </Panel>

        <Panel title="Booking source" description="Reservations by where they were taken" status={blockStatus} empty={noData} error={loadError('The booking sources', analytics)}>
          <BarList
            label="Reservations by booking source"
            rows={(view?.bySource ?? []).map((row) => ({
              id: row.source,
              label: SOURCE_LABEL[row.source],
              value: row.reservations,
              note: `${formatPercent(row.share)} of bookings · ${formatPercent(row.noShowRate, 1)} no-show · ${countOf(row.cancelled, 'cancellation')}`,
            }))}
            format={(value) => formatNumber(value)}
          />
        </Panel>

        <Panel title="By service period" description="Reserved covers and no-shows" className="xl:col-span-2" status={blockStatus} empty={noData} error={loadError('The service periods', analytics)}>
          <Facts
            facts={(view?.byService ?? []).flatMap((row) => [
              { label: `${row.name}, reservations`, value: formatNumber(row.reservations) },
              { label: `${row.name}, covers`, value: formatNumber(row.covers) },
              { label: `${row.name}, no-show rate`, value: row.reservations > 0 ? formatPercent(row.noShowRate, 1) : '—' },
            ])}
          />
        </Panel>

        <Panel title="Waitlist today" description="What became of the parties that waited" status={statusOf(analytics) ?? (queue === 0 ? 'empty' : undefined)} empty={{ title: 'Nobody has waited today', description: 'The waitlist is used when a service is full.' }} error={loadError('The waitlist figures', analytics)}>
          <Facts
            className="sm:grid-cols-2"
            facts={[
              { label: 'Still waiting', value: formatNumber(view?.waitlist.waiting ?? 0) },
              { label: 'Seated', value: formatNumber(view?.waitlist.seated ?? 0) },
              { label: 'Left', value: formatNumber(view?.waitlist.left ?? 0) },
              { label: 'Seated of those no longer waiting', value: view && view.waitlist.seated + view.waitlist.left > 0 ? formatPercent(view.waitlist.seated / (view.waitlist.seated + view.waitlist.left)) : '—' },
            ]}
          />
        </Panel>
      </div>
    </div>
  )
}
