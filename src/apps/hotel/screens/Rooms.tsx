import { zodResolver } from '@hookform/resolvers/zod'
import { useMutation, useQuery } from '@tanstack/react-query'
import { Ban, Wrench } from 'lucide-react'
import { useState } from 'react'
import { useForm } from 'react-hook-form'
import { Link } from 'react-router'
import { toast } from 'sonner'
import { z } from 'zod'

import { demoNow, formatDate, formatDateTime, formatDayMonth, formatNumber } from '@/core/format'
import { EmptyState, KpiCard, PageHeader, RecordDrawer, StatusChip, SummaryFacts } from '@/design/patterns'
import { Button } from '@/design/ui/button'
import { Label } from '@/design/ui/label'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/design/ui/select'
import { Textarea } from '@/design/ui/textarea'
import { getRoom, listRooms, returnRoomToService, setRoomOutOfOrder, type RoomDetailView, type RoomView } from '@/data/repositories'
import { Field, FormDialog, Panel, actionMessage, countOf, define, loadError, statusOf, useRecordParam, useUnit } from '@/modules/shared'

import { RESERVATION_STATUS, ROOM_STATUS, ROOM_STATUSES, TASK_TYPE } from '../lib/labels'

const SOURCE = 'Room status kept by housekeeping and the front desk'
const ALL = 'all'
const WORK_STATUS: Record<RoomDetailView['workOrders'][number]['status'], string> = { open: 'Open', 'in-progress': 'In progress', 'waiting-parts': 'Waiting for parts', done: 'Done' }

/**
 * Rooms (spec 8.4): every room by floor with its status, type and next arrival.
 * A room opens in a drawer with its maintenance and consumption history, and
 * can be taken out of order there.
 */
export function Rooms() {
  const { unitId, unitName, labelOf } = useUnit()
  const [recordId, setRecord] = useRecordParam()
  const [status, setStatus] = useState(ALL)
  const [type, setType] = useState(ALL)
  const rooms = useQuery({ queryKey: ['unit', unitId, 'rooms'], queryFn: () => listRooms(unitId) })
  const all = rooms.data ?? []
  const now = demoNow()
  const count = (wanted: RoomView['status']) => all.filter((room) => room.status === wanted).length
  const types = [...new Map(all.map((room) => [room.typeId, room.typeName])).entries()]
  const shown = all.filter((room) => (status === ALL || room.status === status) && (type === ALL || room.typeId === type))
  const floors = [...new Set(all.map((room) => room.floor))].sort((a, b) => a - b)
  const kpi = { status: statusOf(rooms), error: loadError('The rooms', rooms) }
  const total = `${countOf(all.length, 'room')} in the property.`

  return (
    <div data-slot="rooms" className="space-y-6">
      <PageHeader title={labelOf('rooms', 'Rooms')} context={unitName} />

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <KpiCard label="Ready for a guest" value={rooms.data ? formatNumber(count('clean') + count('inspected')) : undefined} {...kpi} definition={define('Rooms that are clean or inspected and have no guest in them.', SOURCE, now, total)} footer={rooms.data ? <p className="text-sm text-muted-foreground">{`${count('inspected')} inspected · ${count('clean')} clean, to inspect`}</p> : undefined} />
        <KpiCard label="Occupied" value={rooms.data ? formatNumber(count('occupied')) : undefined} {...kpi} definition={define('Rooms with a guest checked in.', SOURCE, now, total)} />
        <KpiCard label="To clean" value={rooms.data ? formatNumber(count('dirty')) : undefined} {...kpi} definition={define('Rooms a guest has left that have not been cleaned yet.', SOURCE, now, total)} footer={rooms.data ? <p className="text-sm text-muted-foreground">{`${all.filter((room) => room.status === 'dirty' && room.arrivingToday).length} of them with an arrival today`}</p> : undefined} />
        <KpiCard label="Out of order" value={rooms.data ? formatNumber(count('out-of-order')) : undefined} {...kpi} definition={define('Rooms that cannot be sold until a fault is repaired. They are not counted as available in occupancy.', SOURCE, now, total)} />
      </div>

      <Panel
        title="Rooms by floor"
        description={rooms.data ? `${countOf(shown.length, 'room')} shown` : undefined}
        status={statusOf(rooms) ?? (shown.length === 0 ? 'empty' : undefined)}
        empty={{ title: 'No room matches', description: 'Clear the filters to see every room.' }}
        error={loadError('The rooms', rooms)}
        aside={
          <div className="flex flex-wrap items-end gap-2">
            <div className="grid gap-1">
              <Label htmlFor="room-status" className="sr-only">
                Status
              </Label>
              <Select value={status} onValueChange={setStatus}>
                <SelectTrigger id="room-status" size="sm" className="min-w-36 max-md:h-11">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value={ALL}>Every status</SelectItem>
                  {ROOM_STATUSES.map((entry) => (
                    <SelectItem key={entry} value={entry}>
                      {ROOM_STATUS[entry].label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="grid gap-1">
              <Label htmlFor="room-type" className="sr-only">
                Room type
              </Label>
              <Select value={type} onValueChange={setType}>
                <SelectTrigger id="room-type" size="sm" className="min-w-40 max-md:h-11">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value={ALL}>Every room type</SelectItem>
                  {types.map(([id, name]) => (
                    <SelectItem key={id} value={id}>
                      {name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </div>
        }
      >
        <div className="space-y-5">
          {floors.map((floor) => {
            const onFloor = shown.filter((room) => room.floor === floor)
            if (onFloor.length === 0) return null
            return (
              <section key={floor} aria-label={`Floor ${floor}`} className="space-y-2">
                <h3 className="text-sm font-semibold text-muted-foreground">{`Floor ${floor} · ${countOf(onFloor.length, 'room')}`}</h3>
                <ul className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-4 2xl:grid-cols-6">
                  {onFloor.map((room) => (
                    <li key={room.id} className="min-w-0">
                      <RoomTile room={room} selected={room.id === recordId} onOpen={() => setRecord(room.id)} />
                    </li>
                  ))}
                </ul>
              </section>
            )
          })}
        </div>
      </Panel>

      <RoomDrawer roomId={recordId} onClose={() => setRecord(null)} />
    </div>
  )
}

function RoomTile({ room, selected, onOpen }: { room: RoomView; selected: boolean; onOpen: () => void }) {
  const status = ROOM_STATUS[room.status]
  const line = room.status === 'out-of-order' ? (room.outOfOrder?.reason ?? 'Cannot be sold') : room.guest ? `${room.guest.guestName} · until ${formatDayMonth(room.guest.departure)}` : room.nextArrival ? `Next arrival ${room.arrivingToday ? 'today' : formatDayMonth(room.nextArrival.arrival)}` : 'No arrival booked'
  return (
    <button
      type="button"
      onClick={onOpen}
      data-slot="room-tile"
      data-status={room.status}
      aria-label={`Room ${room.number}, ${room.typeName}, ${status.label}`}
      aria-current={selected ? 'true' : undefined}
      className={`flex h-full w-full min-w-0 flex-col items-start gap-1.5 rounded-md border bg-surface p-3 text-left hover:bg-surface-muted focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring ${selected ? 'border-primary' : 'border-border'}`}
    >
      <span className="flex w-full items-center justify-between gap-2">
        <span className="text-lg font-semibold text-foreground">{room.number}</span>
        <StatusChip tone={status.tone} label={status.label} size="sm" />
      </span>
      <span className="block w-full truncate text-sm text-muted-foreground">{room.typeName}</span>
      <span className="block w-full truncate text-sm text-foreground">{line}</span>
    </button>
  )
}

function RoomDrawer({ roomId, onClose }: { roomId: string | null; onClose: () => void }) {
  const { may, sees, linkTo } = useUnit()
  const [closing, setClosing] = useState(false)
  const query = useQuery({ queryKey: ['hotel-room', roomId], queryFn: () => getRoom(roomId ?? ''), enabled: roomId !== null, retry: false })
  const room = query.data
  const status = room ? ROOM_STATUS[room.status] : undefined
  const canEdit = may('edit', 'rooms')
  const names = sees('guest-personal')
  const report = room && may('create', 'maintenance') ? linkTo('maintenance', { report: 'new', room: room.id }) : null
  const back = useMutation({
    mutationFn: () => returnRoomToService(room?.id ?? ''),
    onSuccess: (done) => toast.success(`Room ${done.number} is back in service and on the housekeeping list`),
    onError: (error) => toast.error(actionMessage(error)),
  })

  return (
    <>
      <RecordDrawer
        open={roomId !== null}
        onOpenChange={(next) => (next ? undefined : onClose())}
        title={room ? `Room ${room.number}` : 'Room'}
        subtitle={room ? `${room.typeName} · floor ${room.floor}` : undefined}
        chip={status ? <StatusChip tone={status.tone} label={status.label} /> : undefined}
        status={roomId === null ? 'ready' : (statusOf(query) ?? 'ready')}
        error={{ title: 'Room not found', message: 'It may belong to another property, or the demo data was reset.' }}
        summary={
          room ? (
            <div className="space-y-4">
              {room.outOfOrder ? <StatusChip tone="bad" label={`Out of order since ${formatDate(room.outOfOrder.since)}`} /> : null}
              <SummaryFacts
                facts={[
                  { label: 'Status', value: `${status?.label ?? ''}: ${status?.hint.toLowerCase() ?? ''}` },
                  ...(room.outOfOrder ? [{ label: 'Reason', value: room.outOfOrder.reason }] : []),
                  { label: 'Guest now', value: room.guest ? `${names ? room.guest.guestName : 'A guest'}, until ${formatDate(room.guest.departure)}` : 'Nobody' },
                  { label: 'Next arrival', value: room.nextArrival ? `${names ? room.nextArrival.guestName : 'A guest'}, ${formatDate(room.nextArrival.arrival)}` : 'None booked' },
                ]}
              />
            </div>
          ) : undefined
        }
        tabs={
          room
            ? [
                { id: 'maintenance', label: 'Maintenance', content: <WorkOrders room={room} /> },
                { id: 'consumption', label: 'Consumption', content: <Cleans room={room} /> },
                { id: 'stays', label: 'Stays', content: <Stays room={room} names={names} /> },
              ]
            : undefined
        }
        actions={
          room && (canEdit || report) ? (
            <div className="flex flex-wrap gap-2">
              {canEdit && room.status === 'out-of-order' ? (
                <Button onClick={() => back.mutate()} disabled={back.isPending} className="max-md:h-11 max-md:flex-1">
                  Return to service
                </Button>
              ) : null}
              {canEdit && room.status !== 'out-of-order' && room.status !== 'occupied' ? (
                <Button variant="outline" onClick={() => setClosing(true)} className="max-md:h-11 max-md:flex-1">
                  <Ban aria-hidden />
                  Set out of order
                </Button>
              ) : null}
              {report ? (
                <Button asChild variant="outline" className="max-md:h-11 max-md:flex-1">
                  <Link to={report}>
                    <Wrench aria-hidden />
                    Report a fault
                  </Link>
                </Button>
              ) : null}
            </div>
          ) : undefined
        }
      />
      {room && canEdit ? <OutOfOrder key={room.id} room={room} open={closing} onOpenChange={setClosing} /> : null}
    </>
  )
}

function WorkOrders({ room }: { room: RoomDetailView }) {
  const { linkTo } = useUnit()
  if (room.workOrders.length === 0) return <EmptyState size="sm" title="No maintenance on record" description="Faults reported for this room appear here." />
  return (
    <ul className="divide-y divide-border">
      {room.workOrders.map((order) => {
        const href = linkTo('maintenance', { record: order.id })
        const body = (
          <>
            <span className="min-w-0">
              <span className="block truncate text-base font-medium text-foreground">{order.title}</span>
              <span className="block text-sm text-muted-foreground">{`${order.number} · reported ${formatDate(order.reportedAt)}`}</span>
            </span>
            <StatusChip tone={order.overdue ? 'bad' : order.status === 'done' ? 'good' : 'neutral'} label={order.overdue ? `Overdue since ${formatDayMonth(order.dueAt)}` : WORK_STATUS[order.status]} />
          </>
        )
        return (
          <li key={order.id}>
            {href ? (
              <Link to={href} className="flex items-center justify-between gap-3 py-2 hover:bg-surface-muted max-md:min-h-11">
                {body}
              </Link>
            ) : (
              <div className="flex items-center justify-between gap-3 py-2">{body}</div>
            )}
          </li>
        )
      })}
    </ul>
  )
}

/** The latest cleans of the room: what was used against what the standard of the room type allows. */
function Cleans({ room }: { room: RoomDetailView }) {
  if (room.cleans.length === 0) return <EmptyState size="sm" title="No cleans on record" description="A clean appears here once housekeeping has recorded its consumables." />
  return (
    <ul className="divide-y divide-border">
      {room.cleans.map((clean) => {
        const over = clean.items.filter((item) => item.used > item.standard)
        return (
          <li key={clean.id} className="space-y-1 py-2">
            <div className="flex items-center justify-between gap-3">
              <span className="min-w-0">
                <span className="block truncate text-base font-medium text-foreground">{`${TASK_TYPE[clean.type]} · ${formatDateTime(clean.date)}`}</span>
                <span className="block truncate text-sm text-muted-foreground">{clean.attendant ?? 'Not assigned'}</span>
              </span>
              <StatusChip tone={over.length > 0 ? 'warn' : 'good'} label={`${clean.used} used · standard ${clean.standard}`} />
            </div>
            {over.length > 0 ? <p className="text-sm text-muted-foreground">{`Above standard: ${over.map((item) => `${item.name.toLowerCase()} ${item.used} of ${item.standard}`).join(', ')}`}</p> : null}
          </li>
        )
      })}
    </ul>
  )
}

function Stays({ room, names }: { room: RoomDetailView; names: boolean }) {
  const { linkTo } = useUnit()
  if (room.stays.length === 0) return <EmptyState size="sm" title="No stays on record" description="Reservations that hold this room appear here." />
  return (
    <ul className="divide-y divide-border">
      {room.stays.map((stay) => {
        const href = linkTo('reservations', { record: stay.reservationId })
        const body = (
          <>
            <span className="min-w-0">
              <span className="block truncate text-base font-medium text-foreground">{names ? stay.guestName : stay.code}</span>
              <span className="block text-sm text-muted-foreground">{`${formatDayMonth(stay.arrival)} to ${formatDate(stay.departure)}`}</span>
            </span>
            <StatusChip tone={RESERVATION_STATUS[stay.status].tone} label={RESERVATION_STATUS[stay.status].label} />
          </>
        )
        return (
          <li key={stay.reservationId}>
            {href ? (
              <Link to={href} className="flex items-center justify-between gap-3 py-2 hover:bg-surface-muted max-md:min-h-11">
                {body}
              </Link>
            ) : (
              <div className="flex items-center justify-between gap-3 py-2">{body}</div>
            )}
          </li>
        )
      })}
    </ul>
  )
}

const outSchema = z.object({ reason: z.string().trim().min(3, 'Say why the room cannot be sold.').max(120, 'Keep it under 120 characters.') })

function OutOfOrder({ room, open, onOpenChange }: { room: RoomView; open: boolean; onOpenChange: (open: boolean) => void }) {
  const { userName } = useUnit()
  const form = useForm<z.infer<typeof outSchema>>({ resolver: zodResolver(outSchema), defaultValues: { reason: '' } })
  return (
    <FormDialog
      open={open}
      onOpenChange={onOpenChange}
      title={`Set room ${room.number} out of order`}
      description="The room cannot be sold until it is returned to service. Reservations that hold it move to another room of the type where one is free."
      submitLabel="Set out of order"
      form={form}
      onSubmit={async (values) => {
        const done = await setRoomOutOfOrder(room.id, { reason: values.reason, by: userName })
        toast.success(`Room ${done.number} is out of order`)
      }}
    >
      <Field label="Reason" error={form.formState.errors.reason?.message} hint="What is wrong, in a few words: it is shown on the room and on Today.">
        {(control) => <Textarea {...control} rows={2} {...form.register('reason')} />}
      </Field>
    </FormDialog>
  )
}
