import { zodResolver } from '@hookform/resolvers/zod'
import { useMutation, useQuery } from '@tanstack/react-query'
import { endOfDay, isSameDay } from 'date-fns'
import { Check, ShieldCheck, Thermometer } from 'lucide-react'
import { Fragment, useState } from 'react'
import { useForm, useWatch } from 'react-hook-form'
import { toast } from 'sonner'
import { z } from 'zod'

import { demoNow, formatAge, formatDate, formatDateTime, formatNumber, formatTime } from '@/core/format'
import { DataTable, EmptyState, ErrorState, KpiCard, LoadingRegion, PageHeader, RecordDrawer, SkeletonRows, StatusChip, SummaryFacts, type DataTableColumn } from '@/design/patterns'
import { Button } from '@/design/ui/button'
import { Input } from '@/design/ui/input'
import { completeCleaningTask, getFoodSafety, getMenuStructure, listChecklistRuns, listProducts, recordTemperature, type CleaningTaskView, type ColdStorageView, type FoodSafetyView } from '@/data/repositories'
import { Field, FormDialog, ModuleTabs, SelectField, actionMessage, countOf, define, loadError, statusOf, useRecordParam, useUnit, wordsOf } from '@/modules/shared'
import { Checklists } from '@/modules/tasks/Checklists'

import { FOOD_SAFETY_CHECKLISTS } from '../config'
import { decimalNumber, toNumber } from '@/modules/shared/forms'

const SOURCE = 'Temperature readings, cleaning and checklists recorded here'
const range = (entry: { minC: number; maxC: number }) => `${entry.minC} to ${entry.maxC} °C`
/** The time alone for a moment of today; with its date on any other day. */
const clockOrDay = (at: Date, now: Date) => (isSameDay(at, now) ? formatTime(at) : formatDateTime(at))

type Safety = { data?: FoodSafetyView; isPending: boolean; isError: boolean; refetch: () => unknown }

/**
 * Food safety (spec 8.6, Restaurant PRD 18): temperature logs with an alert on
 * a reading out of range or a check that is late, the cleaning schedule,
 * food-safety checklists on the shared ChecklistRun, and the allergen matrix
 * of the menu. Allergen data is validated by authorized staff: the note is fixed.
 */
export function FoodSafety() {
  const { unitId, unitName, labelOf, may } = useUnit()
  const [recordId, setRecord] = useRecordParam()
  const [reading, setReading] = useState<{ open: boolean; equipmentId?: string }>({ open: false })
  const now = demoNow()
  const canRecord = may('create', 'food-safety') || may('edit', 'food-safety')

  const safety = useQuery({ queryKey: ['unit', unitId, 'food-safety'], queryFn: () => getFoodSafety(unitId) })
  const runs = useQuery({ queryKey: ['unit', unitId, 'checklist-runs'], queryFn: () => listChecklistRuns(unitId) })

  const view = safety.data
  const overdue = (view?.equipment ?? []).filter((entry) => entry.overdue)
  const excursions = (view?.logs ?? []).filter((log) => log.outOfRange)
  const cleaningDue = (view?.cleaning ?? []).filter((task) => task.dueAt <= endOfDay(now))
  const todays = (runs.data ?? []).filter((run) => run.kind === 'food-safety' && isSameDay(run.date, now))
  const kpi = { status: statusOf(safety), error: loadError('The food-safety records', safety) }

  return (
    <div data-slot="restaurant-food-safety" className="space-y-6">
      <PageHeader
        title={labelOf('food-safety', 'Food safety')}
        context={unitName}
        primaryAction={
          canRecord ? (
            <Button onClick={() => setReading({ open: true })} className="max-md:h-11">
              <Thermometer aria-hidden />
              Record temperature
            </Button>
          ) : undefined
        }
      />

      <p role="note" data-slot="allergen-note" className="flex items-start gap-2 rounded-lg border border-border bg-surface px-4 py-3 text-sm text-foreground">
        <ShieldCheck className="mt-0.5 size-4 shrink-0 text-muted-foreground" aria-hidden />
        <span>Allergen data is validated by authorized staff. What is shown here is the record they keep; the assistant is never the authority on whether a dish is safe for a guest.</span>
      </p>

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <KpiCard
          label="Checks overdue"
          value={view ? formatNumber(overdue.length) : undefined}
          {...kpi}
          definition={define('Cold storage whose temperature has not been read within its checking interval.', SOURCE, view?.calculatedAt, 'Every monitored fridge and freezer of this restaurant.')}
          footer={overdue.length > 0 ? <StatusChip size="sm" tone="bad" label={overdue.map((entry) => entry.name).join(', ')} /> : undefined}
        />
        <KpiCard
          label="Out of range, 7 days"
          value={view ? formatNumber(excursions.length) : undefined}
          {...kpi}
          definition={define('Readings of the last seven days outside the acceptable range of their equipment.', SOURCE, view?.calculatedAt, 'Each one carries the corrective action that was recorded with it.')}
          footer={view ? <p className="text-sm text-muted-foreground">{`of ${countOf(view.logs.length, 'reading')}`}</p> : undefined}
        />
        <KpiCard
          label="Cleaning due today"
          value={view ? formatNumber(cleaningDue.length) : undefined}
          {...kpi}
          definition={define('Tasks of the cleaning schedule that fall due by the end of today, those already late included.', SOURCE, view?.calculatedAt, 'Daily, weekly and monthly tasks, each counted from when it was last done.')}
          footer={cleaningDue.some((task) => task.overdue) ? <StatusChip size="sm" tone="warn" label={`${cleaningDue.filter((task) => task.overdue).length} late`} /> : undefined}
        />
        <KpiCard
          label="Checklists today"
          value={runs.data ? `${todays.filter((run) => run.status === 'completed').length} of ${todays.length} done` : undefined}
          status={statusOf(runs)}
          error={loadError('The checklists', runs)}
          definition={define('Food-safety checklists due on the current business date and how many are completed.', SOURCE, now, 'Opening, service and closing checklists are run under Tasks.')}
        />
      </div>

      <ModuleTabs
        label="Food-safety views"
        tabs={[
          { id: 'temperature', label: 'Temperature', count: overdue.length, content: <ColdStorage safety={safety} onOpen={setRecord} selected={recordId} /> },
          { id: 'cleaning', label: 'Cleaning', count: cleaningDue.length, content: <Cleaning safety={safety} /> },
          { id: 'checklists', label: 'Checklists', count: todays.filter((run) => run.status !== 'completed').length, content: <Checklists config={FOOD_SAFETY_CHECKLISTS} runs={runs} module="food-safety" /> },
          { id: 'allergens', label: 'Allergen matrix', content: <AllergenMatrix /> },
        ]}
      />

      <EquipmentDrawer
        equipment={(view?.equipment ?? []).find((entry) => entry.id === recordId)}
        logs={(view?.logs ?? []).filter((log) => log.equipmentId === recordId)}
        open={recordId !== null}
        loading={safety.isPending}
        onRecord={canRecord ? (equipmentId) => setReading({ open: true, equipmentId }) : undefined}
        onClose={() => setRecord(null)}
      />
      {canRecord && view ? <ReadingDialog key={reading.equipmentId ?? 'any'} open={reading.open} equipment={view.equipment} equipmentId={reading.equipmentId} onOpenChange={(open) => setReading((current) => ({ ...current, open }))} /> : null}
    </div>
  )
}

function ColdStorage({ safety, onOpen, selected }: { safety: Safety; onOpen: (id: string) => void; selected: string | null }) {
  const now = demoNow()
  const columns: DataTableColumn<ColdStorageView>[] = [
    {
      id: 'equipment',
      header: 'Equipment',
      sortValue: (entry) => entry.name,
      cell: (entry) => (
        <span className="block min-w-0">
          <span className="block truncate font-medium text-foreground">{entry.name}</span>
          <span className="block truncate text-sm text-muted-foreground">{entry.location}</span>
        </span>
      ),
    },
    { id: 'range', header: 'Acceptable', hideOnPhone: true, cell: (entry) => range(entry) },
    {
      id: 'reading',
      header: 'Last reading',
      align: 'right',
      sortValue: (entry) => entry.last?.valueC,
      cell: (entry) => (entry.last ? entry.outOfRange ? <StatusChip tone="bad" label={`${entry.last.valueC} °C, out of range`} /> : `${entry.last.valueC} °C` : <span className="text-muted-foreground">None</span>),
    },
    { id: 'checked', header: 'Checked', hideOnPhone: true, sortValue: (entry) => entry.last?.at, cell: (entry) => (entry.last ? `${formatAge(entry.last.at, now)} · ${entry.last.by}` : <span className="text-muted-foreground">Never</span>) },
    {
      id: 'due',
      header: 'Next check',
      sortValue: (entry) => entry.dueAt,
      cell: (entry) => (entry.overdue && entry.dueAt ? <StatusChip tone="bad" label={`Overdue since ${clockOrDay(entry.dueAt, now)}`} /> : entry.dueAt ? `By ${clockOrDay(entry.dueAt, now)}` : 'Now'),
      definition: define('The last reading plus the checking interval of the equipment.', SOURCE, safety.data?.calculatedAt, 'A check is overdue once that moment has passed.'),
    },
  ]
  return (
    <DataTable
      label="Cold storage"
      rows={safety.data?.equipment ?? []}
      columns={columns}
      getRowId={(entry) => entry.id}
      filters={[
        {
          id: 'state',
          label: 'State',
          options: [
            { value: 'overdue', label: 'Check overdue' },
            { value: 'out', label: 'Out of range' },
            { value: 'fine', label: 'In order' },
          ],
          matches: (entry, value) => (value === 'overdue' ? entry.overdue : value === 'out' ? entry.outOfRange : !entry.overdue && !entry.outOfRange),
        },
      ]}
      pageSize={12}
      onRowClick={(entry) => onOpen(entry.id)}
      selectedRowId={selected ?? undefined}
      status={statusOf(safety)}
      error={loadError('The temperature logs', safety)}
      empty={{ title: 'No cold storage is monitored', description: 'Fridges and freezers appear here once the equipment register marks them as monitored.' }}
    />
  )
}

function Cleaning({ safety }: { safety: Safety }) {
  const { unitId, may, userName } = useUnit()
  const now = demoNow()
  const canEdit = may('edit', 'food-safety')
  const complete = useMutation({
    mutationFn: (task: CleaningTaskView) => completeCleaningTask(unitId, task.id, userName),
    onSuccess: (task) => toast.success(`${task.task}: done, next due ${formatDate(task.dueAt)}`),
    onError: (error) => toast.error(actionMessage(error)),
  })
  const columns: DataTableColumn<CleaningTaskView>[] = [
    {
      id: 'task',
      header: 'Task',
      sortValue: (task) => task.task,
      cell: (task) => (
        <span className="block min-w-0">
          <span className="block truncate font-medium text-foreground">{task.task}</span>
          <span className="block truncate text-sm text-muted-foreground">{task.area}</span>
        </span>
      ),
    },
    { id: 'frequency', header: 'Frequency', hideOnPhone: true, sortValue: (task) => task.frequency, cell: (task) => wordsOf(task.frequency) },
    { id: 'done', header: 'Last done', hideOnPhone: true, sortValue: (task) => task.lastDoneAt, cell: (task) => `${formatDateTime(task.lastDoneAt)} · ${task.by}` },
    {
      id: 'due',
      header: 'Next due',
      sortValue: (task) => task.dueAt,
      cell: (task) => (task.overdue ? <StatusChip tone="bad" label={`Overdue, ${formatAge(task.dueAt, now)}`} /> : isSameDay(task.dueAt, now) ? <StatusChip tone="warn" label={`Today, ${formatTime(task.dueAt)}`} /> : formatDate(task.dueAt)),
    },
    ...(canEdit
      ? [
          {
            id: 'action',
            header: 'Record',
            cell: (task: CleaningTaskView) => (
              <Button variant="outline" size="sm" disabled={complete.isPending} onClick={() => complete.mutate(task)} className="max-md:h-11">
                <Check aria-hidden />
                Done
              </Button>
            ),
          },
        ]
      : []),
  ]
  const areas = [...new Set((safety.data?.cleaning ?? []).map((task) => task.area))].sort()
  return (
    <DataTable
      label="Cleaning schedule"
      rows={safety.data?.cleaning ?? []}
      columns={columns}
      getRowId={(task) => task.id}
      filters={[
        { id: 'area', label: 'Area', options: areas.map((area) => ({ value: area, label: area })), matches: (task, value) => task.area === value },
        { id: 'frequency', label: 'Frequency', options: ['daily', 'weekly', 'monthly'].map((value) => ({ value, label: wordsOf(value) })), matches: (task, value) => task.frequency === value },
      ]}
      pageSize={12}
      status={statusOf(safety)}
      error={loadError('The cleaning schedule', safety)}
      empty={{ title: 'No cleaning schedule yet', description: 'Tasks appear here with how often they are due and who did them last.' }}
    />
  )
}

function EquipmentDrawer({ equipment, logs, open, loading, onRecord, onClose }: { equipment: ColdStorageView | undefined; logs: FoodSafetyView['logs']; open: boolean; loading: boolean; onRecord?: (equipmentId: string) => void; onClose: () => void }) {
  const { linkTo } = useUnit()
  const register = equipment ? linkTo('maintenance', { record: equipment.id }) : null
  return (
    <RecordDrawer
      open={open}
      onOpenChange={(next) => (next ? undefined : onClose())}
      title={equipment?.name ?? 'Cold storage'}
      subtitle={equipment?.location}
      chip={equipment ? equipment.overdue ? <StatusChip tone="bad" label="Check overdue" /> : equipment.outOfRange ? <StatusChip tone="bad" label="Out of range" /> : <StatusChip tone="good" label="In order" /> : undefined}
      status={loading ? 'loading' : equipment ? 'ready' : 'empty'}
      empty={{ title: 'Equipment not found', description: 'It may not be monitored, or the demo data was reset.' }}
      fullPageHref={register ?? undefined}
      summary={
        equipment ? (
          <div className="space-y-4">
            <SummaryFacts
              facts={[
                { label: 'Acceptable range', value: range(equipment) },
                { label: 'Checked every', value: `${equipment.checkEveryHours} hours` },
                { label: 'Last reading', value: equipment.last ? `${equipment.last.valueC} °C · ${formatDateTime(equipment.last.at)}` : 'None' },
                { label: 'Read by', value: equipment.last?.by ?? '—' },
                { label: 'Next check', value: equipment.dueAt ? formatDateTime(equipment.dueAt) : 'Now' },
              ]}
            />
            <section aria-label="Readings of the last seven days" className="space-y-2">
              <h3 className="text-sm font-medium text-foreground">{`Readings, last 7 days (${logs.length})`}</h3>
              <ul className="divide-y divide-border rounded-lg border border-border">
                {logs.slice(0, 14).map((log) => (
                  <li key={log.id} className="space-y-1 px-3 py-2">
                    <div className="flex items-center justify-between gap-3 text-sm">
                      <span className="text-muted-foreground">{`${formatDateTime(log.at)} · ${log.by}`}</span>
                      {log.outOfRange ? <StatusChip size="sm" tone="bad" label={`${log.valueC} °C`} /> : <span className="font-medium text-foreground">{`${log.valueC} °C`}</span>}
                    </div>
                    {log.action ? <p className="text-sm text-foreground">{`Corrective action: ${log.action}`}</p> : null}
                  </li>
                ))}
              </ul>
            </section>
          </div>
        ) : undefined
      }
      actions={
        equipment && onRecord ? (
          <Button onClick={() => onRecord(equipment.id)} className="max-md:h-11 max-md:w-full">
            <Thermometer aria-hidden />
            Record temperature
          </Button>
        ) : undefined
      }
    />
  )
}

const readingSchema = z.object({
  equipmentId: z.string().min(1, 'Choose the equipment.'),
  value: decimalNumber('Enter the reading as a number.'),
  action: z.string().trim().max(160, 'Keep it under 160 characters.'),
})
type ReadingValues = z.infer<typeof readingSchema>

function ReadingDialog({ open, equipment, equipmentId, onOpenChange }: { open: boolean; equipment: ColdStorageView[]; equipmentId?: string; onOpenChange: (open: boolean) => void }) {
  const { unitId, userName } = useUnit()
  const form = useForm<ReadingValues>({ resolver: zodResolver(readingSchema), defaultValues: { equipmentId: equipmentId ?? '', value: '', action: '' } })
  const errors = form.formState.errors
  const [chosenId, value] = useWatch({ control: form.control, name: ['equipmentId', 'value'] })
  const chosen = equipment.find((entry) => entry.id === chosenId)
  const typed = value.trim() === '' ? null : toNumber(value)
  const out = chosen !== undefined && typed !== null && Number.isFinite(typed) && (typed < chosen.minC || typed > chosen.maxC)
  return (
    <FormDialog
      open={open}
      onOpenChange={onOpenChange}
      title="Record temperature"
      description="The reading joins the log with the time and your name. A reading out of range needs the corrective action that was taken."
      submitLabel="Record reading"
      form={form}
      onSubmit={async (values) => {
        const log = await recordTemperature({ unitId, equipmentId: values.equipmentId, valueC: toNumber(values.value), action: values.action, by: userName })
        if (log.outOfRange) toast.warning(`${log.equipmentName}: ${log.valueC} °C is out of range; the corrective action is on record`)
        else toast.success(`${log.equipmentName}: ${log.valueC} °C recorded`)
      }}
    >
      <SelectField label="Equipment" value={chosenId} onChange={(next) => form.setValue('equipmentId', next, { shouldValidate: form.formState.isSubmitted })} options={equipment.map((entry) => ({ value: entry.id, label: `${entry.name} · ${entry.location}` }))} error={errors.equipmentId?.message} />
      <Field label="Reading (°C)" error={errors.value?.message} hint={chosen ? `Acceptable: ${range(chosen)}.` : undefined}>
        {(control) => <Input {...control} inputMode="decimal" className="w-32 max-md:h-11" {...form.register('value')} />}
      </Field>
      {out ? <StatusChip tone="bad" label="Out of range: say what was done" /> : null}
      <Field label="Corrective action" error={errors.action?.message} hint={out ? 'Required for this reading.' : 'Only for a reading out of range.'}>
        {(control) => <Input {...control} autoComplete="off" className="max-md:h-11" {...form.register('action')} />}
      </Field>
    </FormDialog>
  )
}

/** Dishes down, allergens across. A mark means the allergen is declared for the dish. */
function AllergenMatrix() {
  const { unitId } = useUnit()
  const products = useQuery({ queryKey: ['unit', unitId, 'products', 28], queryFn: () => listProducts(unitId, 28) })
  // The sections come in the order of the menu; until that has loaded, in the order of the catalogue.
  const structure = useQuery({ queryKey: ['unit', unitId, 'menu-structure'], queryFn: () => getMenuStructure(unitId) })
  const [section, setSection] = useState('')

  if (products.isPending) {
    return (
      <LoadingRegion label="Loading the allergen matrix" className="rounded-lg border border-border bg-surface">
        <SkeletonRows rows={6} />
      </LoadingRegion>
    )
  }
  if (products.isError) return <ErrorState {...loadError('The allergen matrix', products)} />
  const rows = products.data.products
  if (rows.length === 0) return <EmptyState title="No dishes yet" description="The matrix appears once the POS import has delivered the menu." />

  const allergens = [...new Set(rows.flatMap((product) => product.allergens))].sort()
  const inCatalogue = [...new Set(rows.map((product) => product.category))]
  const onMenu = (structure.data?.sections ?? []).map((entry) => entry.name).filter((name) => inCatalogue.includes(name))
  const sections = [...onMenu, ...inCatalogue.filter((name) => !onMenu.includes(name))]
  const shown = sections.filter((name) => section === '' || name === section)
  return (
    <div data-slot="allergen-matrix" className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-sm text-muted-foreground">{`${countOf(rows.length, 'dish', 'dishes')}, ${countOf(allergens.length, 'allergen')} declared. An empty cell means none is on record, not that the dish is free of it.`}</p>
        <div className="w-48">
          <SelectField label="Section" value={section || 'all'} onChange={(value) => setSection(value === 'all' ? '' : value)} options={[{ value: 'all', label: 'All sections' }, ...sections.map((name) => ({ value: name, label: name }))]} />
        </div>
      </div>
      {/* Positioned, so the visually hidden words of the cells scroll with the table and do not widen the page. */}
      <div className="relative overflow-x-auto rounded-lg border border-border bg-surface">
        <table className="w-full min-w-[720px] border-collapse text-sm">
          <caption className="sr-only">Allergens declared by dish</caption>
          <thead>
            <tr className="border-b border-border">
              <th scope="col" className="sticky left-0 z-10 bg-surface px-3 py-2 text-left font-medium text-muted-foreground">
                Dish
              </th>
              {allergens.map((allergen) => (
                <th key={allergen} scope="col" className="px-1.5 py-2 text-center text-xs font-medium text-muted-foreground">
                  {wordsOf(allergen)}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {shown.map((name) => (
              <Fragment key={name}>
                <tr className="border-b border-border bg-surface-muted">
                  <th scope="colgroup" colSpan={allergens.length + 1} className="sticky left-0 px-3 py-1.5 text-left text-xs font-medium text-muted-foreground">
                    {name}
                  </th>
                </tr>
                {rows
                  .filter((product) => product.category === name)
                  .map((product) => (
                    <tr key={product.id} className="border-b border-border last:border-b-0">
                      <th scope="row" className="sticky left-0 z-10 bg-surface px-3 py-1.5 text-left font-normal whitespace-nowrap text-foreground">
                        {product.name}
                      </th>
                      {allergens.map((allergen) => (
                        <td key={allergen} className="px-1.5 py-1.5 text-center">
                          {product.allergens.includes(allergen) ? (
                            <>
                              <Check className="mx-auto size-4 text-foreground" aria-hidden />
                              <span className="sr-only">Contains {wordsOf(allergen).toLowerCase()}</span>
                            </>
                          ) : null}
                        </td>
                      ))}
                    </tr>
                  ))}
              </Fragment>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  )
}
