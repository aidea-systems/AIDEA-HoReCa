import { zodResolver } from '@hookform/resolvers/zod'
import { useQuery } from '@tanstack/react-query'
import { addDays, addMinutes, format, isSameDay, isValid, parse, startOfDay } from 'date-fns'
import { ChevronLeft, ChevronRight, Plus } from 'lucide-react'
import { useState } from 'react'
import { useForm, useWatch } from 'react-hook-form'
import { Link, useNavigate, useSearchParams } from 'react-router'
import { toast } from 'sonner'
import { z } from 'zod'

import { demoNow, formatDate, formatDateTime, formatNumber, formatTime } from '@/core/format'
import { DataTable, KpiCard, PageHeader, RecordDrawer, ReservationStatusFlow, SchedulerGrid, StatusChip, SummaryFacts, type DataTableColumn, type FlowTransition } from '@/design/patterns'
import { Button } from '@/design/ui/button'
import { Input } from '@/design/ui/input'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/design/ui/select'
import { Tabs, TabsList, TabsTrigger } from '@/design/ui/tabs'
import {
  createRestaurantReservation,
  getRestaurantSetup,
  listRestaurantReservations,
  listWaitlist,
  setReservationStatus,
  type RestaurantReservationView,
  type RestaurantSetupView,
  type ServicePeriodView,
} from '@/data/repositories'
import { Field, FormDialog, ModuleTabs, SelectField, actionMessage, countOf, define, loadError, statusOf, statusOfAll, useRecordParam, useUnit } from '@/modules/shared'

import { toNumber, wholeNumber } from '@/modules/shared/forms'
import { BOOKING_SOURCES, RESERVATION_PATH, RESERVATION_STATUS, RESERVATION_STATUSES, RESERVATION_TRANSITIONS, SOURCE_LABEL } from '../lib/reservations'
import { ReservationAnalytics, Waitlist } from './ReservationInsights'

const SOURCE = 'Reservations entered here and by the booking channels'
const DATE_PARAM = 'yyyy-MM-dd'
const clockOf = (hours: number) => `${String(Math.floor(hours)).padStart(2, '0')}:${String(Math.round((hours % 1) * 60)).padStart(2, '0')}`
const atClock = (day: Date, hours: number) => new Date(day.getFullYear(), day.getMonth(), day.getDate(), Math.floor(hours), Math.round((hours % 1) * 60))
const hourOf = (date: Date) => date.getHours() + date.getMinutes() / 60
const dayLabel = (day: Date) => `${format(day, 'EEE')} ${formatDate(day)}`
function daysBetween(from: Date, to: Date): Date[] {
  const days: Date[] = []
  for (let day = startOfDay(from); day <= to; day = addDays(day, 1)) days.push(day)
  return days
}

/**
 * Reservations (spec 8.6, Restaurant PRD 6): the book of one day by service
 * period on the shared SchedulerGrid, tables by time, with the same day as a
 * list; the waitlist; and no-shows, cancellations and booking sources. A
 * reservation moves through its statuses on the shared ReservationStatusFlow.
 * No deposit is taken here.
 */
export function Reservations() {
  const { unitId, unitName, labelOf, may } = useUnit()
  const [params, setParams] = useSearchParams()
  const [recordId, setRecord] = useRecordParam()
  const [serviceId, setService] = useState<string | null>(null)
  const [draft, setDraft] = useState<{ open: boolean; at?: Date }>({ open: false })
  const now = demoNow()
  const today = startOfDay(now)
  const requested = params.get('date')
  const parsed = requested ? parse(requested, DATE_PARAM, today) : today
  const date = isValid(parsed) ? parsed : today
  const dateKey = format(date, DATE_PARAM)
  const isToday = isSameDay(date, today)
  const canCreate = may('create', 'reservations')

  const setup = useQuery({ queryKey: ['unit', unitId, 'restaurant-setup'], queryFn: () => getRestaurantSetup(unitId) })
  const book = useQuery({ queryKey: ['unit', unitId, 'reservations', dateKey], queryFn: () => listRestaurantReservations(unitId, { date }) })
  const waitlist = useQuery({ queryKey: ['unit', unitId, 'waitlist'], queryFn: () => listWaitlist(unitId) })

  const goTo = (next: Date) =>
    setParams(
      (previous) => {
        const search = new URLSearchParams(previous)
        if (isSameDay(next, today)) search.delete('date')
        else search.set('date', format(next, DATE_PARAM))
        search.delete('record')
        return search
      },
      { replace: true },
    )

  // The days on offer: two weeks back, and ahead as far as a table can be booked. A day reached with the arrows joins them.
  const offered = daysBetween(addDays(today, -14), setup.data?.bookableUntil ?? addDays(today, 60))
  const dayOptions = offered.some((day) => isSameDay(day, date)) ? offered : [...offered, date].sort((a, b) => a.getTime() - b.getTime())

  const rows = book.data ?? []
  const kept = rows.filter((entry) => entry.status !== 'cancelled')
  const noShows = kept.filter((entry) => entry.status === 'no-show')
  const unplaced = kept.filter((entry) => !entry.tableId && (entry.status === 'booked' || entry.status === 'confirmed'))
  const services = setup.data?.services ?? []
  // The service that is on now, or the next one; on another day the first with a booking.
  const fallback = isToday ? (services.find((service) => hourOf(now) < service.to) ?? services[services.length - 1]) : (services.find((service) => kept.some((entry) => entry.serviceId === service.id)) ?? services[0])
  const service = services.find((entry) => entry.id === serviceId) ?? fallback
  const kpi = { status: statusOf(book), error: loadError('The reservations', book) }
  const dayWords = isToday ? 'today' : `on ${formatDate(date)}`

  return (
    <div data-slot="restaurant-reservations" className="space-y-6">
      <PageHeader
        title={labelOf('reservations', 'Reservations')}
        context={`${unitName} · ${format(date, 'EEEE')} ${formatDate(date)}`}
        primaryAction={
          canCreate ? (
            <Button onClick={() => setDraft({ open: true })} className="max-md:h-11">
              <Plus aria-hidden />
              New reservation
            </Button>
          ) : undefined
        }
      />

      <div className="flex flex-wrap items-center gap-2" role="group" aria-label="Day shown">
        <Button variant="outline" size="icon" aria-label="Previous day" onClick={() => goTo(addDays(date, -1))} className="max-md:size-11">
          <ChevronLeft aria-hidden />
        </Button>
        {/* A list of days, not a native date field: that one follows the browser's locale and may put the month first. */}
        <Select value={dateKey} onValueChange={(value) => goTo(parse(value, DATE_PARAM, today))}>
          <SelectTrigger aria-label="Day" className="w-44 max-md:h-11">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {dayOptions.map((day) => (
              <SelectItem key={day.getTime()} value={format(day, DATE_PARAM)}>
                {dayLabel(day)}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        <Button variant="outline" size="icon" aria-label="Next day" onClick={() => goTo(addDays(date, 1))} className="max-md:size-11">
          <ChevronRight aria-hidden />
        </Button>
        {isToday ? (
          <StatusChip tone="accent" label="Today" />
        ) : (
          <Button variant="ghost" onClick={() => goTo(today)} className="max-md:h-11">
            Back to today
          </Button>
        )}
      </div>

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <KpiCard
          label="Reservations"
          value={book.data ? formatNumber(kept.length) : undefined}
          {...kpi}
          definition={define(`Reservations ${dayWords} that are not cancelled.`, SOURCE, now, 'Every booking channel: phone, website, hotel and partners.')}
          footer={book.data && rows.length > kept.length ? <p className="text-sm text-muted-foreground">{`${rows.length - kept.length} cancelled`}</p> : undefined}
        />
        <KpiCard
          label="Covers booked"
          value={book.data ? formatNumber(kept.reduce((total, entry) => total + entry.partySize, 0)) : undefined}
          {...kpi}
          definition={define(`Guests of the reservations ${dayWords} that are not cancelled.`, SOURCE, now, 'Walk-ins are not in this figure: they are counted when they are seated.')}
          footer={
            book.data && services.length > 0 ? (
              <p className="text-sm text-muted-foreground">{services.map((entry) => `${entry.name} ${kept.filter((reservation) => reservation.serviceId === entry.id).reduce((total, reservation) => total + reservation.partySize, 0)}`).join(' · ')}</p>
            ) : undefined
          }
        />
        <KpiCard
          label="No-shows"
          value={book.data && date <= today ? formatNumber(noShows.length) : undefined}
          {...kpi}
          empty={{ title: 'Not known before the day' }}
          definition={define('Reservations whose party did not come and did not cancel. A reservation is marked as a no-show by hand, half an hour after its time at the earliest.', SOURCE, now, `Reservations ${dayWords}, cancellations left out.`)}
        />
        <KpiCard
          label="Without a table"
          value={book.data ? formatNumber(unplaced.length) : undefined}
          {...kpi}
          definition={define('Reservations still expected that hold no table: none that fits the party was free when the booking was taken.', SOURCE, now, `Reservations ${dayWords} that are confirmed or waiting for confirmation.`)}
          footer={unplaced.length > 0 ? <StatusChip size="sm" tone="warn" label="Seat them on the floor plan" /> : undefined}
        />
      </div>

      <ModuleTabs
        label="Reservation views"
        tabs={[
          {
            id: 'day',
            label: 'Day',
            content: (
              <DayBook
                date={date}
                setup={setup}
                book={book}
                service={service}
                onService={setService}
                selected={recordId}
                onOpen={setRecord}
                onSlot={canCreate ? (at) => setDraft({ open: true, at }) : undefined}
              />
            ),
          },
          { id: 'waitlist', label: 'Waitlist', count: (waitlist.data ?? []).filter((entry) => entry.status === 'waiting').length, content: <Waitlist waitlist={waitlist} /> },
          { id: 'analytics', label: 'Analytics', content: <ReservationAnalytics /> },
        ]}
      />

      <ReservationDrawer reservation={rows.find((entry) => entry.id === recordId)} open={recordId !== null} loading={book.isPending} isToday={isToday} onClose={() => setRecord(null)} />
      {canCreate && setup.data ? (
        <NewReservation
          key={`${dateKey}:${draft.at?.getTime() ?? 'any'}`}
          open={draft.open}
          setup={setup.data}
          date={date < today ? today : date}
          at={draft.at}
          onOpenChange={(open) => setDraft((current) => ({ ...current, open }))}
          onCreated={(reservation) => goTo(startOfDay(reservation.at))}
        />
      ) : null}
    </div>
  )
}

type Query<Data> = { data?: Data; isPending: boolean; isError: boolean; refetch: () => unknown }

function DayBook({
  date,
  setup,
  book,
  service,
  onService,
  selected,
  onOpen,
  onSlot,
}: {
  date: Date
  setup: Query<RestaurantSetupView>
  book: Query<RestaurantReservationView[]>
  service: ServicePeriodView | undefined
  onService: (id: string) => void
  selected: string | null
  onOpen: (id: string) => void
  onSlot?: (at: Date) => void
}) {
  const { sees } = useUnit()
  const now = demoNow()
  const rows = book.data ?? []
  const services = setup.data?.services ?? []
  const start = service ? atClock(date, Math.floor(service.from * 2) / 2) : date
  // The grid runs an hour and a half past the last seating, so the last parties are shown in full.
  const columns = service ? Math.ceil((service.to - Math.floor(service.from * 2) / 2) * 2) + 3 : 0
  const placed = rows.filter((entry) => entry.tableId && entry.status !== 'cancelled' && entry.serviceId === service?.id)
  const contact = sees('guest-personal')

  const tableColumns: DataTableColumn<RestaurantReservationView>[] = [
    { id: 'time', header: 'Time', sortValue: (entry) => entry.at, cell: (entry) => formatTime(entry.at) },
    {
      id: 'guest',
      header: 'Guest',
      sortValue: (entry) => entry.guestName,
      cell: (entry) => (
        <span className="block min-w-0">
          <span className="block truncate font-medium text-foreground">{entry.guestName}</span>
          <span className="block truncate text-sm text-muted-foreground">{[entry.code, entry.notes].filter(Boolean).join(' · ')}</span>
        </span>
      ),
    },
    { id: 'party', header: 'Party', align: 'right', sortValue: (entry) => entry.partySize, cell: (entry) => entry.partySize },
    { id: 'table', header: 'Table', hideOnPhone: true, sortValue: (entry) => entry.tableLabel ?? 'zz', cell: (entry) => entry.tableLabel ?? <span className="text-muted-foreground">None held</span> },
    { id: 'service', header: 'Service', hideOnPhone: true, sortValue: (entry) => entry.serviceName, cell: (entry) => entry.serviceName },
    { id: 'source', header: 'Source', hideOnPhone: true, sortValue: (entry) => SOURCE_LABEL[entry.source], cell: (entry) => SOURCE_LABEL[entry.source] },
    { id: 'status', header: 'Status', sortValue: (entry) => RESERVATION_PATH.indexOf(entry.status), cell: (entry) => <StatusChip tone={RESERVATION_STATUS[entry.status].tone} label={RESERVATION_STATUS[entry.status].label} /> },
  ]

  return (
    <div className="space-y-4">
      {services.length > 1 ? (
        <Tabs value={service?.id} onValueChange={onService}>
          <TabsList aria-label="Service period" className="max-w-full justify-start overflow-x-auto">
            {services.map((entry) => (
              <TabsTrigger key={entry.id} value={entry.id} className="flex-none px-3">
                {`${entry.name} ${clockOf(entry.from)} to ${clockOf(entry.to)}`}
              </TabsTrigger>
            ))}
          </TabsList>
        </Tabs>
      ) : null}

      <SchedulerGrid
        label={`Reservations of ${formatDate(date)}${service ? `, ${service.name.toLowerCase()}` : ''}: tables by time`}
        resourceHeader="Table"
        resources={(setup.data?.tables ?? []).map((table) => ({ id: table.id, label: table.label, sublabel: countOf(table.seats, 'seat'), group: table.areaName }))}
        items={placed.map((entry) => ({
          id: entry.id,
          resourceId: entry.tableId ?? '',
          start: entry.at,
          end: addMinutes(entry.at, entry.durationMin),
          label: `${entry.guestName} · ${entry.partySize}`,
          statusLabel: RESERVATION_STATUS[entry.status].label,
          tone: RESERVATION_STATUS[entry.status].tone,
        }))}
        start={start}
        columns={columns}
        step="half-hour"
        now={isSameDay(date, now) ? now : undefined}
        legend={RESERVATION_STATUSES.filter((entry) => entry.id !== 'cancelled').map((entry) => ({ label: entry.label, tone: entry.tone }))}
        selectedItemId={selected ?? undefined}
        onItemSelect={(item) => onOpen(item.id)}
        onSlotSelect={onSlot ? (slot) => onSlot(slot.start) : undefined}
        status={statusOfAll(setup, book)}
        error={loadError('The reservation book', setup, book)}
        empty={{ title: 'No tables are laid out', description: 'The book appears once the areas and tables of the restaurant are set up.' }}
      />

      <DataTable
        label="Reservations of the day"
        rows={rows}
        columns={tableColumns}
        getRowId={(entry) => entry.id}
        searchText={(entry) => `${entry.guestName} ${entry.code} ${entry.tableLabel ?? ''} ${contact ? entry.phone : ''} ${entry.notes ?? ''}`}
        searchPlaceholder="Search reservations"
        filters={[
          { id: 'status', label: 'Status', options: RESERVATION_STATUSES.map((entry) => ({ value: entry.id, label: entry.label })), matches: (entry, value) => entry.status === value },
          { id: 'service', label: 'Service', options: services.map((entry) => ({ value: entry.id, label: entry.name })), matches: (entry, value) => entry.serviceId === value },
          { id: 'source', label: 'Source', options: Object.entries(SOURCE_LABEL).map(([value, label]) => ({ value, label })), matches: (entry, value) => entry.source === value },
        ]}
        pageSize={12}
        onRowClick={(entry) => onOpen(entry.id)}
        selectedRowId={selected ?? undefined}
        status={statusOf(book)}
        error={loadError('The reservations', book)}
        empty={{ title: 'No reservations on this day', description: 'A reservation appears here as soon as it is taken, with the table held for it.' }}
      />
    </div>
  )
}

function ReservationDrawer({ reservation, open, loading, isToday, onClose }: { reservation: RestaurantReservationView | undefined; open: boolean; loading: boolean; isToday: boolean; onClose: () => void }) {
  const { may, sees, linkTo, userName } = useUnit()
  const navigate = useNavigate()
  const now = demoNow()
  const floor = reservation ? linkTo('floor', { seat: reservation.id }) : null
  const profile = reservation?.personId ? linkTo('guests', { record: reservation.personId }) : null
  const status = reservation ? RESERVATION_STATUS[reservation.status] : undefined

  const allowed = (transition: FlowTransition) => {
    if (!reservation || !may('edit', 'reservations')) return false
    // A party is seated on the floor plan, on the day; a no-show is only known once the time has passed.
    if (transition.to === 'seated') return isToday && floor !== null
    if (transition.to === 'no-show') return reservation.at <= now
    return true
  }
  const move = async (transition: FlowTransition) => {
    if (!reservation) return
    if (transition.to === 'seated') {
      if (floor) await navigate(floor)
      return
    }
    try {
      const moved = await setReservationStatus(reservation.id, transition.to as RestaurantReservationView['status'], { by: userName })
      toast.success(`${moved.guestName}: ${RESERVATION_STATUS[moved.status].label.toLowerCase()}`)
    } catch (error) {
      toast.error(actionMessage(error))
    }
  }

  return (
    <RecordDrawer
      open={open}
      onOpenChange={(next) => (next ? undefined : onClose())}
      title={reservation?.guestName ?? 'Reservation'}
      subtitle={reservation ? `${reservation.code} · ${formatDateTime(reservation.at)}` : undefined}
      chip={status ? <StatusChip tone={status.tone} label={status.label} /> : undefined}
      status={loading ? 'loading' : reservation ? 'ready' : 'empty'}
      empty={{ title: 'Reservation not found', description: 'It may be on another day, or the demo data was reset.' }}
      summary={
        reservation ? (
          <div className="space-y-4">
            <SummaryFacts
              facts={[
                { label: 'Party', value: countOf(reservation.partySize, 'guest') },
                { label: 'Service', value: reservation.serviceName },
                { label: 'Table', value: reservation.tableLabel ?? 'None held' },
                { label: 'Booked for', value: `${reservation.durationMin} min` },
                { label: 'Source', value: SOURCE_LABEL[reservation.source] },
                { label: 'Taken', value: formatDateTime(reservation.createdAt) },
                ...(sees('guest-personal') ? [{ label: 'Phone', value: reservation.phone || 'Not given' }] : []),
              ]}
            />
            {reservation.notes ? <p className="text-base text-foreground">{reservation.notes}</p> : null}
            {profile ? (
              <Link to={profile} className="inline-block text-sm font-medium text-primary hover:underline">
                Open the guest profile
              </Link>
            ) : null}
            <ReservationStatusFlow
              statuses={RESERVATION_STATUSES}
              transitions={RESERVATION_TRANSITIONS}
              currentId={reservation.status}
              path={RESERVATION_PATH}
              history={reservation.history.map((event, index) => ({ id: `${reservation.id}:${index}`, statusId: event.status, at: event.at, by: event.by, note: event.note }))}
              onTransition={move}
              canTransition={allowed}
            />
          </div>
        ) : undefined
      }
    />
  )
}

const reservationSchema = z.object({
  guestName: z.string().trim().min(2, 'Enter the name of the guest.').max(60, 'Keep it under 60 characters.'),
  phone: z.string().trim().max(30, 'Keep it under 30 characters.'),
  partySize: wholeNumber(1, 20, 'Enter the number of guests, between 1 and 20.'),
  date: z.string().min(1, 'Choose a day.'),
  time: z.string().min(1, 'Choose a time.'),
  source: z.enum(BOOKING_SOURCES),
  notes: z.string().trim().max(120, 'Keep it under 120 characters.'),
})
type ReservationValues = z.infer<typeof reservationSchema>

function NewReservation({ open, setup, date, at, onOpenChange, onCreated }: { open: boolean; setup: RestaurantSetupView; date: Date; at?: Date; onOpenChange: (open: boolean) => void; onCreated: (reservation: RestaurantReservationView) => void }) {
  const { unitId, userName } = useUnit()
  // Every quarter of an hour a party can be booked for: up to an hour before a service ends.
  const slots = setup.services.flatMap((service) => {
    const times: { value: string; label: string }[] = []
    for (let hour = service.from; hour <= service.to - 1; hour += 0.25) times.push({ value: clockOf(hour), label: `${clockOf(hour)} · ${service.name}` })
    return times
  })
  const wanted = at ? clockOf(Math.round(hourOf(at) * 4) / 4) : ''
  // Every day a table can be booked for, written day first.
  const days = daysBetween(setup.today, setup.bookableUntil).map((day) => ({ value: format(day, DATE_PARAM), label: dayLabel(day) }))
  const wantedDay = format(at ?? date, DATE_PARAM)
  const form = useForm<ReservationValues>({
    resolver: zodResolver(reservationSchema),
    defaultValues: {
      guestName: '',
      phone: '',
      partySize: '2',
      date: days.some((day) => day.value === wantedDay) ? wantedDay : (days[0]?.value ?? wantedDay),
      time: slots.some((slot) => slot.value === wanted) ? wanted : '',
      source: 'phone',
      notes: '',
    },
  })
  const errors = form.formState.errors
  const [time, source, day] = useWatch({ control: form.control, name: ['time', 'source', 'date'] })

  return (
    <FormDialog
      open={open}
      onOpenChange={onOpenChange}
      title="New reservation"
      description="The reservation is confirmed and the smallest free table that fits the party is held for it. No deposit is taken."
      submitLabel="Confirm reservation"
      form={form}
      onSubmit={async (values) => {
        const [hours, minutes] = values.time.split(':').map(Number)
        const day = parse(values.date, DATE_PARAM, date)
        const reservation = await createRestaurantReservation({
          unitId,
          guestName: values.guestName,
          phone: values.phone,
          partySize: toNumber(values.partySize),
          at: new Date(day.getFullYear(), day.getMonth(), day.getDate(), hours, minutes),
          notes: values.notes,
          source: values.source,
          by: userName,
        })
        toast.success(`Reservation ${reservation.code} confirmed${reservation.tableLabel ? `, table ${reservation.tableLabel} held` : '; no table that fits is free at that time'}`)
        onCreated(reservation)
      }}
    >
      <Field label="Guest name" error={errors.guestName?.message}>
        {(control) => <Input {...control} autoComplete="off" className="max-md:h-11" {...form.register('guestName')} />}
      </Field>
      <Field label="Phone" error={errors.phone?.message} hint="Optional.">
        {(control) => <Input {...control} type="tel" autoComplete="off" className="max-md:h-11" {...form.register('phone')} />}
      </Field>
      <div className="grid grid-cols-2 gap-3">
        <Field label="Guests" error={errors.partySize?.message}>
          {(control) => <Input {...control} inputMode="numeric" className="max-md:h-11" {...form.register('partySize')} />}
        </Field>
        <SelectField label="Day" value={day} onChange={(value) => form.setValue('date', value, { shouldValidate: form.formState.isSubmitted })} options={days} error={errors.date?.message} />
      </div>
      <SelectField label="Time" value={time} onChange={(value) => form.setValue('time', value, { shouldValidate: form.formState.isSubmitted })} options={slots} error={errors.time?.message} />
      <SelectField label="Booked by" value={source} onChange={(value) => form.setValue('source', value as ReservationValues['source'])} options={BOOKING_SOURCES.map((value) => ({ value, label: SOURCE_LABEL[value] }))} />
      <Field label="Notes" error={errors.notes?.message} hint="An occasion, a seating wish. Optional.">
        {(control) => <Input {...control} autoComplete="off" className="max-md:h-11" {...form.register('notes')} />}
      </Field>
    </FormDialog>
  )
}
