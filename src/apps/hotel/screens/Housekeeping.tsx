import { zodResolver } from '@hookform/resolvers/zod'
import { useMutation, useQuery } from '@tanstack/react-query'
import { format } from 'date-fns'
import { ArrowLeft, CircleCheck, PackageSearch, TriangleAlert } from 'lucide-react'
import { useState } from 'react'
import { useForm, useWatch } from 'react-hook-form'
import { toast } from 'sonner'
import { z } from 'zod'

import { demoNow, formatDate, formatDateTime, formatNumber, formatTime, ratio } from '@/core/format'
import { ChecklistRun, DataTable, EmptyState, KpiCard, PageHeader, RecordDrawer, StatusChip, SummaryFacts, type ChecklistAnswers, type ChecklistItem, type DataTableColumn } from '@/design/patterns'
import { Button } from '@/design/ui/button'
import { Input } from '@/design/ui/input'
import { Label } from '@/design/ui/label'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/design/ui/select'
import { Textarea } from '@/design/ui/textarea'
import {
  assignHousekeepingTask,
  completeHousekeepingTask,
  inspectHousekeepingTask,
  listHousekeepingStaff,
  listHousekeepingTasks,
  listLostFound,
  listMaintenanceRooms,
  registerLostItem,
  reportMaintenanceFault,
  setLostItemStatus,
  startHousekeepingTask,
  type HousekeepingStaffView,
  type HousekeepingTaskView,
  type LostFoundView,
} from '@/data/repositories'
import { Field, FormDialog, ModuleTabs, Panel, SelectField, actionMessage, countOf, define, loadError, percentOrDash, statusOf, useRecordParam, useUnit } from '@/modules/shared'

import { ROOM_STATUS, TASK_STATUS, TASK_STATUSES, TASK_TYPE } from '../lib/labels'

const SOURCE = 'Housekeeping records of today'
const ALL = 'all'
const NONE = 'none'
const isOpen = (task: HousekeepingTaskView) => task.status === 'pending' || task.status === 'in-progress'
const today = () => `${format(demoNow(), 'EEEE')} ${formatDate(demoNow())}`

/**
 * Housekeeping (spec 8.4). Whoever may approve sees the supervisor board: rooms
 * by cleaning status, assign and inspect. A room attendant sees "My rooms", made
 * for a phone: the room, its checklist, the consumables used, done.
 */
export function Housekeeping() {
  const { may } = useUnit()
  return may('approve', 'housekeeping') ? <SupervisorBoard /> : <MyRooms />
}

/* ------------------------------------------------------------------ */
/* Supervisor board                                                     */
/* ------------------------------------------------------------------ */

function SupervisorBoard() {
  const { unitId, unitName, labelOf } = useUnit()
  const [recordId, setRecord] = useRecordParam()
  const [floor, setFloor] = useState(ALL)
  const [attendant, setAttendant] = useState(ALL)
  const [finding, setFinding] = useState(false)
  const tasks = useQuery({ queryKey: ['unit', unitId, 'housekeeping'], queryFn: () => listHousekeepingTasks(unitId) })
  const staff = useQuery({ queryKey: ['unit', unitId, 'housekeeping-staff'], queryFn: () => listHousekeepingStaff(unitId) })
  const all = tasks.data ?? []
  const now = demoNow()
  const kpi = { status: statusOf(tasks), error: loadError('The rooms to clean', tasks) }
  const finished = all.filter((task) => !isOpen(task)).length
  const waiting = all.filter((task) => task.priority && isOpen(task))
  const floors = [...new Set(all.map((task) => task.floor))].sort((a, b) => a - b)
  const shown = all.filter((task) => (floor === ALL || String(task.floor) === floor) && (attendant === ALL || (attendant === NONE ? !task.assigneeId : task.assigneeId === attendant)))
  const selected = all.find((task) => task.id === recordId)
  const complete = 'Every room on the housekeeping list of today: departure cleans and stayover cleans.'

  return (
    <div data-slot="housekeeping-board" className="space-y-6">
      <PageHeader title={labelOf('housekeeping', 'Housekeeping')} context={`${unitName} · ${today()}`} menu={[{ label: 'Register a found item', icon: PackageSearch, onSelect: () => setFinding(true) }]} />

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <KpiCard
          label="Rooms to clean today"
          value={tasks.data ? formatNumber(all.length) : undefined}
          {...kpi}
          definition={define('Rooms on the housekeeping list of today. A check-out adds a departure clean.', SOURCE, now, complete)}
          footer={tasks.data ? <p className="text-sm text-muted-foreground">{`${countOf(all.filter((task) => task.type === 'checkout').length, 'departure clean')} · ${countOf(all.filter((task) => task.type === 'stayover').length, 'stayover')}`}</p> : undefined}
        />
        <KpiCard
          label="Finished"
          value={tasks.data ? percentOrDash(ratio(finished, all.length)) : undefined}
          {...kpi}
          definition={define('Rooms cleaned today, inspected or waiting for the inspection, as a share of the rooms to clean.', SOURCE, now, complete)}
          footer={tasks.data ? <p className="text-sm text-muted-foreground">{`${finished} of ${countOf(all.length, 'room')}`}</p> : undefined}
        />
        <KpiCard
          label="To inspect"
          value={tasks.data ? formatNumber(all.filter((task) => task.status === 'done').length) : undefined}
          {...kpi}
          definition={define('Rooms that were cleaned without a recorded checklist and wait for the supervisor. A room finished with its checklist and consumables is inspected at once.', SOURCE, now, complete)}
        />
        <KpiCard
          label="Priority rooms waiting"
          value={tasks.data ? formatNumber(waiting.length) : undefined}
          {...kpi}
          definition={define('Rooms still to clean that a guest arrives to today.', `${SOURCE}; arrivals from the PMS import`, now, complete)}
          footer={tasks.data ? <p className="text-sm text-muted-foreground">{`${countOf(all.filter((task) => isOpen(task) && !task.assigneeId).length, 'room')} not assigned`}</p> : undefined}
        />
      </div>

      <ModuleTabs
        label="Housekeeping views"
        tabs={[
          {
            id: 'board',
            label: 'Board',
            content: (
              <Panel
                title="Rooms by cleaning status"
                description={tasks.data ? `${countOf(shown.length, 'room')} shown` : undefined}
                status={statusOf(tasks) ?? (all.length === 0 ? 'empty' : undefined)}
                empty={{ title: 'No rooms to clean today', description: 'A room appears here when a guest stays over or checks out.' }}
                error={loadError('The rooms to clean', tasks)}
                aside={
                  <div className="flex flex-wrap items-end gap-2">
                    <div className="grid gap-1">
                      <Label htmlFor="board-floor" className="sr-only">
                        Floor
                      </Label>
                      <Select value={floor} onValueChange={setFloor}>
                        <SelectTrigger id="board-floor" size="sm" className="min-w-32 max-md:h-11">
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value={ALL}>Every floor</SelectItem>
                          {floors.map((entry) => (
                            <SelectItem key={entry} value={String(entry)}>{`Floor ${entry}`}</SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </div>
                    <div className="grid gap-1">
                      <Label htmlFor="board-attendant" className="sr-only">
                        Attendant
                      </Label>
                      <Select value={attendant} onValueChange={setAttendant}>
                        <SelectTrigger id="board-attendant" size="sm" className="min-w-44 max-md:h-11">
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value={ALL}>Every attendant</SelectItem>
                          <SelectItem value={NONE}>Not assigned</SelectItem>
                          {(staff.data ?? []).map((entry) => (
                            <SelectItem key={entry.id} value={entry.id}>
                              {entry.name}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </div>
                  </div>
                }
              >
                <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
                  {TASK_STATUSES.map((status) => {
                    const column = shown.filter((task) => task.status === status)
                    return (
                      <section key={status} data-slot="board-column" data-status={status} aria-label={TASK_STATUS[status].label} className="min-w-0 space-y-2">
                        <h3 className="flex items-center justify-between gap-2 text-sm font-semibold text-foreground">
                          <StatusChip tone={TASK_STATUS[status].tone} label={TASK_STATUS[status].label} />
                          <span className="text-muted-foreground">{column.length}</span>
                        </h3>
                        {column.length === 0 ? (
                          <p className="rounded-md border border-dashed border-border px-3 py-4 text-sm text-muted-foreground">No rooms</p>
                        ) : (
                          <ul className="max-h-[30rem] space-y-2 overflow-y-auto pr-1">
                            {column.map((task) => (
                              <li key={task.id}>
                                <BoardCard task={task} selected={task.id === recordId} onOpen={() => setRecord(task.id)} />
                              </li>
                            ))}
                          </ul>
                        )}
                      </section>
                    )
                  })}
                </div>
              </Panel>
            ),
          },
          { id: 'attendants', label: 'Attendants', count: staff.data?.length, content: <Workload staff={staff} /> },
          { id: 'lost-found', label: 'Lost and found', content: <LostFound onRegister={() => setFinding(true)} /> },
        ]}
      />

      <TaskDrawer task={selected} open={recordId !== null} loading={tasks.isPending} staff={staff.data ?? []} onClose={() => setRecord(null)} />
      <FoundItemDialog open={finding} onOpenChange={setFinding} />
    </div>
  )
}

function BoardCard({ task, selected, onOpen }: { task: HousekeepingTaskView; selected: boolean; onOpen: () => void }) {
  return (
    <button
      type="button"
      onClick={onOpen}
      data-slot="board-card"
      aria-label={`Room ${task.roomNumber}, ${TASK_TYPE[task.type]}, ${task.assigneeName ?? 'not assigned'}`}
      aria-current={selected ? 'true' : undefined}
      className={`block w-full min-w-0 rounded-md border bg-surface px-3 py-2 text-left hover:bg-surface-muted focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring max-md:min-h-11 ${selected ? 'border-primary' : 'border-border'}`}
    >
      <span className="flex items-center justify-between gap-2">
        <span className="text-base font-semibold text-foreground">{task.roomNumber}</span>
        {task.priority && isOpen(task) ? <StatusChip tone="warn" label="Arrival today" size="sm" /> : null}
      </span>
      <span className="block truncate text-sm text-muted-foreground">{`${TASK_TYPE[task.type]} · ${task.assigneeName ?? 'Not assigned'}`}</span>
    </button>
  )
}

function TaskDrawer({ task, open, loading, staff, onClose }: { task: HousekeepingTaskView | undefined; open: boolean; loading: boolean; staff: HousekeepingStaffView[]; onClose: () => void }) {
  const { may, sees } = useUnit()
  const canEdit = may('edit', 'housekeeping')
  const assign = useMutation({
    mutationFn: (employeeId: string) => assignHousekeepingTask(task?.id ?? '', employeeId),
    onSuccess: (done) => toast.success(`Room ${done.roomNumber} assigned to ${done.assigneeName ?? 'the attendant'}`),
    onError: (error) => toast.error(actionMessage(error)),
  })
  const inspect = useMutation({
    mutationFn: () => inspectHousekeepingTask(task?.id ?? ''),
    onSuccess: (done) => toast.success(`Room ${done.roomNumber} is inspected and ready for a guest`),
    onError: (error) => toast.error(actionMessage(error)),
  })
  const status = task ? TASK_STATUS[task.status] : undefined

  return (
    <RecordDrawer
      open={open}
      onOpenChange={(next) => (next ? undefined : onClose())}
      title={task ? `Room ${task.roomNumber}` : 'Room'}
      subtitle={task ? `${TASK_TYPE[task.type]} · ${task.roomTypeName} · floor ${task.floor}` : undefined}
      chip={status ? <StatusChip tone={status.tone} label={status.label} /> : undefined}
      status={!open ? 'ready' : loading ? 'loading' : task ? 'ready' : 'error'}
      error={{ title: 'Room not on the list', message: 'It may have been taken off the housekeeping list of today, or the demo data was reset.' }}
      summary={
        task ? (
          <div className="space-y-4">
            {task.priority && isOpen(task) ? <StatusChip tone="warn" label="A guest arrives to this room today" /> : null}
            <SummaryFacts
              facts={[
                { label: 'Attendant', value: task.assigneeName ?? 'Not assigned' },
                { label: 'Room status', value: ROOM_STATUS[task.roomStatus].label },
                ...(task.guestName && sees('guest-personal') ? [{ label: 'Guest', value: task.guestName }] : []),
                { label: 'Started', value: task.startedAt ? formatTime(task.startedAt) : 'Not yet' },
                { label: 'Finished', value: task.completedAt ? formatTime(task.completedAt) : 'Not yet' },
                ...(task.issue ? [{ label: 'Issue reported', value: task.issue }] : []),
              ]}
            />
            {canEdit && isOpen(task) ? (
              <SelectField
                label="Assign to"
                value={task.assigneeId ?? ''}
                onChange={(value) => assign.mutate(value)}
                options={staff.map((entry) => ({ value: entry.id, label: `${entry.name} · ${countOf(entry.open, 'room')} to clean` }))}
                placeholder="Choose an attendant"
                hint="The room moves to the attendant's list at once."
              />
            ) : null}
          </div>
        ) : undefined
      }
      tabs={
        task
          ? [
              { id: 'consumables', label: 'Consumables', content: <Consumables task={task} /> },
              { id: 'checklist', label: 'Checklist', content: <ChecklistSteps task={task} /> },
            ]
          : undefined
      }
      actions={
        task && task.status === 'done' ? (
          <Button onClick={() => inspect.mutate()} disabled={inspect.isPending} className="max-md:h-11 max-md:flex-1">
            <CircleCheck aria-hidden />
            Mark as inspected
          </Button>
        ) : undefined
      }
    />
  )
}

/** What the clean may use and, once it is recorded, what it used. */
function Consumables({ task }: { task: HousekeepingTaskView }) {
  if (task.standard.length === 0) return <EmptyState size="sm" title="No standard for this room type" description="Room standards set what a clean may use." />
  const used = task.consumables
  return (
    <div className="space-y-2">
      <p className="text-sm text-muted-foreground">{used ? 'Recorded by the attendant, against the standard of the room type.' : 'The standard of the room type. What was used is recorded when the room is finished.'}</p>
      <ul className="divide-y divide-border">
        {task.standard.map((line) => {
          const actual = used?.[line.itemKey] ?? 0
          return (
            <li key={line.itemKey} className="flex items-center justify-between gap-3 py-2">
              <span className="min-w-0 truncate text-base text-foreground">{line.name}</span>
              {used ? <StatusChip tone={actual > line.qty ? 'warn' : 'good'} label={`${actual} used · standard ${line.qty} ${line.unit}`} size="sm" /> : <span className="shrink-0 text-sm text-muted-foreground">{`${line.qty} ${line.unit}`}</span>}
            </li>
          )
        })}
      </ul>
    </div>
  )
}

function ChecklistSteps({ task }: { task: HousekeepingTaskView }) {
  if (!task.checklist) return <EmptyState size="sm" title="No checklist for this room type" description="Checklists are kept under Tasks and checklists." />
  return (
    <div className="space-y-2">
      <p className="text-sm text-muted-foreground">{`${task.checklist.name} · ${countOf(task.checklist.items.length, 'step')}`}</p>
      <ol className="list-decimal space-y-1 pl-5 text-base text-foreground">
        {task.checklist.items.map((item) => (
          <li key={item.id}>
            {item.label}
            {item.required ? null : <span className="text-sm text-muted-foreground"> (optional)</span>}
          </li>
        ))}
      </ol>
    </div>
  )
}

function Workload({ staff }: { staff: { data?: HousekeepingStaffView[]; isPending: boolean; isError: boolean; refetch: () => unknown } }) {
  const columns: DataTableColumn<HousekeepingStaffView>[] = [
    { id: 'name', header: 'Attendant', sortValue: (entry) => entry.name, cell: (entry) => <span className="font-medium text-foreground">{entry.name}</span> },
    { id: 'role', header: 'Role', hideOnPhone: true, sortValue: (entry) => entry.jobTitle, cell: (entry) => entry.jobTitle },
    { id: 'open', header: 'To clean', align: 'right', sortValue: (entry) => entry.open, cell: (entry) => entry.open },
    { id: 'finished', header: 'Finished', align: 'right', sortValue: (entry) => entry.finished, cell: (entry) => entry.finished },
    {
      id: 'share',
      header: 'Done',
      align: 'right',
      hideOnPhone: true,
      definition: define('Rooms finished today as a share of the rooms given to the attendant.', SOURCE, demoNow(), 'An attendant without rooms today shows a dash.'),
      sortValue: (entry) => ratio(entry.finished, entry.open + entry.finished) ?? -1,
      cell: (entry) => percentOrDash(ratio(entry.finished, entry.open + entry.finished)),
    },
  ]
  return (
    <DataTable
      label="Workload by attendant"
      rows={staff.data ?? []}
      columns={columns}
      getRowId={(entry) => entry.id}
      initialSort={{ columnId: 'open', direction: 'desc' }}
      pageSize={15}
      status={statusOf(staff)}
      error={loadError('The attendants', staff)}
      empty={{ title: 'No room attendants', description: 'Attendants and supervisors of Housekeeping appear here.' }}
    />
  )
}

const LOST_STATUS: Record<LostFoundView['status'], { label: string; tone: 'warn' | 'good' | 'neutral' }> = {
  stored: { label: 'Kept', tone: 'warn' },
  returned: { label: 'Returned', tone: 'good' },
  disposed: { label: 'Disposed of', tone: 'neutral' },
}

function LostFound({ onRegister }: { onRegister: () => void }) {
  const { unitId, may } = useUnit()
  const canEdit = may('edit', 'housekeeping')
  const lost = useQuery({ queryKey: ['unit', unitId, 'lost-found'], queryFn: () => listLostFound(unitId) })
  const close = useMutation({
    mutationFn: (input: { id: string; status: 'returned' | 'disposed' }) => setLostItemStatus(unitId, input.id, input.status),
    onSuccess: (_, input) => toast.success(input.status === 'returned' ? 'Item returned to its owner' : 'Item disposed of'),
    onError: (error) => toast.error(actionMessage(error)),
  })
  const columns: DataTableColumn<LostFoundView>[] = [
    { id: 'found', header: 'Found', sortValue: (item) => item.foundAt, cell: (item) => formatDateTime(item.foundAt) },
    { id: 'item', header: 'Item', sortValue: (item) => item.description, cell: (item) => <span className="font-medium text-foreground">{item.description}</span> },
    { id: 'room', header: 'Room', hideOnPhone: true, sortValue: (item) => item.roomNumber ?? '', cell: (item) => item.roomNumber ?? 'Public area' },
    { id: 'finder', header: 'Found by', hideOnPhone: true, sortValue: (item) => item.finder, cell: (item) => item.finder },
    { id: 'storage', header: 'Kept in', hideOnPhone: true, sortValue: (item) => item.storage, cell: (item) => item.storage },
    { id: 'status', header: 'Status', sortValue: (item) => item.status, cell: (item) => <StatusChip tone={LOST_STATUS[item.status].tone} label={LOST_STATUS[item.status].label} /> },
    ...(canEdit
      ? [
          {
            id: 'action',
            header: 'Action',
            align: 'right' as const,
            hideOnPhone: true,
            cell: (item: LostFoundView) =>
              item.status === 'stored' ? (
                <span className="inline-flex gap-2">
                  <Button size="sm" variant="outline" disabled={close.isPending} onClick={() => close.mutate({ id: item.id, status: 'returned' })}>
                    Returned
                  </Button>
                  <Button size="sm" variant="ghost" disabled={close.isPending} onClick={() => close.mutate({ id: item.id, status: 'disposed' })}>
                    Dispose
                  </Button>
                </span>
              ) : null,
          },
        ]
      : []),
  ]
  return (
    <div className="space-y-3">
      {canEdit ? (
        <div className="flex justify-end">
          <Button variant="outline" onClick={onRegister} className="max-md:h-11">
            <PackageSearch aria-hidden />
            Register a found item
          </Button>
        </div>
      ) : null}
      <DataTable
        label="Lost and found"
        rows={lost.data ?? []}
        columns={columns}
        getRowId={(item) => item.id}
        searchText={(item) => `${item.description} ${item.roomNumber ?? ''} ${item.finder} ${item.storage}`}
        searchPlaceholder="Search lost property"
        filters={[{ id: 'status', label: 'Status', options: (Object.keys(LOST_STATUS) as LostFoundView['status'][]).map((value) => ({ value, label: LOST_STATUS[value].label })), matches: (item, value) => item.status === value }]}
        initialSort={{ columnId: 'found', direction: 'desc' }}
        pageSize={10}
        status={statusOf(lost)}
        error={loadError('Lost and found', lost)}
        empty={{ title: 'Nothing in lost and found', description: 'An item a guest left behind is registered here by whoever finds it.' }}
      />
    </div>
  )
}

/* ------------------------------------------------------------------ */
/* My rooms: the attendant's phone view                                 */
/* ------------------------------------------------------------------ */

function MyRooms() {
  const { unitId, unitName, userId, userName } = useUnit()
  const [taskId, setTask] = useRecordParam('task')
  const [finding, setFinding] = useState(false)
  const tasks = useQuery({ queryKey: ['unit', unitId, 'housekeeping', userId], queryFn: () => listHousekeepingTasks(unitId, { userId }) })
  const mine = (tasks.data ?? []).filter((task) => task.mine)
  const open = mine.filter(isOpen)
  const finished = mine.filter((task) => !isOpen(task))
  const task = mine.find((entry) => entry.id === taskId)

  if (taskId !== null) {
    return (
      <div data-slot="my-rooms" className="mx-auto max-w-xl space-y-4">
        <button type="button" onClick={() => setTask(null)} className="inline-flex items-center gap-1 text-sm font-medium text-primary hover:underline max-md:min-h-11">
          <ArrowLeft aria-hidden className="size-4" />
          My rooms
        </button>
        {task ? (
          <RoomTask key={task.id} task={task} next={open.find((entry) => entry.id !== task.id)} onOpen={setTask} />
        ) : (
          <Panel title="Room" status={statusOf(tasks) ?? 'error'} error={tasks.isError ? loadError('The room', tasks) : { title: 'This room is not on your list', message: 'It may have been given to someone else. Go back to see your rooms.' }}>
            {null}
          </Panel>
        )}
      </div>
    )
  }

  return (
    <div data-slot="my-rooms" className="mx-auto max-w-xl space-y-4">
      <PageHeader title="My rooms" context={`${unitName} · ${userName} · ${today()}`} />
      <Panel
        title="To clean"
        description={tasks.data ? `${countOf(open.length, 'room')} left · ${finished.length} finished` : undefined}
        status={statusOf(tasks) ?? (open.length === 0 ? 'empty' : undefined)}
        empty={finished.length > 0 ? { title: 'Every room is finished', description: 'Nothing is left on your list for today.' } : { title: 'No rooms on your list', description: 'The supervisor assigns rooms in the morning. They appear here at once.' }}
        error={loadError('Your rooms', tasks)}
      >
        <ul className="space-y-2">
          {open.map((entry) => (
            <li key={entry.id}>
              <MyRoom task={entry} onOpen={() => setTask(entry.id)} />
            </li>
          ))}
        </ul>
      </Panel>
      {finished.length > 0 ? (
        <Panel title="Finished today" description={countOf(finished.length, 'room')}>
          <ul className="space-y-2">
            {finished.map((entry) => (
              <li key={entry.id}>
                <MyRoom task={entry} onOpen={() => setTask(entry.id)} />
              </li>
            ))}
          </ul>
        </Panel>
      ) : null}
      <Button variant="outline" onClick={() => setFinding(true)} className="h-11 w-full">
        <PackageSearch aria-hidden />
        Found an item
      </Button>
      <FoundItemDialog open={finding} onOpenChange={setFinding} />
    </div>
  )
}

function MyRoom({ task, onOpen }: { task: HousekeepingTaskView; onOpen: () => void }) {
  const status = TASK_STATUS[task.status]
  return (
    <button
      type="button"
      onClick={onOpen}
      data-slot="my-room"
      data-status={task.status}
      aria-label={`Room ${task.roomNumber}, ${TASK_TYPE[task.type]}, ${status.label}`}
      className="flex min-h-16 w-full min-w-0 items-center justify-between gap-3 rounded-md border border-border bg-surface px-4 py-3 text-left hover:bg-surface-muted focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
    >
      <span className="min-w-0">
        <span className="block text-lg font-semibold text-foreground">{`Room ${task.roomNumber}`}</span>
        <span className="block truncate text-sm text-muted-foreground">{`${TASK_TYPE[task.type]} · ${task.roomTypeName}`}</span>
      </span>
      <span className="flex shrink-0 flex-col items-end gap-1">
        <StatusChip tone={status.tone} label={status.label} size="sm" />
        {task.priority && isOpen(task) ? <StatusChip tone="warn" label="Arrival today" size="sm" /> : null}
      </span>
    </button>
  )
}

/** One room: start, the checklist of the room type, the consumables used, done. */
function RoomTask({ task, next, onOpen }: { task: HousekeepingTaskView; next: HousekeepingTaskView | undefined; onOpen: (id: string | null) => void }) {
  const { userName } = useUnit()
  const [step, setStep] = useState<'checklist' | 'consumables'>(task.checklist ? 'checklist' : 'consumables')
  const [checked, setChecked] = useState<ChecklistAnswers>({})
  const [used, setUsed] = useState<ChecklistAnswers>(() => Object.fromEntries(task.standard.map((line) => [line.itemKey, { value: line.qty }])))
  const [reporting, setReporting] = useState(false)
  const [finding, setFinding] = useState(false)
  const [issue, setIssue] = useState<string | undefined>(task.issue)
  const subtitle = `Room ${task.roomNumber} · ${task.roomTypeName}`

  const start = useMutation({ mutationFn: () => startHousekeepingTask(task.id), onError: (error) => toast.error(actionMessage(error)) })
  const complete = useMutation({
    mutationFn: () =>
      completeHousekeepingTask(task.id, {
        by: userName,
        consumables: Object.fromEntries(task.standard.map((line) => [line.itemKey, used[line.itemKey]?.value ?? 0])),
        checked: (task.checklist?.items ?? []).filter((item) => checked[item.id]?.done).map((item) => item.id),
        issue,
      }),
    onSuccess: (done) => toast.success(`Room ${done.roomNumber} is clean and inspected`),
    onError: (error) => toast.error(actionMessage(error)),
  })

  const steps: ChecklistItem[] = (task.checklist?.items ?? []).map((item) => ({ id: item.id, label: item.label, section: item.section, required: item.required }))
  const amounts: ChecklistItem[] = task.standard.map((line) => ({ id: line.itemKey, label: line.name, kind: 'number', unit: line.unit, expected: { min: 0, max: line.qty }, hint: `Standard ${line.qty} ${line.unit}` }))
  const extras = (
    <div className="grid grid-cols-2 gap-2">
      <Button variant="outline" onClick={() => setReporting(true)} className="h-11 min-w-0">
        <TriangleAlert aria-hidden />
        Report an issue
      </Button>
      <Button variant="outline" onClick={() => setFinding(true)} className="h-11 min-w-0">
        <PackageSearch aria-hidden />
        Found an item
      </Button>
    </div>
  )
  const dialogs = (
    <>
      <IssueDialog task={task} open={reporting} onOpenChange={setReporting} onReported={setIssue} />
      <FoundItemDialog open={finding} onOpenChange={setFinding} roomId={task.roomId} />
    </>
  )

  if (!isOpen(task)) {
    const total = task.standard.reduce((sum, line) => sum + line.qty, 0)
    const recorded = task.standard.reduce((sum, line) => sum + (task.consumables?.[line.itemKey] ?? 0), 0)
    return (
      <div data-slot="room-done" className="space-y-4">
        <div className="flex flex-col items-center gap-2 rounded-lg border border-border bg-surface px-4 py-6 text-center">
          <CircleCheck aria-hidden className="size-10 text-good" />
          <h1 className="text-xl font-semibold text-foreground">{`Room ${task.roomNumber} is done`}</h1>
          <p className="text-base text-muted-foreground">
            {task.status === 'done' ? 'Cleaned. The supervisor inspects it next.' : task.roomStatus === 'inspected' ? 'The room is clean and inspected: ready for a guest.' : task.roomStatus === 'occupied' ? 'Cleaned and recorded. The guest stays in the room.' : 'Cleaned and recorded.'}
          </p>
          {task.completedAt ? <p className="text-sm text-muted-foreground">{`Finished at ${formatTime(task.completedAt)}`}</p> : null}
        </div>
        {task.consumables ? (
          <Panel title="Consumables recorded" description={`${recorded} used · standard ${total}`}>
            <Consumables task={task} />
          </Panel>
        ) : null}
        {next ? (
          <Button onClick={() => onOpen(next.id)} className="h-11 w-full">{`Next room: ${next.roomNumber}`}</Button>
        ) : (
          <Button variant="outline" onClick={() => onOpen(null)} className="h-11 w-full">
            Back to my rooms
          </Button>
        )}
      </div>
    )
  }

  if (task.status === 'pending') {
    return (
      <div data-slot="room-task" data-step="start" className="space-y-4">
        <div className="space-y-3 rounded-lg border border-border bg-surface p-4">
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0">
              <h1 className="text-xl font-semibold text-foreground">{`Room ${task.roomNumber}`}</h1>
              <p className="text-base text-muted-foreground">{`${TASK_TYPE[task.type]} · ${task.roomTypeName} · floor ${task.floor}`}</p>
            </div>
            <StatusChip tone={TASK_STATUS.pending.tone} label={TASK_STATUS.pending.label} />
          </div>
          {task.priority ? <StatusChip tone="warn" label="A guest arrives to this room today" /> : null}
          <p className="text-sm text-muted-foreground">{`${countOf(steps.length, 'checklist step')} · ${countOf(amounts.length, 'consumable')} to record`}</p>
          <Button onClick={() => start.mutate()} disabled={start.isPending} className="h-11 w-full">
            Start cleaning
          </Button>
        </div>
        {extras}
        {dialogs}
      </div>
    )
  }

  return (
    <div data-slot="room-task" data-step={step} className="space-y-4">
      <p className="text-sm text-muted-foreground" aria-live="polite">{`Step ${step === 'checklist' ? 1 : 2} of 2 · ${step === 'checklist' ? 'Checklist' : 'Consumables'}`}</p>
      {step === 'checklist' ? (
        <ChecklistRun title={task.checklist?.name ?? TASK_TYPE[task.type]} subtitle={subtitle} items={steps} answers={checked} onAnswersChange={setChecked} onSubmit={() => setStep('consumables')} submitLabel="Continue to consumables" />
      ) : amounts.length > 0 ? (
        <>
          <ChecklistRun title="Consumables used" subtitle={`${subtitle} · the standard is filled in: change what differs`} items={amounts} answers={used} onAnswersChange={setUsed} onSubmit={complete.isPending ? undefined : () => complete.mutate()} submitLabel="Complete room" />
          {task.checklist ? (
            <Button variant="ghost" onClick={() => setStep('checklist')} disabled={complete.isPending} className="h-11 w-full">
              Back to the checklist
            </Button>
          ) : null}
        </>
      ) : (
        <Panel title="Consumables used" description="No standard is set for this room type: nothing to record.">
          <Button onClick={() => complete.mutate()} disabled={complete.isPending} className="h-11 w-full">
            Complete room
          </Button>
        </Panel>
      )}
      {issue ? <p className="text-sm text-muted-foreground">{`Issue reported: ${issue}`}</p> : null}
      {extras}
      {dialogs}
    </div>
  )
}

const PRIORITIES = [
  { value: 'low', label: 'Low: can wait a week' },
  { value: 'normal', label: 'Normal: within three days' },
  { value: 'high', label: 'High: within a day' },
  { value: 'urgent', label: 'Urgent: the room cannot be used' },
]

const issueSchema = z.object({
  title: z.string().trim().min(3, 'Say in a few words what is wrong.').max(80, 'Keep it under 80 characters.'),
  description: z.string().trim().max(300, 'Keep it under 300 characters.'),
  priority: z.enum(['low', 'normal', 'high', 'urgent']),
})
type IssueValues = z.infer<typeof issueSchema>

/** Report an issue: a fault in the room goes to Maintenance as a work order linked to the room. */
function IssueDialog({ task, open, onOpenChange, onReported }: { task: HousekeepingTaskView; open: boolean; onOpenChange: (open: boolean) => void; onReported: (title: string) => void }) {
  const { unitId, userName } = useUnit()
  const form = useForm<IssueValues>({ resolver: zodResolver(issueSchema), defaultValues: { title: '', description: '', priority: 'normal' } })
  const priority = useWatch({ control: form.control, name: 'priority' })
  return (
    <FormDialog
      open={open}
      onOpenChange={onOpenChange}
      title={`Report an issue in room ${task.roomNumber}`}
      description="Maintenance gets a work order for this room. You can go on cleaning."
      submitLabel="Report issue"
      form={form}
      onSubmit={async (values) => {
        const order = await reportMaintenanceFault({ unitId, title: values.title, description: values.description || undefined, priority: values.priority, roomId: task.roomId, by: userName })
        onReported(values.title)
        form.reset()
        toast.success(`${order.number} sent to Maintenance for room ${task.roomNumber}`)
      }}
    >
      <Field label="What is wrong" error={form.formState.errors.title?.message}>
        {(control) => <Input {...control} autoComplete="off" className="max-md:h-11" {...form.register('title')} />}
      </Field>
      <SelectField label="How urgent" value={priority} onChange={(value) => form.setValue('priority', value as IssueValues['priority'])} options={PRIORITIES} />
      <Field label="Details" error={form.formState.errors.description?.message} hint="Optional.">
        {(control) => <Textarea {...control} rows={2} {...form.register('description')} />}
      </Field>
    </FormDialog>
  )
}

const foundSchema = z.object({
  description: z.string().trim().min(3, 'Describe what was found.').max(80, 'Keep it under 80 characters.'),
  roomId: z.string(),
  storage: z.string().trim().max(60, 'Keep it under 60 characters.'),
})
type FoundValues = z.infer<typeof foundSchema>

/** Lost and found: whoever finds something registers it, with the room and where it is kept. */
function FoundItemDialog({ open, onOpenChange, roomId }: { open: boolean; onOpenChange: (open: boolean) => void; roomId?: string }) {
  const { unitId, userName } = useUnit()
  const rooms = useQuery({ queryKey: ['unit', unitId, 'maintenance-rooms'], queryFn: () => listMaintenanceRooms(unitId), enabled: open })
  const form = useForm<FoundValues>({ resolver: zodResolver(foundSchema), defaultValues: { description: '', roomId: roomId ?? NONE, storage: 'Housekeeping office' } })
  const room = useWatch({ control: form.control, name: 'roomId' })
  return (
    <FormDialog
      open={open}
      onOpenChange={onOpenChange}
      title="Register a found item"
      description="The item goes on the lost and found list until it is returned to its owner."
      submitLabel="Register item"
      form={form}
      onSubmit={async (values) => {
        const item = await registerLostItem({ unitId, description: values.description, roomId: values.roomId === NONE ? undefined : values.roomId, storage: values.storage, by: userName })
        form.reset()
        toast.success(`${item.description} registered in lost and found`)
      }}
    >
      <Field label="What was found" error={form.formState.errors.description?.message}>
        {(control) => <Input {...control} autoComplete="off" className="max-md:h-11" {...form.register('description')} />}
      </Field>
      <SelectField label="Where" value={room} onChange={(value) => form.setValue('roomId', value)} options={[{ value: NONE, label: 'Public area' }, ...(rooms.data ?? []).map((entry) => ({ value: entry.id, label: `Room ${entry.number}` }))]} />
      <Field label="Kept in" error={form.formState.errors.storage?.message}>
        {(control) => <Input {...control} autoComplete="off" className="max-md:h-11" {...form.register('storage')} />}
      </Field>
    </FormDialog>
  )
}
