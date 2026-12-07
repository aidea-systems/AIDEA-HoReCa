import { zodResolver } from '@hookform/resolvers/zod'
import { useMutation, useQuery } from '@tanstack/react-query'
import { Wrench } from 'lucide-react'
import { QRCodeSVG } from 'qrcode.react'
import { useState } from 'react'
import { useForm, useWatch } from 'react-hook-form'
import { Link } from 'react-router'
import { toast } from 'sonner'
import { z } from 'zod'

import type { MaintenanceConfig } from '@/core/packs'
import { demoNow, formatAge, formatDate, formatDateTime, formatMoney } from '@/core/format'
import { DataTable, EmptyState, KpiCard, PageHeader, RecordDrawer, StatusChip, SummaryFacts, type DataTableColumn, type Tone } from '@/design/patterns'
import { Button } from '@/design/ui/button'
import { Input } from '@/design/ui/input'
import { Textarea } from '@/design/ui/textarea'
import { getEquipment, listEquipment, listMaintenanceRooms, listWorkOrders, reportMaintenanceFault, setWorkOrderStatus, type EquipmentView, type WorkOrderView } from '@/data/repositories'

import { Field, FormDialog, ModuleTabs, NO_VALUE, SelectField, actionMessage, countOf, define, loadError, statusOf, useParamsUpdate, useRecordParam, useUnit } from '../shared'

const SOURCE = 'Work orders and the equipment register entered here'

const ORDER_STATUS: Record<WorkOrderView['status'], { label: string; tone: Tone }> = {
  open: { label: 'Open', tone: 'warn' },
  'in-progress': { label: 'In progress', tone: 'accent' },
  'waiting-parts': { label: 'Waiting for parts', tone: 'neutral' },
  done: { label: 'Done', tone: 'good' },
}
const PRIORITY: Record<WorkOrderView['priority'], { label: string; rank: number }> = {
  urgent: { label: 'Urgent', rank: 0 },
  high: { label: 'High', rank: 1 },
  normal: { label: 'Normal', rank: 2 },
  low: { label: 'Low', rank: 3 },
}
const EQUIPMENT_STATUS: Record<EquipmentView['status'], { label: string; tone: Tone }> = {
  'in-service': { label: 'In service', tone: 'good' },
  faulty: { label: 'Faulty', tone: 'warn' },
  'out-of-service': { label: 'Out of service', tone: 'bad' },
}

/**
 * Maintenance (spec 8.3): work orders, the equipment register, and "report a
 * fault", which also works on a phone. Equipment categories, the room link and
 * the code label come from the pack.
 */
export function Maintenance({ config }: { config: MaintenanceConfig }) {
  const { unitId, unitName, labelOf, may } = useUnit()
  const [recordId, setRecord] = useRecordParam()
  const [equipmentId, setEquipment] = useRecordParam('equipment')
  // "?report=<equipment>" is what a code label opens; "?report=new&room=<room>" comes from a room.
  const [reportParam] = useRecordParam('report')
  const [roomParam] = useRecordParam('room')
  const updateParams = useParamsUpdate()
  const [asked, setReporting] = useState<{ equipmentId?: string; roomId?: string } | null>(null)
  const reporting = asked ?? (reportParam ? { equipmentId: reportParam === NEW_REPORT ? undefined : reportParam, roomId: roomParam ?? undefined } : null)
  const closeReport = () => {
    setReporting(null)
    // Both in one navigation: two updates in one event would bring the first parameter back.
    if (reportParam || roomParam) updateParams({ report: null, room: null })
  }
  const orders = useQuery({ queryKey: ['unit', unitId, 'work-orders'], queryFn: () => listWorkOrders(unitId) })
  const equipment = useQuery({ queryKey: ['unit', unitId, 'equipment'], queryFn: () => listEquipment(unitId) })

  const rows = orders.data ?? []
  const now = demoNow()
  const open = rows.filter((order) => order.status !== 'done')
  const overdue = open.filter((order) => order.overdue)
  const faulty = (equipment.data ?? []).filter((entry) => entry.status !== 'in-service')
  const serviceDue = (equipment.data ?? []).filter((entry) => entry.serviceOverdue)
  const canReport = may('create', 'maintenance')

  return (
    <div data-slot="maintenance" className="space-y-6">
      <PageHeader
        title={labelOf('maintenance', 'Maintenance')}
        context={unitName}
        primaryAction={
          canReport ? (
            <Button onClick={() => setReporting({})} className="max-md:h-11">
              <Wrench aria-hidden />
              Report a fault
            </Button>
          ) : undefined
        }
      />

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <KpiCard label="Open work orders" value={orders.data ? String(open.length) : undefined} status={statusOf(orders)} error={loadError('The work orders', orders)} definition={define('Work orders that are open, in progress or waiting for parts.', SOURCE, now, 'Faults and preventive work.')} />
        <KpiCard
          label="Overdue"
          value={orders.data ? String(overdue.length) : undefined}
          status={statusOf(orders)}
          error={loadError('The work orders', orders)}
          definition={define('Open work orders whose due date has passed. A fault is due 4 hours after it is reported when urgent, 24 hours when high, 3 days when normal and 7 days when low.', SOURCE, now, 'Open work orders.')}
          footer={overdue[0] ? <p className="truncate text-sm text-muted-foreground">Oldest: {overdue[0].title}</p> : undefined}
        />
        <KpiCard label="Equipment not in service" value={equipment.data ? String(faulty.length) : undefined} status={statusOf(equipment)} error={loadError('The equipment', equipment)} definition={define('Equipment marked faulty or out of service.', SOURCE, now, `${countOf(equipment.data?.length ?? 0, 'piece')} of equipment on the register.`)} />
        <KpiCard label="Service overdue" value={equipment.data ? String(serviceDue.length) : undefined} status={statusOf(equipment)} error={loadError('The equipment', equipment)} definition={define('Equipment whose next planned service date has passed.', SOURCE, now, 'Equipment with a service plan.')} />
      </div>

      <ModuleTabs
        label="Maintenance views"
        tabs={[
          { id: 'orders', label: 'Work orders', count: open.length, content: <WorkOrders config={config} orders={orders} onOpen={setRecord} selected={recordId} /> },
          { id: 'equipment', label: 'Equipment', content: <EquipmentRegister config={config} equipment={equipment} onOpen={setEquipment} selected={equipmentId} /> },
        ]}
      />

      <WorkOrderDrawer order={rows.find((order) => order.id === recordId)} open={recordId !== null} loading={orders.isPending} config={config} onClose={() => setRecord(null)} />
      <EquipmentDrawer
        equipmentId={equipmentId}
        config={config}
        onClose={() => setEquipment(null)}
        onOpenOrder={(id) => updateParams({ equipment: null, record: id })}
        onReport={canReport ? (id) => setReporting({ equipmentId: id }) : undefined}
      />
      {canReport ? (
        <ReportFault
          key={`${reporting?.equipmentId ?? 'none'}:${reporting?.roomId ?? 'none'}`}
          open={reporting !== null}
          equipmentId={reporting?.equipmentId}
          roomId={reporting?.roomId}
          roomLabel={config.roomLink?.label}
          equipment={equipment.data ?? []}
          onOpenChange={(next) => (next ? undefined : closeReport())}
        />
      ) : null}
    </div>
  )
}

function WorkOrders({ config, orders, onOpen, selected }: { config: MaintenanceConfig; orders: { data?: WorkOrderView[]; isPending: boolean; isError: boolean; refetch: () => unknown }; onOpen: (id: string) => void; selected: string | null }) {
  const now = demoNow()
  const columns: DataTableColumn<WorkOrderView>[] = [
    {
      id: 'order',
      header: 'Work order',
      sortValue: (order) => order.title,
      cell: (order) => (
        <span className="block min-w-0">
          <span className="block truncate font-medium text-foreground">{order.title}</span>
          <span className="block truncate text-sm text-muted-foreground">
            {order.number} · {order.kind === 'fault' ? 'Fault' : 'Preventive'}
          </span>
        </span>
      ),
    },
    {
      id: 'equipment',
      header: config.roomLink ? `Equipment and ${config.roomLink.label.toLowerCase()}` : 'Equipment',
      hideOnPhone: true,
      sortValue: (order) => order.equipment?.name,
      cell: (order) => <span className="text-muted-foreground">{[order.equipment?.name, config.roomLink && order.roomNumber ? `${config.roomLink.label} ${order.roomNumber}` : order.equipment?.location].filter(Boolean).join(' · ') || NO_VALUE}</span>,
    },
    { id: 'priority', header: 'Priority', hideOnPhone: true, sortValue: (order) => PRIORITY[order.priority].rank, cell: (order) => PRIORITY[order.priority].label },
    { id: 'assignee', header: 'Assigned to', hideOnPhone: true, sortValue: (order) => order.assigneeName, cell: (order) => order.assigneeName ?? <span className="text-muted-foreground">Nobody yet</span> },
    {
      id: 'due',
      header: 'Due',
      sortValue: (order) => order.dueAt,
      cell: (order) => (order.status === 'done' ? <span className="text-muted-foreground">{formatDate(order.dueAt)}</span> : order.overdue ? <StatusChip tone="bad" label={`Overdue, ${formatAge(order.dueAt, now)}`} /> : formatDate(order.dueAt)),
    },
    { id: 'status', header: 'Status', sortValue: (order) => order.status, cell: (order) => <StatusChip tone={ORDER_STATUS[order.status].tone} label={ORDER_STATUS[order.status].label} /> },
  ]
  return (
    <DataTable
      label="Work orders"
      rows={orders.data ?? []}
      columns={columns}
      getRowId={(order) => order.id}
      searchText={(order) => `${order.title} ${order.number} ${order.equipment?.name ?? ''}`}
      searchPlaceholder="Search work orders"
      filters={[
        {
          id: 'status',
          label: 'Status',
          options: [{ value: 'overdue', label: 'Overdue' }, ...Object.entries(ORDER_STATUS).map(([value, entry]) => ({ value, label: entry.label }))],
          matches: (order, value) => (value === 'overdue' ? order.overdue : order.status === value),
        },
        { id: 'priority', label: 'Priority', options: Object.entries(PRIORITY).map(([value, entry]) => ({ value, label: entry.label })), matches: (order, value) => order.priority === value },
        { id: 'kind', label: 'Kind', options: [{ value: 'fault', label: 'Fault' }, { value: 'preventive', label: 'Preventive' }], matches: (order, value) => order.kind === value },
      ]}
      onRowClick={(order) => onOpen(order.id)}
      selectedRowId={selected ?? undefined}
      status={statusOf(orders)}
      error={loadError('The work orders', orders)}
      empty={{ title: 'No work orders', description: 'A work order is opened when a fault is reported or a service falls due.' }}
    />
  )
}

function EquipmentRegister({ config, equipment, onOpen, selected }: { config: MaintenanceConfig; equipment: { data?: EquipmentView[]; isPending: boolean; isError: boolean; refetch: () => unknown }; onOpen: (id: string) => void; selected: string | null }) {
  const rows = equipment.data ?? []
  // The pack's order first; a category it does not name follows.
  const categories = [...config.equipmentCategories.filter((category) => rows.some((entry) => entry.category === category)), ...[...new Set(rows.map((entry) => entry.category))].filter((category) => !config.equipmentCategories.includes(category)).sort()]
  const columns: DataTableColumn<EquipmentView>[] = [
    {
      id: 'equipment',
      header: 'Equipment',
      sortValue: (entry) => entry.name,
      cell: (entry) => (
        <span className="block min-w-0">
          <span className="block truncate font-medium text-foreground">{entry.name}</span>
          <span className="block truncate text-sm text-muted-foreground">{entry.category}</span>
        </span>
      ),
    },
    { id: 'location', header: config.roomLink ? config.roomLink.label : 'Location', hideOnPhone: true, sortValue: (entry) => entry.location, cell: (entry) => (config.roomLink && entry.roomNumber ? `${config.roomLink.label} ${entry.roomNumber}` : entry.location) },
    { id: 'serial', header: config.qrLabel ? 'Code label' : 'Serial number', hideOnPhone: true, cell: (entry) => <span className="text-muted-foreground">{entry.serial}</span> },
    { id: 'service', header: 'Next service', hideOnPhone: true, sortValue: (entry) => entry.nextServiceAt, cell: (entry) => (entry.serviceOverdue ? <StatusChip tone="warn" label={`Overdue since ${formatDate(entry.nextServiceAt)}`} /> : formatDate(entry.nextServiceAt)) },
    { id: 'open', header: 'Open work orders', align: 'right', sortValue: (entry) => entry.openWorkOrders, cell: (entry) => entry.openWorkOrders },
    { id: 'status', header: 'Status', sortValue: (entry) => entry.status, cell: (entry) => <StatusChip tone={EQUIPMENT_STATUS[entry.status].tone} label={EQUIPMENT_STATUS[entry.status].label} /> },
  ]
  return (
    <DataTable
      label="Equipment register"
      rows={rows}
      columns={columns}
      getRowId={(entry) => entry.id}
      searchText={(entry) => `${entry.name} ${entry.category} ${entry.location} ${entry.serial}`}
      searchPlaceholder="Search equipment"
      filters={[
        { id: 'category', label: 'Category', options: categories.map((category) => ({ value: category, label: category })), matches: (entry, value) => entry.category === value },
        { id: 'status', label: 'Status', options: Object.entries(EQUIPMENT_STATUS).map(([value, entry]) => ({ value, label: entry.label })), matches: (entry, value) => entry.status === value },
      ]}
      pageSize={12}
      onRowClick={(entry) => onOpen(entry.id)}
      selectedRowId={selected ?? undefined}
      status={statusOf(equipment)}
      error={loadError('The equipment register', equipment)}
      empty={{ title: 'No equipment on the register', description: 'Equipment appears here once it is recorded with its category and service plan.' }}
    />
  )
}

function WorkOrderDrawer({ order, open, loading, config, onClose }: { order: WorkOrderView | undefined; open: boolean; loading: boolean; config: MaintenanceConfig; onClose: () => void }) {
  const { may } = useUnit()
  const move = useMutation({
    mutationFn: (status: WorkOrderView['status']) => setWorkOrderStatus(order?.id ?? '', status),
    onSuccess: (moved) => toast.success(`${moved.number}: ${ORDER_STATUS[moved.status].label.toLowerCase()}`),
    onError: (error) => toast.error(actionMessage(error)),
  })
  const next: { status: WorkOrderView['status']; label: string }[] = !order || order.status === 'done' ? [] : [...(order.status === 'open' ? [{ status: 'in-progress' as const, label: 'Start work' }] : []), ...(order.status === 'in-progress' ? [{ status: 'waiting-parts' as const, label: 'Waiting for parts' }] : []), ...(order.status === 'waiting-parts' ? [{ status: 'in-progress' as const, label: 'Resume work' }] : []), { status: 'done' as const, label: 'Mark as done' }]

  return (
    <RecordDrawer
      open={open}
      onOpenChange={(value) => (value ? undefined : onClose())}
      title={order?.title ?? 'Work order'}
      subtitle={order ? `${order.number} · ${order.kind === 'fault' ? 'Fault' : 'Preventive'}` : undefined}
      chip={order ? <StatusChip tone={ORDER_STATUS[order.status].tone} label={ORDER_STATUS[order.status].label} /> : undefined}
      status={loading ? 'loading' : order ? 'ready' : 'empty'}
      empty={{ title: 'Work order not found', description: 'It may belong to another unit, or the demo data was reset.' }}
      summary={
        order ? (
          <div className="space-y-4">
            {order.overdue ? <StatusChip tone="bad" label={`Overdue since ${formatDateTime(order.dueAt)}`} /> : null}
            <SummaryFacts
              facts={[
                { label: 'Priority', value: PRIORITY[order.priority].label },
                { label: 'Due', value: formatDateTime(order.dueAt) },
                { label: 'Equipment', value: order.equipment?.name ?? 'None' },
                { label: config.roomLink ? config.roomLink.label : 'Location', value: (config.roomLink ? order.roomNumber : undefined) ?? order.equipment?.location ?? NO_VALUE },
                { label: 'Reported', value: `${formatDateTime(order.reportedAt)}` },
                { label: 'Reported by', value: order.reportedBy },
                { label: 'Assigned to', value: order.assigneeName ?? 'Nobody yet' },
                ...(order.completedAt ? [{ label: 'Completed', value: formatDateTime(order.completedAt) }] : []),
                ...(order.cost !== undefined ? [{ label: 'Cost', value: formatMoney(order.cost) }] : []),
              ]}
            />
            {order.description ? <p className="text-base text-foreground">{order.description}</p> : null}
          </div>
        ) : undefined
      }
      actions={
        order && next.length > 0 && may('edit', 'maintenance') ? (
          <div className="flex flex-wrap gap-2">
            {next.map((step, index) => (
              <Button key={step.status} variant={index === next.length - 1 ? 'default' : 'outline'} disabled={move.isPending} onClick={() => move.mutate(step.status)} className="max-md:h-11 max-md:flex-1">
                {step.label}
              </Button>
            ))}
          </div>
        ) : undefined
      }
    />
  )
}

function EquipmentDrawer({ equipmentId, config, onClose, onOpenOrder, onReport }: { equipmentId: string | null; config: MaintenanceConfig; onClose: () => void; onOpenOrder: (id: string) => void; onReport?: (equipmentId: string) => void }) {
  const query = useQuery({ queryKey: ['equipment', equipmentId], queryFn: () => getEquipment(equipmentId ?? ''), enabled: equipmentId !== null, retry: false })
  const entry = query.data
  return (
    <RecordDrawer
      open={equipmentId !== null}
      onOpenChange={(value) => (value ? undefined : onClose())}
      title={entry?.name ?? 'Equipment'}
      subtitle={entry ? `${entry.category} · ${entry.location}` : undefined}
      chip={entry ? <StatusChip tone={EQUIPMENT_STATUS[entry.status].tone} label={EQUIPMENT_STATUS[entry.status].label} /> : undefined}
      status={equipmentId === null ? 'ready' : (statusOf(query) ?? 'ready')}
      error={loadError('The equipment', query)}
      summary={
        entry ? (
          <SummaryFacts
            facts={[
              { label: config.qrLabel ? 'Code label' : 'Serial number', value: entry.serial },
              { label: 'Installed', value: formatDate(entry.installedAt) },
              { label: 'Next service', value: `${formatDate(entry.nextServiceAt)}${entry.serviceOverdue ? ' · overdue' : ''}` },
              { label: 'Open work orders', value: String(entry.openWorkOrders) },
              ...(config.roomLink && entry.roomNumber ? [{ label: config.roomLink.label, value: entry.roomNumber }] : []),
              ...(entry.monitored ? [{ label: 'Temperature range', value: `${entry.monitored.minC} to ${entry.monitored.maxC} °C, checked every ${entry.monitored.checkEveryHours} h` }] : []),
            ]}
          />
        ) : undefined
      }
      tabs={entry && config.qrLabel ? [{ id: 'label', label: 'Code label', content: <CodeLabel entry={entry} /> }] : undefined}
      history={
        entry ? (
          entry.workOrders.length > 0 ? (
            <ul className="divide-y divide-border">
              {entry.workOrders.map((order) => (
                <li key={order.id}>
                  <button type="button" onClick={() => onOpenOrder(order.id)} className="flex w-full items-center justify-between gap-3 py-2 text-left hover:bg-surface-muted max-md:min-h-11">
                    <span className="min-w-0">
                      <span className="block truncate text-base font-medium text-foreground">{order.title}</span>
                      <span className="block text-sm text-muted-foreground">
                        {order.number} · {formatDate(order.reportedAt)}
                      </span>
                    </span>
                    <StatusChip tone={ORDER_STATUS[order.status].tone} label={ORDER_STATUS[order.status].label} />
                  </button>
                </li>
              ))}
            </ul>
          ) : (
            <EmptyState size="sm" title="No work on record" description="Faults and services of this equipment appear here." />
          )
        ) : undefined
      }
      actions={
        entry && onReport ? (
          <Button variant="outline" onClick={() => onReport(entry.id)} className="max-md:h-11 max-md:w-full">
            <Wrench aria-hidden />
            Report a fault on this
          </Button>
        ) : undefined
      }
    />
  )
}

/**
 * The label that is stuck on the equipment. Scanning it with a phone opens
 * "report a fault" for this piece of equipment: the code holds that link.
 */
function CodeLabel({ entry }: { entry: EquipmentView }) {
  const { linkTo } = useUnit()
  const path = linkTo('maintenance', { report: entry.id })
  if (!path) return <EmptyState size="sm" title="No label" description="The label opens the fault report, which this role may not use." />
  const address = `${window.location.origin}${path}`
  return (
    <div data-slot="code-label" className="space-y-4">
      <div className="flex flex-wrap items-center gap-4 rounded-md border border-border bg-white p-4 text-neutral-950">
        <QRCodeSVG value={address} size={132} marginSize={0} title={`Code label for ${entry.name}`} />
        <div className="min-w-0 space-y-1">
          <p className="truncate text-base font-semibold">{entry.name}</p>
          <p className="text-sm">{entry.location}</p>
          <p className="font-mono text-sm">{entry.serial}</p>
          <p className="text-sm">Scan to report a fault</p>
        </div>
      </div>
      <p className="text-sm text-muted-foreground">Scanning the label with a phone opens the fault report for this equipment. The link below is the same address.</p>
      <div className="flex flex-wrap gap-2">
        <Button asChild variant="outline" className="max-md:h-11">
          <Link to={path}>Open what the label opens</Link>
        </Button>
        <Button variant="ghost" onClick={() => window.print()} className="max-md:h-11">
          Print
        </Button>
      </div>
    </div>
  )
}

const NEW_REPORT = 'new'
const NO_EQUIPMENT = 'none'
const NO_ROOM = 'none'
const faultSchema = z.object({
  title: z.string().trim().min(3, 'Say in a few words what is wrong.').max(80, 'Keep it under 80 characters.'),
  equipmentId: z.string(),
  roomId: z.string(),
  priority: z.enum(['low', 'normal', 'high', 'urgent']),
  description: z.string().trim().max(500, 'Keep the description under 500 characters.'),
})
type FaultValues = z.infer<typeof faultSchema>

function ReportFault({ open, equipmentId, roomId, roomLabel, equipment, onOpenChange }: { open: boolean; equipmentId?: string; roomId?: string; roomLabel?: string; equipment: EquipmentView[]; onOpenChange: (open: boolean) => void }) {
  const { unitId, userName } = useUnit()
  // Rooms are offered only where the pack ties faults to rooms.
  const rooms = useQuery({ queryKey: ['unit', unitId, 'maintenance-rooms'], queryFn: () => listMaintenanceRooms(unitId), enabled: roomLabel !== undefined })
  const form = useForm<FaultValues>({ resolver: zodResolver(faultSchema), defaultValues: { title: '', equipmentId: equipmentId ?? NO_EQUIPMENT, roomId: roomId ?? NO_ROOM, priority: 'normal', description: '' } })
  const errors = form.formState.errors
  const chosen = useWatch({ control: form.control, name: 'equipmentId' })
  const room = useWatch({ control: form.control, name: 'roomId' })
  const priority = useWatch({ control: form.control, name: 'priority' })
  return (
    <FormDialog
      open={open}
      onOpenChange={onOpenChange}
      title="Report a fault"
      description="A work order is opened and appears in the list and on the home screen."
      submitLabel="Report fault"
      form={form}
      onSubmit={async (values) => {
        const order = await reportMaintenanceFault({
          unitId,
          title: values.title,
          description: values.description,
          priority: values.priority,
          equipmentId: values.equipmentId === NO_EQUIPMENT ? undefined : values.equipmentId,
          roomId: values.roomId === NO_ROOM ? undefined : values.roomId,
          by: userName,
        })
        toast.success(`${order.number} opened, due ${formatDateTime(order.dueAt)}`)
      }}
    >
      <Field label="What is wrong?" error={errors.title?.message}>
        {(control) => <Input {...control} autoComplete="off" className="max-md:h-11" {...form.register('title')} />}
      </Field>
      <SelectField
        label="Equipment"
        value={chosen}
        onChange={(value) => form.setValue('equipmentId', value)}
        options={[{ value: NO_EQUIPMENT, label: 'Not a piece of equipment' }, ...equipment.map((entry) => ({ value: entry.id, label: `${entry.name} · ${entry.location}` }))]}
      />
      {roomLabel ? (
        <SelectField
          label={roomLabel}
          value={room}
          onChange={(value) => form.setValue('roomId', value)}
          options={[{ value: NO_ROOM, label: `Not in a ${roomLabel.toLowerCase()}` }, ...(rooms.data ?? []).map((entry) => ({ value: entry.id, label: `${roomLabel} ${entry.number} · floor ${entry.floor}` }))]}
        />
      ) : null}
      <SelectField
        label="Priority"
        value={priority}
        onChange={(value) => form.setValue('priority', value as FaultValues['priority'])}
        options={Object.entries(PRIORITY).map(([value, entry]) => ({ value, label: entry.label }))}
        hint="Urgent is due in 4 hours, high in a day, normal in 3 days, low in a week."
      />
      <Field label="Details" error={errors.description?.message}>
        {(control) => <Textarea {...control} rows={3} {...form.register('description')} />}
      </Field>
    </FormDialog>
  )
}
