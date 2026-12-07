import { useMutation, useQuery } from '@tanstack/react-query'
import { format } from 'date-fns'
import { LoaderCircle, Search, UserPlus } from 'lucide-react'
import { useState } from 'react'
import { useSearchParams } from 'react-router'

import { demoNow, formatDate, formatDateTime, formatNumber, formatPercent, formatTime } from '@/core/format'
import { DataTable, EmptyState, KpiCard, PageHeader, RecordDrawer, StatusChip, SummaryFacts, type DataTableColumn } from '@/design/patterns'
import { cn } from '@/design/lib/utils'
import { Button } from '@/design/ui/button'
import { Input } from '@/design/ui/input'
import {
  checkInGuestListEntry,
  findGuestListEntries,
  getTonight,
  listEvents,
  listGuestListEntries,
  listGuestLists,
  type ClubEventView,
  type GuestListEntryView,
  type GuestListView,
} from '@/data/repositories'
import { ModuleTabs, NO_VALUE, Panel, actionMessage, countOf, define, loadError, statusOf, useParamsUpdate, useRecordParam, useUnit } from '@/modules/shared'

import { AddGuestDialog } from '../components/AddGuestDialog'
import { EventSelect } from '../components/EventSelect'
import { ListClosesChip } from '../components/ListClosesChip'
import { NotProofNote } from '../components/NotProofNote'
import { chooseEvent, nightOf } from '../lib/events'
import { ENTRY_STATUS, LIST_TYPE } from '../lib/labels'

const RECORDED = 'Guest lists and door check-ins recorded here'
/** The names drawn at once at the door. A search narrows them. */
const DOOR_ROWS = 50

/**
 * Guest lists (spec 8.7, Nightclub PRD 6). The door sees tonight's names only,
 * on a phone: search, check in, and a warning when a name was already used.
 * Those who manage the lists pick an event, see each list fill and arrive,
 * open a list's names and add a guest. A name on a list is never admission.
 */
export function GuestLists() {
  const { may } = useUnit()
  return may('manage', 'guest-lists') ? <ManagedLists /> : <DoorLists />
}

/* ---------- The door: tonight only ---------- */

function DoorLists() {
  const { unitId, unitName, labelOf } = useUnit()
  const tonight = useQuery({ queryKey: ['unit', unitId, 'tonight'], queryFn: () => getTonight(unitId) })
  const event = tonight.data?.event ?? null

  return (
    <div data-slot="nightclub-guest-lists" className="space-y-4">
      <PageHeader title={labelOf('guest-lists', 'Guest lists')} context={event ? `${unitName} · ${nightOf(event)}` : unitName} loading={tonight.isPending} />
      {event ? (
        <DoorCheckIn event={event} />
      ) : (
        <Panel
          title="Check-in"
          status={statusOf(tonight) ?? 'empty'}
          error={loadError('Tonight’s guest lists', tonight)}
          empty={{ title: 'No event tonight', description: 'Check-in opens on the night of an event. The door sees the lists of tonight only.' }}
        >
          {null}
        </Panel>
      )}
    </div>
  )
}

type Feedback = { entryId: string; tone: 'good' | 'warn' | 'bad'; text: string }

/**
 * Check-in for the event of tonight: the tally, the fixed note, a search and
 * one large button per name. Checking in a name that is already in changes
 * nothing and warns, on the row that was tapped.
 */
function DoorCheckIn({ event }: { event: ClubEventView }) {
  const { unitId, userName, may } = useUnit()
  const tonight = useQuery({ queryKey: ['unit', unitId, 'tonight'], queryFn: () => getTonight(unitId) })
  const names = useQuery({ queryKey: ['unit', unitId, 'door', event.id], queryFn: () => findGuestListEntries(event.id, '', 5000) })
  const [search, setSearch] = useState('')
  const [feedback, setFeedback] = useState<Feedback | null>(null)
  const canCheckIn = may('edit', 'guest-lists')

  const checkIn = useMutation({
    mutationFn: (entry: GuestListEntryView) => checkInGuestListEntry(entry.id, { by: userName }),
    onMutate: () => setFeedback(null),
    onSuccess: (result) => {
      const { entry } = result
      if (result.outcome === 'duplicate') {
        setFeedback({ entryId: entry.id, tone: 'warn', text: `Already checked in. ${result.warning ?? `${entry.name} was already checked in.`} Nothing was changed.` })
        return
      }
      const party = entry.plusOnes > 0 ? ` with ${countOf(entry.plusOnes, 'plus-one')}` : ''
      setFeedback({ entryId: entry.id, tone: 'good', text: `${entry.name} checked in${party}${entry.checkedInAt ? ` at ${formatTime(entry.checkedInAt)}` : ''}.` })
    },
    onError: (error, entry) => setFeedback({ entryId: entry.id, tone: 'bad', text: actionMessage(error) }),
  })

  const live = tonight.data?.event?.id === event.id ? tonight.data : undefined
  const all = names.data ?? []
  const needle = search.trim().toLowerCase()
  const matches = needle ? all.filter((entry) => entry.name.toLowerCase().includes(needle)) : all
  const shown = matches.slice(0, DOOR_ROWS)
  const kpi = { status: statusOf(tonight), error: loadError('The tally', tonight) }

  return (
    <div data-slot="door-check-in" className="space-y-4">
      <div data-slot="door-tally" className="grid grid-cols-2 gap-3">
        <KpiCard
          label="Guest-list arrivals"
          value={live ? `${formatNumber(live.guestList.checkedIn)} of ${formatNumber(live.guestList.registered)}` : undefined}
          target={live && live.guestList.registered > 0 ? { label: 'Names in', progress: live.guestList.progress } : undefined}
          {...kpi}
          definition={define('Names on tonight’s guest lists checked in at the door, against the names registered. Cancelled names are left out.', RECORDED, live?.calculatedAt, 'Tonight only. Plus-ones are counted in attendance, not here.')}
        />
        <KpiCard
          label="Attendance"
          value={live ? formatNumber(live.attendance) : undefined}
          target={live && live.capacity > 0 ? { label: `Capacity ${formatNumber(live.capacity)}`, progress: live.attendance / live.capacity } : undefined}
          {...kpi}
          definition={define('Guests through the door tonight: ticket scans, guest-list arrivals with their plus-ones and VIP parties that arrived.', 'Door check-ins recorded here and ticket scans from the ticketing import', live?.calculatedAt, 'Ticket scans are as of the last ticketing import.')}
        />
      </div>

      <NotProofNote />

      <div className="relative">
        <Search className="pointer-events-none absolute top-1/2 left-3 size-5 -translate-y-1/2 text-muted-foreground" aria-hidden />
        <Input
          type="search"
          value={search}
          onChange={(change) => setSearch(change.target.value)}
          placeholder="Search a name"
          aria-label="Search tonight’s guest lists by name"
          autoComplete="off"
          className="h-12 pl-10 text-base"
        />
      </div>

      <Panel
        title="Names on tonight’s lists"
        description={names.data ? (needle ? `${countOf(matches.length, 'name')} match` : `${countOf(all.length, 'name')} on ${event.name}’s lists`) : undefined}
        flush
        status={statusOf(names) ?? (all.length === 0 ? 'empty' : undefined)}
        error={loadError('Tonight’s names', names)}
        empty={{ title: 'No names on tonight’s lists', description: 'Names appear here as soon as a list owner or a promoter adds them.' }}
      >
        {shown.length === 0 ? (
          <EmptyState size="sm" title={`No name matches “${search.trim()}”`} description="Check the spelling or search part of the name. A guest who is not on a list is a door decision." />
        ) : (
          <>
            <ul data-slot="door-names" aria-label="Names on tonight’s lists" className="divide-y divide-border">
              {shown.map((entry) => (
                <DoorRow
                  key={entry.id}
                  entry={entry}
                  feedback={feedback?.entryId === entry.id ? feedback : null}
                  busy={checkIn.isPending && checkIn.variables?.id === entry.id}
                  onCheckIn={canCheckIn ? () => checkIn.mutate(entry) : undefined}
                />
              ))}
            </ul>
            {matches.length > shown.length ? <p className="border-t border-border px-4 py-3 text-sm text-muted-foreground">{`Showing ${formatNumber(shown.length)} of ${countOf(matches.length, 'name')}. Search to find a name.`}</p> : null}
          </>
        )}
      </Panel>
    </div>
  )
}

const FEEDBACK_STYLE: Record<Feedback['tone'], string> = {
  good: 'text-good',
  warn: 'rounded-md border border-warn bg-warn-soft px-3 py-2 text-foreground',
  bad: 'rounded-md border border-bad bg-bad-soft px-3 py-2 text-foreground',
}

function DoorRow({ entry, feedback, busy, onCheckIn }: { entry: GuestListEntryView; feedback: Feedback | null; busy: boolean; onCheckIn?: () => void }) {
  const status = ENTRY_STATUS[entry.status]
  const inside = entry.status === 'checked-in'
  return (
    <li data-slot="door-entry" data-entry-id={entry.id} data-status={entry.status} data-plus-ones={entry.plusOnes} className="px-4 py-3">
      <div className="flex items-center gap-3">
        <div className="min-w-0 flex-1">
          <p className="truncate text-base font-medium text-foreground">
            {entry.name}
            {entry.plusOnes > 0 ? <span className="text-muted-foreground">{` +${entry.plusOnes}`}</span> : null}
          </p>
          <div className="mt-1 flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1">
            <StatusChip size="sm" tone={status.tone} label={inside && entry.checkedInAt ? `${status.label} ${formatTime(entry.checkedInAt)}` : status.label} />
            <span className="min-w-0 truncate text-sm text-muted-foreground">{[entry.listName, entry.promoterName ? `via ${entry.promoterName}` : null].filter(Boolean).join(' · ')}</span>
          </div>
        </div>
        {onCheckIn ? (
          <Button type="button" variant={inside ? 'outline' : 'default'} onClick={onCheckIn} disabled={busy} aria-label={`Check in ${entry.name}`} className="h-11 min-w-24 shrink-0">
            {busy ? <LoaderCircle className="animate-spin" aria-hidden /> : null}
            Check in
          </Button>
        ) : null}
      </div>
      {feedback ? (
        <p role={feedback.tone === 'good' ? 'status' : 'alert'} className={cn('mt-2 text-sm', FEEDBACK_STYLE[feedback.tone])}>
          {feedback.text}
        </p>
      ) : null}
    </li>
  )
}

/* ---------- Those who manage the lists ---------- */

function ManagedLists() {
  const { unitId, unitName, labelOf, may } = useUnit()
  const events = useQuery({ queryKey: ['unit', unitId, 'events'], queryFn: () => listEvents(unitId) })
  const tonight = useQuery({ queryKey: ['unit', unitId, 'tonight'], queryFn: () => getTonight(unitId) })
  const [params] = useSearchParams()
  const updateParams = useParamsUpdate()
  const [listId, setListId] = useRecordParam('list')
  const [adding, setAdding] = useState<{ listId?: string } | null>(null)
  const rows = events.data ?? []
  const now = demoNow()
  const event = chooseEvent(rows, params.get('event'), now)
  const eventId = event?.id
  const lists = useQuery({
    queryKey: ['unit', unitId, 'guest-lists', eventId],
    queryFn: () => (eventId ? listGuestLists(unitId, { eventId }) : Promise.resolve([])),
    enabled: Boolean(eventId),
  })
  const open = (lists.data ?? []).filter((list) => list.open)
  const isTonight = Boolean(event && tonight.data?.event?.id === event.id)
  const canAdd = may('create', 'guest-lists')

  if (events.isSuccess && !event) {
    return (
      <div data-slot="nightclub-guest-lists" className="space-y-4">
        <PageHeader title={labelOf('guest-lists', 'Guest lists')} context={unitName} />
        <Panel title="Guest lists" status="empty" empty={{ title: 'No events are planned', description: 'Guest lists belong to an event. They appear once an event is planned.' }}>
          {null}
        </Panel>
      </div>
    )
  }

  return (
    <div data-slot="nightclub-guest-lists" className="space-y-4">
      <PageHeader
        title={labelOf('guest-lists', 'Guest lists')}
        context={event ? `${unitName} · ${nightOf(event)}` : unitName}
        loading={events.isPending}
        primaryAction={
          canAdd && open.length > 0 ? (
            <Button onClick={() => setAdding({})} className="max-md:h-11">
              <UserPlus aria-hidden />
              Add guest
            </Button>
          ) : undefined
        }
      />

      {events.isError || events.isPending ? (
        <Panel title="Guest lists" status={statusOf(events)} error={loadError('The events', events)}>
          {null}
        </Panel>
      ) : (
        <>
          <EventSelect events={rows} value={eventId} onChange={(value) => updateParams({ event: value, list: null, tab: null })} />

          <NotProofNote />

          {event ? (
            <ModuleTabs
              label="Guest-list views"
              tabs={[
                { id: 'lists', label: 'Lists', count: lists.data?.length, content: <ListsOfEvent lists={lists} finished={event.endsAt <= now} onOpen={(list) => setListId(list.id)} /> },
                // Check-in is for the night that is on: another event has no door to work.
                ...(isTonight ? [{ id: 'check-in', label: 'Check-in', content: <DoorCheckIn event={event} /> }] : []),
              ]}
            />
          ) : null}
        </>
      )}

      <GuestListDrawer listId={listId} lists={lists} onClose={() => setListId(null)} onAdd={canAdd ? (list) => setAdding({ listId: list.id }) : undefined} />
      {adding ? <AddGuestDialog lists={open} defaultListId={adding.listId} onClose={() => setAdding(null)} /> : null}
    </div>
  )
}

type ListsQuery = { data?: GuestListView[]; isPending: boolean; isError: boolean; refetch: () => unknown }

function ListsOfEvent({ lists, finished, onOpen }: { lists: ListsQuery; finished: boolean; onOpen: (list: GuestListView) => void }) {
  const rows = lists.data ?? []
  const registered = rows.reduce((sum, list) => sum + list.registered, 0)
  const capacity = rows.reduce((sum, list) => sum + list.capacity, 0)
  const arrived = rows.reduce((sum, list) => sum + list.checkedIn, 0)
  const noShows = rows.reduce((sum, list) => sum + list.noShows, 0)
  const calculatedAt = demoNow()
  const kpi = { status: statusOf(lists), error: loadError('The guest lists', lists) }

  const columns: DataTableColumn<GuestListView>[] = [
    {
      id: 'list',
      header: 'List',
      sortValue: (list) => list.name,
      cell: (list) => (
        <span className="block min-w-0">
          <span className="block truncate font-medium text-foreground">{list.name}</span>
          <span className="block truncate text-sm text-muted-foreground">{`${LIST_TYPE[list.type]} list${list.promoterName ? ` · ${list.promoterName}` : ''}`}</span>
        </span>
      ),
    },
    { id: 'names', header: 'Names', align: 'right', sortValue: (list) => list.registered, cell: (list) => `${formatNumber(list.registered)} of ${formatNumber(list.capacity)}` },
    { id: 'arrived', header: 'Arrived', align: 'right', sortValue: (list) => list.checkedIn, cell: (list) => formatNumber(list.checkedIn) },
    { id: 'guests', header: 'Guests in', align: 'right', hideOnPhone: true, sortValue: (list) => list.guests, cell: (list) => formatNumber(list.guests) },
    { id: 'no-shows', header: 'No-shows', align: 'right', hideOnPhone: true, sortValue: (list) => list.noShows, cell: (list) => (finished ? formatNumber(list.noShows) : NO_VALUE) },
    {
      id: 'closes',
      header: 'Closes',
      hideOnPhone: true,
      sortValue: (list) => list.closesAt,
      cell: (list) => <ListClosesChip list={list} />,
    },
  ]

  return (
    <div className="space-y-4">
      <div className="grid gap-4 sm:grid-cols-3">
        <KpiCard
          label="Names on the lists"
          value={lists.data ? `${formatNumber(registered)} of ${formatNumber(capacity)}` : undefined}
          target={capacity > 0 ? { label: 'Of the lists’ capacity', progress: registered / capacity } : undefined}
          {...kpi}
          definition={define('Names registered on the event’s guest lists, cancellations left out, against the capacity of the lists together.', RECORDED, calculatedAt, 'Every list of the event.')}
        />
        <KpiCard
          label="Guest-list arrivals"
          value={lists.data ? `${formatNumber(arrived)} of ${formatNumber(registered)}` : undefined}
          target={registered > 0 ? { label: 'Names in', progress: arrived / registered } : undefined}
          {...kpi}
          definition={define('Names on the event’s guest lists checked in at the door, against the names registered.', RECORDED, calculatedAt, 'Plus-ones are counted in attendance, not here.')}
        />
        <KpiCard
          label="No-show rate"
          value={lists.data ? (finished && registered > 0 ? formatPercent(noShows / registered) : NO_VALUE) : undefined}
          {...kpi}
          definition={define('Names registered that never arrived, as a share of the names registered.', RECORDED, calculatedAt, 'Counted once the night is over. Until then the figure is a dash.')}
          footer={finished ? <p className="text-sm text-muted-foreground">{countOf(noShows, 'name')} did not come</p> : <p className="text-sm text-muted-foreground">Known when the night is over</p>}
        />
      </div>
      <DataTable
        label="Guest lists of the event"
        rows={rows}
        columns={columns}
        getRowId={(list) => list.id}
        searchText={(list) => `${list.name} ${list.promoterName ?? ''} ${LIST_TYPE[list.type]}`}
        searchPlaceholder="Search lists"
        filters={[{ id: 'type', label: 'Type', options: Object.entries(LIST_TYPE).map(([value, label]) => ({ value, label })), matches: (list, value) => list.type === value }]}
        onRowClick={onOpen}
        status={statusOf(lists)}
        error={loadError('The guest lists', lists)}
        empty={{ title: 'No guest lists for this event', description: 'Lists appear here once they are opened for the night.' }}
      />
    </div>
  )
}

/** One list with its names. The names carry the fixed note: a name is not admission. */
function GuestListDrawer({ listId, lists, onClose, onAdd }: { listId: string | null; lists: ListsQuery; onClose: () => void; onAdd?: (list: GuestListView) => void }) {
  const list = lists.data?.find((entry) => entry.id === listId)
  const entries = useQuery({ queryKey: ['guest-list', listId], queryFn: () => listGuestListEntries(listId ?? ''), enabled: Boolean(list) })
  const names = (entries.data ?? []).filter((entry) => entry.status !== 'cancelled')
  const cancelled = (entries.data ?? []).length - names.length

  return (
    <RecordDrawer
      open={listId !== null}
      onOpenChange={(next) => (next ? undefined : onClose())}
      title={list?.name ?? 'Guest list'}
      subtitle={list ? `${list.eventName} · ${format(list.businessDate, 'EEE')} ${formatDate(list.businessDate)}` : undefined}
      chip={list ? list.open ? <StatusChip tone="good" label="Open" /> : <StatusChip label="Closed" /> : undefined}
      status={lists.isPending || (list && entries.isPending) ? 'loading' : lists.isError || entries.isError ? 'error' : list ? 'ready' : 'empty'}
      error={loadError('The list', lists, entries)}
      empty={{ title: 'This list is not in the sample data', description: 'It may belong to another event. Choose the event first.' }}
      summary={
        list ? (
          <SummaryFacts
            facts={[
              { label: 'Type', value: `${LIST_TYPE[list.type]} list` },
              { label: 'Owner', value: list.promoterName ?? 'The venue' },
              { label: 'Names', value: `${formatNumber(list.registered)} of ${formatNumber(list.capacity)}` },
              { label: 'Arrived', value: `${formatNumber(list.checkedIn)} · ${countOf(list.guests, 'guest')} in` },
              { label: 'Closes', value: formatDateTime(list.closesAt) },
              { label: 'No-shows', value: list.noShows > 0 ? formatNumber(list.noShows) : NO_VALUE },
            ]}
          />
        ) : undefined
      }
      tabs={[
        {
          id: 'names',
          label: 'Names',
          content: (
            <div className="space-y-3">
              <NotProofNote />
              {names.length === 0 ? (
                <EmptyState size="sm" title="No names on this list" description="Names appear here as soon as they are added." />
              ) : (
                <ul data-slot="list-names" aria-label={`Names on ${list?.name ?? 'the list'}`} className="divide-y divide-border">
                  {names.map((entry) => (
                    <li key={entry.id} className="flex items-center justify-between gap-3 py-2">
                      <span className="min-w-0">
                        <span className="block truncate text-base text-foreground">{`${entry.name}${entry.plusOnes > 0 ? ` +${entry.plusOnes}` : ''}`}</span>
                        <span className="block truncate text-sm text-muted-foreground">
                          {entry.checkedInAt ? `In at ${formatTime(entry.checkedInAt)}${entry.checkedInBy ? ` · ${entry.checkedInBy}` : ''}` : `Added ${formatDateTime(entry.addedAt)}`}
                        </span>
                      </span>
                      <StatusChip tone={ENTRY_STATUS[entry.status].tone} label={ENTRY_STATUS[entry.status].label} />
                    </li>
                  ))}
                </ul>
              )}
              {cancelled > 0 ? <p className="text-sm text-muted-foreground">{`${countOf(cancelled, 'name')} taken off the list ${cancelled === 1 ? 'is' : 'are'} left out.`}</p> : null}
            </div>
          ),
        },
      ]}
      actions={
        list && list.open && onAdd ? (
          <Button onClick={() => onAdd(list)} className="max-md:h-11">
            <UserPlus aria-hidden />
            Add guest to this list
          </Button>
        ) : undefined
      }
    />
  )
}
