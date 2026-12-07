import { zodResolver } from '@hookform/resolvers/zod'
import { useMutation, useQuery } from '@tanstack/react-query'
import { isSameDay } from 'date-fns'
import { MessageSquarePlus, Plus, ShieldAlert } from 'lucide-react'
import { useState } from 'react'
import { useForm, useWatch } from 'react-hook-form'
import { toast } from 'sonner'
import { z } from 'zod'

import type { TasksConfig } from '@/core/packs'
import { demoNow, formatAge, formatDateTime } from '@/core/format'
import { DataTable, KpiCard, PageHeader, RecordDrawer, StatusChip, SummaryFacts, type DataTableColumn, type Tone } from '@/design/patterns'
import { Button } from '@/design/ui/button'
import { Input } from '@/design/ui/input'
import { addTask, listChecklistRuns, listHandovers, listIncidents, listTasks, setTaskStatus, type TaskView } from '@/data/repositories'

import { Field, FormDialog, ModuleTabs, SelectField, actionMessage, countOf, define, loadError, statusOf, useRecordParam, useUnit, wordsOf } from '../shared'
import { Checklists } from './Checklists'
import { Handover, HandoverDialog } from './Handover'
import { IncidentDialog, Incidents } from './Incidents'

const SOURCE = 'Tasks, checklists, incidents and handover notes entered here'
const STATUS: Record<TaskView['status'], { label: string; tone: Tone }> = {
  open: { label: 'Open', tone: 'warn' },
  'in-progress': { label: 'In progress', tone: 'accent' },
  done: { label: 'Done', tone: 'good' },
}
const PRIORITY: Record<TaskView['priority'], { label: string; rank: number }> = { high: { label: 'High', rank: 0 }, normal: { label: 'Normal', rank: 1 }, low: { label: 'Low', rank: 2 } }

/**
 * Tasks (spec 8.3): my tasks, checklists on the shared ChecklistRun, incidents
 * and the shift handover. Checklist kinds, incident categories, which of them
 * are restricted and the shifts come from the pack.
 */
export function Tasks({ config }: { config: TasksConfig }) {
  const { unitId, unitName, labelOf, may, sees, userId } = useUnit()
  const [recordId, setRecord] = useRecordParam()
  const [dialog, setDialog] = useState<'task' | 'incident' | 'handover' | null>(null)
  const includeRestricted = sees('security-incident')
  const kinds = config.checklistKinds.map((entry) => entry.kind)

  const tasks = useQuery({ queryKey: ['unit', unitId, 'tasks', userId], queryFn: () => listTasks(unitId, { userId }) })
  const runs = useQuery({ queryKey: ['unit', unitId, 'checklist-runs'], queryFn: () => listChecklistRuns(unitId) })
  const incidents = useQuery({ queryKey: ['unit', unitId, 'incidents', includeRestricted], queryFn: () => listIncidents(unitId, { includeRestricted }), enabled: config.incidents })
  const handovers = useQuery({ queryKey: ['unit', unitId, 'handovers'], queryFn: () => listHandovers(unitId) })

  const rows = tasks.data ?? []
  const now = demoNow()
  const open = rows.filter((task) => task.status !== 'done')
  const mine = open.filter((task) => task.mine)
  const overdue = open.filter((task) => task.overdue)
  const today = (runs.data ?? []).filter((run) => kinds.includes(run.kind) && isSameDay(run.date, now))
  const openIncidents = (incidents.data ?? []).filter((incident) => incident.status !== 'closed')
  const unread = (handovers.data ?? []).filter((note) => !note.acknowledgedBy)
  const canAdd = may('create', 'tasks') || may('edit', 'tasks')
  const departments = [...new Set(rows.map((task) => task.department))].sort()

  return (
    <div data-slot="tasks" className="space-y-6">
      <PageHeader
        title={labelOf('tasks', 'Tasks')}
        context={unitName}
        primaryAction={
          canAdd ? (
            <Button onClick={() => setDialog('task')} className="max-md:h-11">
              <Plus aria-hidden />
              Add task
            </Button>
          ) : undefined
        }
        menu={
          canAdd
            ? [...(config.incidents ? [{ label: 'Report an incident', icon: ShieldAlert, onSelect: () => setDialog('incident') }] : []), { label: 'Write a handover note', icon: MessageSquarePlus, onSelect: () => setDialog('handover') }]
            : undefined
        }
      />

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <KpiCard
          label="Open tasks"
          value={tasks.data ? String(open.length) : undefined}
          status={statusOf(tasks)}
          error={loadError('The tasks', tasks)}
          definition={define('Tasks that are open or in progress, whoever they are assigned to.', SOURCE, now, 'All departments of this unit.')}
          footer={tasks.data ? <p className="text-sm text-muted-foreground">{mine.length === 0 ? 'None assigned to you' : `${mine.length} assigned to you`}</p> : undefined}
        />
        <KpiCard label="Overdue" value={tasks.data ? String(overdue.length) : undefined} status={statusOf(tasks)} error={loadError('The tasks', tasks)} definition={define('Open tasks whose due time has passed.', SOURCE, now, 'Open and in-progress tasks.')} />
        <KpiCard
          label="Checklists today"
          value={runs.data ? `${today.filter((run) => run.status === 'completed').length} of ${today.length} done` : undefined}
          status={statusOf(runs)}
          error={loadError('The checklists', runs)}
          definition={define('Checklists due on the current business date and how many of them are completed.', SOURCE, now, config.checklistKinds.map((entry) => entry.label).join(', ') + '.')}
          footer={today.some((run) => run.flagged > 0) ? <StatusChip size="sm" tone="warn" label="A reading is out of range" /> : undefined}
        />
        {config.incidents ? (
          <KpiCard label="Open incidents" value={incidents.data ? String(openIncidents.length) : undefined} status={statusOf(incidents)} error={loadError('The incidents', incidents)} definition={define('Incidents that are open or under review.', SOURCE, now, includeRestricted ? 'All categories.' : 'Categories your role may see.')} />
        ) : (
          <KpiCard label="Handover notes unread" value={handovers.data ? String(unread.length) : undefined} status={statusOf(handovers)} error={loadError('The handover notes', handovers)} definition={define('Handover notes the shift that took over has not marked as read.', SOURCE, now, 'All notes on record.')} />
        )}
      </div>

      <ModuleTabs
        label="Task views"
        tabs={[
          { id: 'tasks', label: 'Tasks', count: mine.length, content: <TaskList tasks={tasks} departments={departments} onOpen={setRecord} selected={recordId} /> },
          { id: 'checklists', label: 'Checklists', count: today.filter((run) => run.status !== 'completed').length, content: <Checklists config={config} runs={runs} /> },
          ...(config.incidents ? [{ id: 'incidents', label: 'Incidents', count: openIncidents.length, content: <Incidents incidents={incidents} restricted={config.restrictedCategories} /> }] : []),
          { id: 'handover', label: 'Handover', count: unread.length, content: <Handover notes={handovers} onWrite={canAdd ? () => setDialog('handover') : undefined} /> },
        ]}
      />

      <TaskDrawer task={rows.find((task) => task.id === recordId)} open={recordId !== null} loading={tasks.isPending} onClose={() => setRecord(null)} />
      {canAdd ? (
        <>
          <AddTask open={dialog === 'task'} departments={departments} onOpenChange={(next) => setDialog(next ? 'task' : null)} />
          {config.incidents ? <IncidentDialog open={dialog === 'incident'} config={config} onOpenChange={(next) => setDialog(next ? 'incident' : null)} /> : null}
          <HandoverDialog open={dialog === 'handover'} shifts={config.handoverShifts} onOpenChange={(next) => setDialog(next ? 'handover' : null)} />
        </>
      ) : null}
    </div>
  )
}

function TaskList({ tasks, departments, onOpen, selected }: { tasks: { data?: TaskView[]; isPending: boolean; isError: boolean; refetch: () => unknown }; departments: string[]; onOpen: (id: string) => void; selected: string | null }) {
  const now = demoNow()
  // The reader's own open tasks come first; the repository already puts open before done and the soonest due on top.
  const rows = [...(tasks.data ?? [])].sort((a, b) => Number(a.status === 'done') - Number(b.status === 'done') || Number(b.mine) - Number(a.mine))
  const columns: DataTableColumn<TaskView>[] = [
    {
      id: 'task',
      header: 'Task',
      sortValue: (task) => task.title,
      cell: (task) => (
        <span className="block min-w-0">
          <span className="block truncate font-medium text-foreground">{task.title}</span>
          <span className="block truncate text-sm text-muted-foreground">
            {task.department}
            {task.source === 'manual' ? '' : ` · from ${wordsOf(task.source).toLowerCase()}`}
          </span>
        </span>
      ),
    },
    { id: 'assignee', header: 'Assigned to', hideOnPhone: true, sortValue: (task) => task.assigneeName, cell: (task) => (task.mine ? <StatusChip tone="accent" label="You" /> : (task.assigneeName ?? <span className="text-muted-foreground">Nobody yet</span>)) },
    { id: 'priority', header: 'Priority', hideOnPhone: true, sortValue: (task) => PRIORITY[task.priority].rank, cell: (task) => PRIORITY[task.priority].label },
    { id: 'due', header: 'Due', sortValue: (task) => task.dueAt, cell: (task) => (task.overdue ? <StatusChip tone="bad" label={`Overdue, ${formatAge(task.dueAt, now)}`} /> : <span className={task.status === 'done' ? 'text-muted-foreground' : undefined}>{formatDateTime(task.dueAt)}</span>) },
    { id: 'status', header: 'Status', sortValue: (task) => task.status, cell: (task) => <StatusChip tone={STATUS[task.status].tone} label={STATUS[task.status].label} /> },
  ]
  return (
    <DataTable
      label="Tasks"
      rows={rows}
      columns={columns}
      getRowId={(task) => task.id}
      searchText={(task) => `${task.title} ${task.department} ${task.assigneeName ?? ''}`}
      searchPlaceholder="Search tasks"
      filters={[
        {
          id: 'whose',
          label: 'Assigned to',
          options: [
            { value: 'mine', label: 'Me' },
            { value: 'nobody', label: 'Nobody yet' },
          ],
          matches: (task, value) => (value === 'mine' ? task.mine : task.assigneeName === undefined),
        },
        { id: 'status', label: 'Status', options: [{ value: 'overdue', label: 'Overdue' }, ...Object.entries(STATUS).map(([value, entry]) => ({ value, label: entry.label }))], matches: (task, value) => (value === 'overdue' ? task.overdue : task.status === value) },
        { id: 'department', label: 'Department', options: departments.map((department) => ({ value: department, label: department })), matches: (task, value) => task.department === value },
      ]}
      pageSize={12}
      onRowClick={(task) => onOpen(task.id)}
      selectedRowId={selected ?? undefined}
      status={statusOf(tasks)}
      error={loadError('The tasks', tasks)}
      empty={{ title: 'No tasks', description: 'Tasks appear here when someone adds one, or when a checklist, an incident or a handover note asks for a follow-up.' }}
    />
  )
}

function TaskDrawer({ task, open, loading, onClose }: { task: TaskView | undefined; open: boolean; loading: boolean; onClose: () => void }) {
  const { may, userId } = useUnit()
  const move = useMutation({
    mutationFn: (status: TaskView['status']) => setTaskStatus(task?.id ?? '', status, { userId }),
    onSuccess: (moved) => toast.success(`${moved.title}: ${STATUS[moved.status].label.toLowerCase()}`),
    onError: (error) => toast.error(actionMessage(error)),
  })
  const steps: { status: TaskView['status']; label: string }[] = !task ? [] : task.status === 'done' ? [{ status: 'open', label: 'Open again' }] : [...(task.status === 'open' ? [{ status: 'in-progress' as const, label: 'Start' }] : []), { status: 'done' as const, label: 'Mark as done' }]
  return (
    <RecordDrawer
      open={open}
      onOpenChange={(next) => (next ? undefined : onClose())}
      title={task?.title ?? 'Task'}
      subtitle={task?.department}
      chip={task ? <StatusChip tone={STATUS[task.status].tone} label={STATUS[task.status].label} /> : undefined}
      status={loading ? 'loading' : task ? 'ready' : 'empty'}
      empty={{ title: 'Task not found', description: 'It may belong to another unit, or the demo data was reset.' }}
      summary={
        task ? (
          <div className="space-y-4">
            {task.overdue ? <StatusChip tone="bad" label={`Overdue since ${formatDateTime(task.dueAt)}`} /> : null}
            <SummaryFacts
              facts={[
                { label: 'Assigned to', value: task.mine ? 'You' : (task.assigneeName ?? 'Nobody yet') },
                { label: 'Priority', value: PRIORITY[task.priority].label },
                { label: 'Due', value: formatDateTime(task.dueAt) },
                { label: 'Added', value: formatDateTime(task.createdAt) },
                { label: 'Comes from', value: task.source === 'manual' ? 'Added by hand' : wordsOf(task.source) },
                ...(task.completedAt ? [{ label: 'Done', value: formatDateTime(task.completedAt) }] : []),
              ]}
            />
            {task.detail ? <p className="text-base text-foreground">{task.detail}</p> : null}
          </div>
        ) : undefined
      }
      actions={
        task && may('edit', 'tasks') ? (
          <div className="flex flex-wrap gap-2">
            {steps.map((step, index) => (
              <Button key={step.status} variant={index === steps.length - 1 && step.status === 'done' ? 'default' : 'outline'} disabled={move.isPending} onClick={() => move.mutate(step.status)} className="max-md:h-11 max-md:flex-1">
                {step.label}
              </Button>
            ))}
          </div>
        ) : undefined
      }
    />
  )
}

const DUE = [
  { value: '2', label: 'In 2 hours' },
  { value: '8', label: 'By the end of the shift' },
  { value: '24', label: 'Tomorrow' },
  { value: '72', label: 'In 3 days' },
  { value: '168', label: 'In a week' },
]
const taskSchema = z.object({
  title: z.string().trim().min(3, 'Say in a few words what has to be done.').max(80, 'Keep it under 80 characters.'),
  department: z.string().min(1, 'Choose a department.'),
  priority: z.enum(['low', 'normal', 'high']),
  due: z.string(),
})
type TaskValues = z.infer<typeof taskSchema>

function AddTask({ open, departments, onOpenChange }: { open: boolean; departments: string[]; onOpenChange: (open: boolean) => void }) {
  const { unitId, userId } = useUnit()
  const form = useForm<TaskValues>({ resolver: zodResolver(taskSchema), defaultValues: { title: '', department: '', priority: 'normal', due: '8' } })
  const errors = form.formState.errors
  const [department, priority, due] = useWatch({ control: form.control, name: ['department', 'priority', 'due'] })
  return (
    <FormDialog
      open={open}
      onOpenChange={onOpenChange}
      title="Add task"
      description={`The task joins the list. ${countOf(departments.length, 'department')} to choose from.`}
      submitLabel="Add task"
      form={form}
      onSubmit={async (values) => {
        const task = await addTask({ unitId, title: values.title, department: values.department, priority: values.priority, dueInHours: Number(values.due), userId })
        toast.success(`Task added, due ${formatDateTime(task.dueAt)}`)
      }}
    >
      <Field label="What has to be done?" error={errors.title?.message}>
        {(control) => <Input {...control} autoComplete="off" className="max-md:h-11" {...form.register('title')} />}
      </Field>
      <SelectField label="Department" value={department} onChange={(value) => form.setValue('department', value, { shouldValidate: form.formState.isSubmitted })} options={departments.map((department) => ({ value: department, label: department }))} error={errors.department?.message} />
      <SelectField label="Priority" value={priority} onChange={(value) => form.setValue('priority', value as TaskValues['priority'])} options={Object.entries(PRIORITY).map(([value, entry]) => ({ value, label: entry.label }))} />
      <SelectField label="Due" value={due} onChange={(value) => form.setValue('due', value)} options={DUE} />
    </FormDialog>
  )
}
