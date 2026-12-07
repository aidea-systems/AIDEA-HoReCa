import { zodResolver } from '@hookform/resolvers/zod'
import { useMutation, useQuery } from '@tanstack/react-query'
import { addDays, format, parse, startOfDay } from 'date-fns'
import { LoaderCircle } from 'lucide-react'
import { useState } from 'react'
import { useForm, useWatch } from 'react-hook-form'
import { Link } from 'react-router'
import { toast } from 'sonner'
import { z } from 'zod'

import { demoNow, formatDate, formatMoney } from '@/core/format'
import { Button } from '@/design/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/design/ui/dialog'
import { Input } from '@/design/ui/input'
import { Label } from '@/design/ui/label'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/design/ui/select'
import { Textarea } from '@/design/ui/textarea'
import {
  checkInGuest,
  checkOutGuest,
  createHotelReservation,
  getGuestBill,
  getHotelBookingOptions,
  getHotelReservation,
  listRoomChoices,
  recordBillPayment,
  type GuestBillView,
  type HotelBookingOptionsView,
  type HotelReservationView,
  type PaymentMethod,
  type RoomChoiceView,
} from '@/data/repositories'
import { Facts, Field, FormDialog, SelectField, actionMessage, countOf, toNumber, useUnit, wholeNumber } from '@/modules/shared'

import { DATE_PARAM, PAYMENT_METHOD, PAYMENT_NOTE, ROOM_STATUS, dayLabel, dayOptions, guestsOf } from '../lib/labels'

/* ---------- Check in ---------- */

const checkInSchema = z.object({
  roomId: z.string().min(1, 'Choose a room that is ready.'),
  note: z.string().trim().max(200, 'Keep the note under 200 characters.'),
})
type CheckInValues = z.infer<typeof checkInSchema>

/** Check in (spec 8.4): confirm the details, assign a room that is ready, add a note. */
export function CheckInDialog({ reservationId, onClose }: { reservationId: string | null; onClose: () => void }) {
  const reservation = useQuery({ queryKey: ['hotel-reservation', reservationId], queryFn: () => getHotelReservation(reservationId ?? ''), enabled: reservationId !== null, retry: false })
  const choices = useQuery({ queryKey: ['hotel-reservation', reservationId, 'room-choices'], queryFn: () => listRoomChoices(reservationId ?? ''), enabled: reservationId !== null, retry: false })
  if (reservationId === null) return null
  if (reservation.isError || choices.isError) return <NotFoundDialog what="reservation" onClose={onClose} />
  if (!reservation.data || !choices.data) return null
  return <CheckInForm key={reservationId} reservation={reservation.data} choices={choices.data} onClose={onClose} />
}

function CheckInForm({ reservation, choices, onClose }: { reservation: HotelReservationView; choices: RoomChoiceView[]; onClose: () => void }) {
  const { userName } = useUnit()
  const ready = choices.filter((room) => room.ready)
  const held = choices.find((room) => room.held)
  const form = useForm<CheckInValues>({ resolver: zodResolver(checkInSchema), defaultValues: { roomId: (held?.ready ? held.id : ready[0]?.id) ?? '', note: '' } })
  const roomId = useWatch({ control: form.control, name: 'roomId' })
  const hint =
    ready.length === 0
      ? `No ${reservation.roomTypeName} is ready yet. Housekeeping has to finish one first.`
      : held && !held.ready
        ? `Room ${held.number} was held for this guest but is ${ROOM_STATUS[held.status].label.toLowerCase()}. Another room that is ready is offered.`
        : undefined
  return (
    <FormDialog
      open
      onOpenChange={(next) => (next ? undefined : onClose())}
      title={`Check in ${reservation.guestName}`}
      description="The reservation becomes in-house and the room occupied."
      submitLabel="Check in"
      form={form}
      onSubmit={async (values) => {
        const done = await checkInGuest(reservation.id, { by: userName, roomId: values.roomId, note: values.note })
        toast.success(`${done.guestName} checked in to room ${done.roomNumber ?? ''}`)
      }}
    >
      <Facts
        facts={[
          { label: 'Reservation', value: reservation.code },
          { label: 'Guests', value: guestsOf(reservation) },
          { label: 'Stay', value: `${formatDate(reservation.arrival)} to ${formatDate(reservation.departure)} · ${countOf(reservation.nights, 'night')}` },
          { label: 'Room type', value: reservation.roomTypeName },
          { label: 'Rate', value: `${reservation.ratePlanName} · ${formatMoney(reservation.rate)} a night` },
          ...(reservation.requests ? [{ label: 'Requests', value: reservation.requests }] : []),
        ]}
      />
      <SelectField
        label="Room"
        value={roomId}
        onChange={(value) => form.setValue('roomId', value, { shouldValidate: form.formState.isSubmitted })}
        options={ready.map((room) => ({ value: room.id, label: `Room ${room.number} · floor ${room.floor} · ${ROOM_STATUS[room.status].label.toLowerCase()}${room.held ? ' · held for this guest' : ''}` }))}
        error={form.formState.errors.roomId?.message}
        hint={hint}
        placeholder="No room is ready"
      />
      <Field label="Notes" error={form.formState.errors.note?.message} hint="Optional. Kept with the stay: a late check-out agreed, an extra key.">
        {(control) => <Textarea {...control} rows={2} {...form.register('note')} />}
      </Field>
    </FormDialog>
  )
}

function NotFoundDialog({ what, onClose }: { what: string; onClose: () => void }) {
  return (
    <Dialog open onOpenChange={(next) => (next ? undefined : onClose())}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>{`The ${what} was not found`}</DialogTitle>
          <DialogDescription>It may belong to another property, or the demo data was reset.</DialogDescription>
        </DialogHeader>
        <DialogFooter>
          <Button onClick={onClose} className="max-md:h-11">
            Close
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

/* ---------- Check out ---------- */

/** Check out (spec 8.4): review the bill, record the payment, close the stay. Housekeeping gets the room. */
export function CheckOutDialog({ reservationId, onClose }: { reservationId: string | null; onClose: () => void }) {
  const bill = useQuery({ queryKey: ['guest-bill', reservationId], queryFn: () => getGuestBill(reservationId ?? ''), enabled: reservationId !== null, retry: false })
  if (reservationId === null) return null
  if (bill.isError) return <NotFoundDialog what="reservation" onClose={onClose} />
  if (!bill.data) return null
  return <CheckOutReview key={reservationId} bill={bill.data} onClose={onClose} />
}

function CheckOutReview({ bill, onClose }: { bill: GuestBillView; onClose: () => void }) {
  const { userName, linkTo } = useUnit()
  const reservation = bill.reservation
  const open = bill.balance > 0.004
  const [method, setMethod] = useState<PaymentMethod>('card')
  // Follows the balance until something else is typed.
  const [typed, setTyped] = useState<string | null>(null)
  const amount = typed ?? bill.balance.toFixed(2)
  const value = toNumber(amount)
  const valid = Number.isFinite(value) && value > 0
  const billHref = linkTo(`reservations/${reservation.id}/bill`)

  const pay = useMutation({
    mutationFn: () => recordBillPayment(reservation.id, { method, amount: value, by: userName }),
    onSuccess: () => {
      setTyped(null)
      toast.success(`Payment of ${formatMoney(value)} recorded on the bill`)
    },
    onError: (error) => toast.error(actionMessage(error)),
  })
  const leave = useMutation({
    mutationFn: () => checkOutGuest(reservation.id, { by: userName }),
    onSuccess: (done) => {
      toast.success(`${done.reservation.guestName} checked out. Room ${done.reservation.roomNumber ?? ''} is dirty and on the housekeeping list.`)
      onClose()
    },
    onError: (error) => toast.error(actionMessage(error)),
  })
  const busy = pay.isPending || leave.isPending

  return (
    <Dialog open onOpenChange={(next) => (next || busy ? undefined : onClose())}>
      <DialogContent data-slot="check-out" className="max-h-[calc(100dvh-2rem)] overflow-y-auto sm:max-w-md">
        <DialogHeader>
          <DialogTitle>{`Check out ${reservation.guestName}`}</DialogTitle>
          <DialogDescription>Review the bill, record the payment and close the stay. The room goes to housekeeping.</DialogDescription>
        </DialogHeader>

        <div className="grid gap-4">
          <Facts
            facts={[
              { label: 'Room', value: reservation.roomNumber ? `${reservation.roomNumber} · ${reservation.roomTypeName}` : reservation.roomTypeName },
              { label: 'Stay', value: `${formatDate(reservation.arrival)} to ${formatDate(reservation.departure)} · ${countOf(reservation.nights, 'night')}` },
            ]}
          />
          <ul className="divide-y divide-border rounded-md border border-border">
            {bill.byDepartment.map((row) => (
              <li key={row.department} className="flex items-center justify-between gap-3 px-3 py-2 text-base">
                <span className="text-foreground">{row.department}</span>
                <span className="text-foreground">{formatMoney(row.amount)}</span>
              </li>
            ))}
            <li className="flex items-center justify-between gap-3 px-3 py-2 text-base">
              <span className="text-muted-foreground">Paid</span>
              <span className="text-muted-foreground">{formatMoney(-bill.paid)}</span>
            </li>
            <li className="flex items-center justify-between gap-3 px-3 py-2 text-base font-semibold">
              <span className="text-foreground">Balance</span>
              <span data-slot="bill-balance" className="text-foreground">
                {formatMoney(bill.balance)}
              </span>
            </li>
          </ul>

          {open ? (
            <div className="grid gap-3">
              <div className="grid grid-cols-2 gap-3">
                <div className="grid gap-1.5">
                  <Label htmlFor="checkout-method">Paid by</Label>
                  <Select value={method} onValueChange={(next) => setMethod(next as PaymentMethod)}>
                    <SelectTrigger id="checkout-method" className="w-full max-md:h-11">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {(Object.keys(PAYMENT_METHOD) as PaymentMethod[]).map((entry) => (
                        <SelectItem key={entry} value={entry}>
                          {PAYMENT_METHOD[entry]}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
                <div className="grid gap-1.5">
                  <Label htmlFor="checkout-amount">Amount, EUR</Label>
                  <Input id="checkout-amount" inputMode="decimal" value={amount} onChange={(event) => setTyped(event.target.value)} aria-invalid={valid ? undefined : true} className="max-md:h-11" />
                </div>
              </div>
              <p className="text-sm text-muted-foreground">{PAYMENT_NOTE}</p>
            </div>
          ) : (
            <p className="text-sm text-muted-foreground">The bill is settled. Checking out sets the room to dirty and adds a departure clean for housekeeping.</p>
          )}
        </div>

        <DialogFooter>
          {billHref ? (
            <Button asChild variant="ghost" className="max-md:h-11 sm:mr-auto">
              <Link to={billHref}>Open the bill</Link>
            </Button>
          ) : null}
          <Button variant="outline" onClick={onClose} disabled={busy} className="max-md:h-11">
            Cancel
          </Button>
          {open ? (
            <Button onClick={() => pay.mutate()} disabled={busy || !valid} className="max-md:h-11">
              {pay.isPending ? <LoaderCircle className="animate-spin" aria-hidden /> : null}
              Record payment
            </Button>
          ) : (
            <Button onClick={() => leave.mutate()} disabled={busy} className="max-md:h-11">
              {leave.isPending ? <LoaderCircle className="animate-spin" aria-hidden /> : null}
              Check out
            </Button>
          )}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

/* ---------- New reservation and walk-in ---------- */

const reservationSchema = z.object({
  guestName: z.string().trim().min(2, 'Enter the name of the guest.').max(60, 'Keep it under 60 characters.'),
  email: z
    .string()
    .trim()
    .max(80, 'Keep it under 80 characters.')
    .refine((value) => value === '' || /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(value), 'Enter an email address, or leave it empty.'),
  adults: wholeNumber(1, 6, 'Enter the number of adults, between 1 and 6.'),
  children: wholeNumber(0, 4, 'Enter the number of children, between 0 and 4.'),
  arrival: z.string().min(1, 'Choose the day of arrival.'),
  nights: z.string().min(1, 'Choose the number of nights.'),
  roomTypeId: z.string().min(1, 'Choose a room type.'),
  ratePlanId: z.string().min(1, 'Choose a rate plan.'),
  channel: z.string().min(1, 'Choose where the booking came from.'),
  requests: z.string().trim().max(160, 'Keep it under 160 characters.'),
})
type ReservationValues = z.infer<typeof reservationSchema>

const WALK_IN = 'Walk-in'
/** How far ahead a room can be booked here: the sample data holds reservations for the next 60 days. */
const BOOKABLE_DAYS = 60

export interface NewReservationProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  /** A guest at the desk without a booking: arrives today, and is checked in next. */
  walkIn?: boolean
  /** The day and room type the booking chart was clicked on. */
  arrival?: Date
  roomTypeId?: string
  onCreated: (reservation: HotelReservationView) => void
}

/** New reservation (spec 8.4): dates, room type, rate plan, guest, requests. A room of the type is held. */
export function NewReservationDialog(props: NewReservationProps) {
  const { unitId } = useUnit()
  const options = useQuery({ queryKey: ['unit', unitId, 'booking-options'], queryFn: () => getHotelBookingOptions(unitId), enabled: props.open })
  if (!props.open || !options.data) return null
  return <NewReservationForm key={`${props.walkIn ? 'walk-in' : 'booking'}:${props.arrival?.getTime() ?? ''}:${props.roomTypeId ?? ''}`} {...props} options={options.data} />
}

function NewReservationForm({ open, onOpenChange, walkIn, arrival, roomTypeId, onCreated, options }: NewReservationProps & { options: HotelBookingOptionsView }) {
  const { unitId, userName } = useUnit()
  const today = startOfDay(demoNow())
  const days = dayOptions(today, BOOKABLE_DAYS)
  const wanted = format(arrival && arrival >= today ? arrival : today, DATE_PARAM)
  const form = useForm<ReservationValues>({
    resolver: zodResolver(reservationSchema),
    defaultValues: {
      guestName: '',
      email: '',
      adults: '2',
      children: '0',
      arrival: days.some((day) => day.value === wanted) ? wanted : days[0].value,
      nights: walkIn ? '1' : '2',
      roomTypeId: roomTypeId ?? options.roomTypes[0]?.id ?? '',
      ratePlanId: options.ratePlans[0]?.id ?? '',
      channel: walkIn ? WALK_IN : (options.channels.find((channel) => channel !== WALK_IN) ?? ''),
      requests: '',
    },
  })
  const errors = form.formState.errors
  const [day, nights, type, plan, channel] = useWatch({ control: form.control, name: ['arrival', 'nights', 'roomTypeId', 'ratePlanId', 'channel'] })
  const chosenType = options.roomTypes.find((entry) => entry.id === type)
  const chosenPlan = options.ratePlans.find((entry) => entry.id === plan)
  const rate = chosenType && chosenPlan ? Math.round(chosenType.rate * (1 + chosenPlan.adjustPct / 100) * 100) / 100 : null
  const from = parse(day, DATE_PARAM, today)
  const until = addDays(from, Number(nights) || 1)
  const set = (name: keyof ReservationValues) => (value: string) => form.setValue(name, value, { shouldValidate: form.formState.isSubmitted })

  return (
    <FormDialog
      open={open}
      onOpenChange={onOpenChange}
      title={walkIn ? 'Walk-in' : 'New reservation'}
      description={walkIn ? 'The guest is booked from tonight and a room of the type is held. Check-in follows.' : 'The reservation is confirmed and a room of the type is held for it. No deposit is taken.'}
      submitLabel={walkIn ? 'Book and check in' : 'Confirm reservation'}
      form={form}
      onSubmit={async (values) => {
        const first = parse(values.arrival, DATE_PARAM, today)
        const reservation = await createHotelReservation({
          unitId,
          guestName: values.guestName,
          email: values.email || undefined,
          adults: toNumber(values.adults),
          children: toNumber(values.children),
          roomTypeId: values.roomTypeId,
          arrival: first,
          departure: addDays(first, Number(values.nights)),
          ratePlanId: values.ratePlanId,
          channel: values.channel,
          requests: values.requests,
          by: userName,
        })
        toast.success(`Reservation ${reservation.code} confirmed${reservation.roomNumber ? `, room ${reservation.roomNumber} held` : ''}`)
        onCreated(reservation)
      }}
    >
      <Field label="Guest name" error={errors.guestName?.message}>
        {(control) => <Input {...control} autoComplete="off" className="max-md:h-11" {...form.register('guestName')} />}
      </Field>
      <Field label="Email" error={errors.email?.message} hint="Optional.">
        {(control) => <Input {...control} type="email" autoComplete="off" className="max-md:h-11" {...form.register('email')} />}
      </Field>
      <div className="grid grid-cols-2 gap-3">
        <Field label="Adults" error={errors.adults?.message}>
          {(control) => <Input {...control} inputMode="numeric" className="max-md:h-11" {...form.register('adults')} />}
        </Field>
        <Field label="Children" error={errors.children?.message}>
          {(control) => <Input {...control} inputMode="numeric" className="max-md:h-11" {...form.register('children')} />}
        </Field>
      </div>
      <div className="grid grid-cols-2 gap-3">
        {walkIn ? (
          <Facts facts={[{ label: 'Arrival', value: `Today, ${dayLabel(today)}` }]} />
        ) : (
          <SelectField label="Arrival" value={day} onChange={set('arrival')} options={days} error={errors.arrival?.message} />
        )}
        <SelectField label="Nights" value={nights} onChange={set('nights')} options={Array.from({ length: 14 }, (_, index) => ({ value: String(index + 1), label: countOf(index + 1, 'night') }))} error={errors.nights?.message} />
      </div>
      <SelectField
        label="Room type"
        value={type}
        onChange={set('roomTypeId')}
        options={options.roomTypes.map((entry) => ({ value: entry.id, label: `${entry.name} · sleeps ${entry.capacity} · ${formatMoney(entry.rate)}` }))}
        error={errors.roomTypeId?.message}
      />
      <SelectField
        label="Rate plan"
        value={plan}
        onChange={set('ratePlanId')}
        options={options.ratePlans.map((entry) => ({ value: entry.id, label: entry.adjustPct === 0 ? entry.name : `${entry.name} · ${entry.adjustPct > 0 ? '+' : ''}${entry.adjustPct}%` }))}
        error={errors.ratePlanId?.message}
        hint={chosenPlan && rate !== null ? `${chosenPlan.includes}. ${formatMoney(rate)} a night, ${formatMoney(rate * (Number(nights) || 1))} for the stay. Departure ${dayLabel(until)}.` : undefined}
      />
      {walkIn ? null : <SelectField label="Booked through" value={channel} onChange={set('channel')} options={options.channels.filter((entry) => entry !== WALK_IN).map((entry) => ({ value: entry, label: entry }))} error={errors.channel?.message} />}
      <Field label="Requests" error={errors.requests?.message} hint="A quiet room, a cot, a late arrival. Optional.">
        {(control) => <Input {...control} autoComplete="off" className="max-md:h-11" {...form.register('requests')} />}
      </Field>
    </FormDialog>
  )
}
