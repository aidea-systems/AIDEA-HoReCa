import { zodResolver } from '@hookform/resolvers/zod'
import { useMutation, useQuery } from '@tanstack/react-query'
import { UserPlus } from 'lucide-react'
import { useState } from 'react'
import { useForm } from 'react-hook-form'
import { Link, useSearchParams } from 'react-router'
import { toast } from 'sonner'
import { z } from 'zod'

import { demoNow, formatAge, formatNumber, formatPercent, formatTime } from '@/core/format'
import { EmptyState, FloorPlan, KpiCard, PageHeader, StatusChip, SummaryFacts, type FloorAssignMode } from '@/design/patterns'
import { Button } from '@/design/ui/button'
import { Input } from '@/design/ui/input'
import { getFloorPlan, listRestaurantReservations, listWaitlist, markTableReset, moveParty, releaseTable, seatReservation, seatWalkIn, type FloorTableView } from '@/data/repositories'
import { Field, FormDialog, Panel, actionMessage, countOf, define, loadError, statusOf, useUnit } from '@/modules/shared'

import { toNumber, wholeNumber } from '@/modules/shared/forms'
import { TABLE_STATUS, TABLE_STATUSES } from '../lib/reservations'

const SOURCE = 'Seatings and reservations entered here'
const LATE_AFTER_MIN = 15

/** A party that is being placed on the plan: the next table chosen is theirs. */
type Placing =
  | { kind: 'reservation'; reservationId: string; guestName: string; partySize: number }
  | { kind: 'walk-in'; guestName: string; partySize: number; waitlistId?: string }
  | { kind: 'move'; fromTableId: string; fromLabel: string; guestName: string; partySize: number }

/**
 * Floor and tables (spec 8.6, Restaurant PRD 7): the shared FloorPlan with the
 * areas of the restaurant and the status of every table. A reservation or a
 * walk-in is seated by choosing a table; a party can be moved, a table released
 * and marked as reset. No order is taken and no bill is made here.
 */
export function Floor() {
  const { unitId, unitName, labelOf, linkTo, may, sees, userName, t } = useUnit()
  const [params, setParams] = useSearchParams()
  const [chosen, setChosen] = useState<Placing | null>(null)
  const [selectedId, setSelected] = useState<string | null>(null)
  const [area, setArea] = useState<string | undefined>(undefined)
  const [walkIn, setWalkIn] = useState<{ open: boolean; tableId?: string }>({ open: false })
  const now = demoNow()
  const canSeat = may('edit', 'floor') || may('create', 'floor')
  const names = sees('guest-personal')
  const nameOf = (guestName: string) => (names ? guestName : 'A party')

  const floor = useQuery({ queryKey: ['unit', unitId, 'floor'], queryFn: () => getFloorPlan(unitId) })
  const reservations = useQuery({ queryKey: ['unit', unitId, 'reservations', 'today'], queryFn: () => listRestaurantReservations(unitId) })
  const waitlist = useQuery({ queryKey: ['unit', unitId, 'waitlist'], queryFn: () => listWaitlist(unitId) })

  const view = floor.data
  const tables = view?.tables ?? []
  const byId = new Map(tables.map((table) => [table.id, table]))
  const selected = selectedId ? byId.get(selectedId) : undefined
  const expected = (reservations.data ?? []).filter((entry) => entry.status === 'booked' || entry.status === 'confirmed')
  const waiting = (waitlist.data ?? []).filter((entry) => entry.status === 'waiting')

  // A link from a reservation or from the waitlist arrives with the party to seat.
  const seatParam = params.get('seat')
  const waitParam = params.get('waitlist')
  const linkedReservation = seatParam ? expected.find((entry) => entry.id === seatParam) : undefined
  const linkedWaiting = waitParam ? waiting.find((entry) => entry.id === waitParam) : undefined
  const placing: Placing | null =
    chosen ??
    (linkedReservation
      ? { kind: 'reservation', reservationId: linkedReservation.id, guestName: linkedReservation.guestName, partySize: linkedReservation.partySize }
      : linkedWaiting
        ? { kind: 'walk-in', guestName: linkedWaiting.guestName, partySize: linkedWaiting.partySize, waitlistId: linkedWaiting.id }
        : null)
  const stopPlacing = () => {
    setChosen(null)
    if (seatParam || waitParam) {
      setParams(
        (previous) => {
          const next = new URLSearchParams(previous)
          next.delete('seat')
          next.delete('waitlist')
          return next
        },
        { replace: true },
      )
    }
  }

  const act = useMutation({
    mutationFn: (run: () => Promise<string>) => run(),
    onSuccess: (message) => toast.success(message),
    onError: (error) => toast.error(actionMessage(error)),
  })

  const heldFor = placing?.kind === 'reservation' ? tables.find((table) => table.next?.reservationId === placing.reservationId && table.status !== 'occupied') : undefined
  const assign: FloorAssignMode | undefined =
    placing && canSeat
      ? {
          prompt:
            placing.kind === 'move'
              ? `Move ${nameOf(placing.guestName)}, party of ${placing.partySize}, from table ${placing.fromLabel}`
              : `Seat ${nameOf(placing.guestName)}, party of ${placing.partySize}${heldFor ? `; table ${heldFor.label} is held for them` : ''}`,
          isEligible: (table) => {
            const entry = byId.get(table.id)
            if (!entry || entry.seats < placing.partySize) return false
            return entry.status === 'free' || (placing.kind === 'reservation' && entry.status !== 'occupied' && entry.next?.reservationId === placing.reservationId)
          },
          onAssign: (table) => {
            const party = nameOf(placing.guestName)
            act.mutate(async () => {
              if (placing.kind === 'reservation') await seatReservation(placing.reservationId, { by: userName, tableId: table.id })
              else if (placing.kind === 'walk-in') await seatWalkIn({ unitId, tableId: table.id, partySize: placing.partySize, guestName: placing.guestName, waitlistId: placing.waitlistId, by: userName })
              else await moveParty({ unitId, fromTableId: placing.fromTableId, toTableId: table.id, by: userName })
              return placing.kind === 'move' ? `${party} moved to table ${table.label}` : `${party} seated at table ${table.label}`
            })
            // The plan stays in the area where the party now sits.
            setSelected(table.id)
            setArea(table.areaId)
            stopPlacing()
          },
          onCancel: stopPlacing,
        }
      : undefined

  const free = tables.filter((table) => table.status === 'free').length
  const toReset = tables.filter((table) => table.status === 'needs-reset').length
  const kpi = { status: statusOf(floor), error: loadError('The floor', floor) }
  const noteOf = (table: FloorTableView) =>
    table.party ? `${nameOf(table.party.guestName)} · ${table.party.partySize}` : table.status === 'reserved' && table.next ? `${formatTime(table.next.at)} · ${table.next.partySize}` : undefined

  return (
    <div data-slot="restaurant-floor" className="space-y-6">
      <PageHeader
        title={labelOf('floor', 'Floor and tables')}
        context={unitName}
        primaryAction={
          canSeat ? (
            <Button onClick={() => setWalkIn({ open: true })} className="max-md:h-11">
              <UserPlus aria-hidden />
              Seat a walk-in
            </Button>
          ) : undefined
        }
      />

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <KpiCard
          label="Seated now"
          value={view ? formatNumber(view.covers.seated) : undefined}
          {...kpi}
          definition={define(`Guests at tables at this moment. ${t('utilization')} is this number over the seats of the ${t('location', { lower: true })}.`, SOURCE, now, 'Every party seated here and not yet released.')}
          footer={view ? <p className="text-sm text-muted-foreground">{`${formatPercent(view.seats > 0 ? view.covers.seated / view.seats : 0)} of ${formatNumber(view.seats)} seats`}</p> : undefined}
        />
        <KpiCard label="Covers so far today" value={view ? formatNumber(view.covers.today) : undefined} {...kpi} definition={define('Guests seated today, those who have already left included.', SOURCE, now, 'Reservations and walk-ins that were seated on this floor plan.')} />
        <KpiCard label="Still expected" value={view ? formatNumber(view.covers.expected) : undefined} {...kpi} definition={define('Guests of the reservations for today that have not arrived yet.', SOURCE, now, 'Reservations that are confirmed or waiting for confirmation. Walk-ins cannot be known ahead.')} />
        <KpiCard
          label="Tables free"
          value={view ? `${formatNumber(free)} of ${formatNumber(tables.length)}` : undefined}
          {...kpi}
          definition={define('Tables with nobody seated, not held for a reservation and laid for the next party.', SOURCE, now, 'A table is held from two hours before a reservation until half an hour after its time.')}
          footer={toReset > 0 ? <StatusChip size="sm" tone="warn" label={`${countOf(toReset, 'table')} to reset`} /> : undefined}
        />
      </div>

      <div className="grid gap-4 xl:grid-cols-3">
        <FloorPlan
          label={`${unitName} floor plan`}
          areas={(view?.areas ?? []).map((entry) => ({ id: entry.id, label: entry.name }))}
          tables={tables.map((table) => ({ id: table.id, areaId: table.areaId, label: table.label, seats: table.seats, shape: table.shape, x: table.x, y: table.y, status: table.status, note: noteOf(table) }))}
          statuses={TABLE_STATUSES}
          areaId={area ?? heldFor?.areaId}
          onAreaChange={setArea}
          selectedTableId={selectedId ?? undefined}
          onTableSelect={(table) => setSelected(table.id === selectedId ? null : table.id)}
          assign={assign}
          status={statusOf(floor)}
          error={loadError('The floor plan', floor)}
          empty={{ title: 'No tables yet', description: 'Tables appear here once the areas of the restaurant are laid out.' }}
          className="xl:col-span-2 xl:self-start"
        />

        {/* min-w-0: a long guest line is cut short inside the column instead of widening the page. */}
        <div className="min-w-0 space-y-4">
          <Panel title={selected ? `Table ${selected.label}` : 'Table'} description={selected ? `${view?.areas.find((entry) => entry.id === selected.areaId)?.name ?? ''} · ${countOf(selected.seats, 'seat')}` : undefined}>
            {selected ? (
              <TableDetail
                table={selected}
                nameOf={nameOf}
                reservationHref={(id) => linkTo('reservations', { record: id })}
                busy={act.isPending}
                actions={
                  canSeat
                    ? {
                        release: () => act.mutate(async () => (await releaseTable({ unitId, tableId: selected.id, by: userName }), `Table ${selected.label} released; it needs a reset`)),
                        move: () => (selected.party ? setChosen({ kind: 'move', fromTableId: selected.id, fromLabel: selected.label, guestName: selected.party.guestName, partySize: selected.party.partySize }) : undefined),
                        reset: () => act.mutate(async () => (await markTableReset({ unitId, tableId: selected.id }), `Table ${selected.label} is reset and free`)),
                        seatNext: () => (selected.next ? act.mutate(async () => (await seatReservation(selected.next?.reservationId ?? '', { by: userName, tableId: selected.id }), `${nameOf(selected.next?.guestName ?? '')} seated at table ${selected.label}`)) : undefined),
                        walkIn: () => setWalkIn({ open: true, tableId: selected.id }),
                      }
                    : undefined
                }
              />
            ) : (
              <EmptyState size="sm" title="Select a table" description="Its party, the next reservation and what can be done with it appear here." />
            )}
          </Panel>

          <Panel title="Arriving and waiting" description="Reservations still expected today, and the waitlist" flush status={statusOf(reservations)} error={loadError('The reservations', reservations)}>
            {expected.length + waiting.length === 0 ? (
              <EmptyState size="sm" title="Nobody is expected" description="Reservations for today and parties on the waitlist appear here." />
            ) : (
              <ul className="divide-y divide-border">
                {waiting.map((entry) => (
                  <li key={entry.id} className="flex items-center gap-3 px-4 py-2.5">
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-base font-medium text-foreground">{`${nameOf(entry.guestName)}, party of ${entry.partySize}`}</p>
                      <p className="truncate text-sm text-muted-foreground">{`Waitlist · waiting ${entry.waitedMin} min, told ${entry.quotedMin}`}</p>
                    </div>
                    {canSeat ? (
                      <Button variant="outline" size="sm" className="max-md:h-11" onClick={() => setChosen({ kind: 'walk-in', guestName: entry.guestName, partySize: entry.partySize, waitlistId: entry.id })}>
                        Seat
                      </Button>
                    ) : null}
                  </li>
                ))}
                {expected.slice(0, 6).map((entry) => {
                  const late = now.getTime() - entry.at.getTime() > LATE_AFTER_MIN * 60_000
                  return (
                    <li key={entry.id} className="flex items-center gap-3 px-4 py-2.5">
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-base font-medium text-foreground">{`${formatTime(entry.at)} · ${nameOf(entry.guestName)}, party of ${entry.partySize}`}</p>
                        <p className="truncate text-sm text-muted-foreground">{entry.tableLabel ? `Table ${entry.tableLabel}` : 'No table held'}</p>
                      </div>
                      {late ? <StatusChip size="sm" tone="warn" label="Late" /> : null}
                      {canSeat ? (
                        <Button
                          variant="outline"
                          size="sm"
                          className="max-md:h-11"
                          onClick={() => {
                            setChosen({ kind: 'reservation', reservationId: entry.id, guestName: entry.guestName, partySize: entry.partySize })
                            // Show the area of the table that is held for them.
                            if (entry.tableId) setArea(byId.get(entry.tableId)?.areaId)
                          }}
                        >
                          Seat
                        </Button>
                      ) : null}
                    </li>
                  )
                })}
              </ul>
            )}
          </Panel>
        </div>
      </div>

      {canSeat ? (
        <WalkInDialog
          key={walkIn.tableId ?? 'any'}
          open={walkIn.open}
          table={walkIn.tableId ? byId.get(walkIn.tableId) : undefined}
          onOpenChange={(open) => setWalkIn((current) => ({ ...current, open }))}
          onSubmit={async (values) => {
            const guestName = values.guestName.trim() || 'Walk-in'
            if (walkIn.tableId) {
              await seatWalkIn({ unitId, tableId: walkIn.tableId, partySize: values.partySize, guestName, by: userName })
              toast.success(`Party of ${values.partySize} seated at table ${byId.get(walkIn.tableId)?.label ?? ''}`)
            } else {
              setChosen({ kind: 'walk-in', guestName, partySize: values.partySize })
            }
          }}
        />
      ) : null}
    </div>
  )
}

interface TableActions {
  release: () => void
  move: () => void
  reset: () => void
  seatNext: () => void
  walkIn: () => void
}

function TableDetail({ table, nameOf, reservationHref, busy, actions }: { table: FloorTableView; nameOf: (name: string) => string; reservationHref: (id: string) => string | null; busy: boolean; actions?: TableActions }) {
  const now = demoNow()
  const status = TABLE_STATUS[table.status]
  const nextHref = table.next ? reservationHref(table.next.reservationId) : null
  const partyHref = table.party?.reservationId ? reservationHref(table.party.reservationId) : null
  const button = 'max-md:h-11 max-md:flex-1'
  return (
    <div className="space-y-4">
      <StatusChip tone={status.tone} label={status.label} />
      <SummaryFacts
        facts={[
          ...(table.party
            ? [
                { label: 'Party', value: `${nameOf(table.party.guestName)}, ${table.party.partySize}` },
                { label: 'Seated', value: `${formatTime(table.party.seatedAt)} · ${formatAge(table.party.seatedAt, now)}` },
              ]
            : []),
          ...(table.next ? [{ label: 'Next reservation', value: `${formatTime(table.next.at)} · ${nameOf(table.next.guestName)}, ${table.next.partySize}` }] : []),
          ...(!table.party && !table.next ? [{ label: 'Reservations today', value: 'None for this table' }] : []),
        ]}
      />
      {partyHref || nextHref ? (
        <Link to={partyHref ?? nextHref ?? ''} className="inline-block text-sm font-medium text-primary hover:underline">
          Open the reservation
        </Link>
      ) : null}
      {actions ? (
        <div className="flex flex-wrap gap-2">
          {table.status === 'occupied' ? (
            <>
              <Button disabled={busy} onClick={actions.release} className={button}>
                Release table
              </Button>
              <Button variant="outline" disabled={busy} onClick={actions.move} className={button}>
                Move party
              </Button>
            </>
          ) : null}
          {table.status === 'needs-reset' ? (
            <Button disabled={busy} onClick={actions.reset} className={button}>
              Mark as reset
            </Button>
          ) : null}
          {table.status === 'reserved' && table.next ? (
            <Button disabled={busy} onClick={actions.seatNext} className={button}>
              Seat {nameOf(table.next.guestName)}
            </Button>
          ) : null}
          {table.status === 'free' ? (
            <Button variant="outline" disabled={busy} onClick={actions.walkIn} className={button}>
              Seat a walk-in here
            </Button>
          ) : null}
        </div>
      ) : null}
    </div>
  )
}

const walkInSchema = z.object({
  partySize: wholeNumber(1, 20, 'Enter the number of guests, between 1 and 20.'),
  guestName: z.string().trim().max(60, 'Keep it under 60 characters.'),
})
type WalkInValues = z.infer<typeof walkInSchema>

function WalkInDialog({ open, table, onOpenChange, onSubmit }: { open: boolean; table: FloorTableView | undefined; onOpenChange: (open: boolean) => void; onSubmit: (values: { partySize: number; guestName: string }) => Promise<void> }) {
  const form = useForm<WalkInValues>({ resolver: zodResolver(walkInSchema), defaultValues: { partySize: '2', guestName: '' } })
  const errors = form.formState.errors
  return (
    <FormDialog
      open={open}
      onOpenChange={onOpenChange}
      title="Seat a walk-in"
      description={table ? `The party is seated at table ${table.label}, which seats ${table.seats}.` : 'Enter the party, then choose one of the free tables that fit it on the plan.'}
      submitLabel={table ? 'Seat the party' : 'Choose a table'}
      form={form}
      onSubmit={(values) => onSubmit({ partySize: toNumber(values.partySize), guestName: values.guestName })}
    >
      <Field label="Guests" error={errors.partySize?.message}>
        {(control) => <Input {...control} inputMode="numeric" className="w-28 max-md:h-11" {...form.register('partySize')} />}
      </Field>
      <Field label="Name" error={errors.guestName?.message} hint="Optional. Left empty, the party is recorded as a walk-in.">
        {(control) => <Input {...control} autoComplete="off" className="max-md:h-11" {...form.register('guestName')} />}
      </Field>
    </FormDialog>
  )
}
