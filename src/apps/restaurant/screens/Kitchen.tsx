import { zodResolver } from '@hookform/resolvers/zod'
import { useMutation, useQuery } from '@tanstack/react-query'
import { format, isSameDay } from 'date-fns'
import { CookingPot, Trash2 } from 'lucide-react'
import { useState } from 'react'
import { useForm, useWatch } from 'react-hook-form'
import { Link } from 'react-router'
import { toast } from 'sonner'
import { z } from 'zod'

import { demoNow, formatDate, formatDateTime, formatMoney, formatNumber, formatPercent } from '@/core/format'
import { ChecklistRun, DataTable, KpiCard, PageHeader, type ChecklistAnswers, type DataTableColumn } from '@/design/patterns'
import { Button } from '@/design/ui/button'
import { Input } from '@/design/ui/input'
import { getKitchenBoard, recordKitchenWaste, recordProduction, setPrepTaskDone, type KitchenBoardView } from '@/data/repositories'
import { BarList, Field, FormDialog, ModuleTabs, Panel, SelectField, actionMessage, countOf, define, loadError, quantity, statusOf, useUnit } from '@/modules/shared'

import { decimalNumber, toNumber, wholeNumber } from '@/modules/shared/forms'

const SOURCE = 'Prep, production and waste recorded here'
const WASTE_REASONS = ['Past its date', 'Spoiled', 'Dropped', 'Overproduction', 'Returned from the pass']

type Board = { data?: KitchenBoardView; isPending: boolean; isError: boolean; refetch: () => unknown }

/**
 * Kitchen (spec 8.6, Restaurant PRD 16): the stations, the prep list of the day
 * with what is done, and the record of what was produced and wasted. It is not
 * a kitchen display: no order arrives here, and no preparation time is shown
 * because none is measured.
 */
export function Kitchen() {
  const { unitId, unitName, labelOf, may } = useUnit()
  const [dialog, setDialog] = useState<'production' | 'waste' | null>(null)
  const now = demoNow()
  const canRecord = may('create', 'kitchen') || may('edit', 'kitchen')
  const board = useQuery({ queryKey: ['unit', unitId, 'kitchen'], queryFn: () => getKitchenBoard(unitId) })
  const view = board.data
  const today = (view?.production ?? []).filter((record) => isSameDay(record.at, now))
  const booked = (view?.covers ?? []).reduce((total, entry) => total + entry.booked, 0)
  const kpi = { status: statusOf(board), error: loadError('The kitchen', board) }

  return (
    <div data-slot="restaurant-kitchen" className="space-y-6">
      <PageHeader
        title={labelOf('kitchen', 'Kitchen')}
        context={`${unitName} · ${format(view?.date ?? now, 'EEEE')} ${formatDate(view?.date ?? now)}`}
        primaryAction={
          canRecord ? (
            <Button onClick={() => setDialog('production')} className="max-md:h-11">
              <CookingPot aria-hidden />
              Record production
            </Button>
          ) : undefined
        }
        menu={canRecord ? [{ label: 'Record waste', icon: Trash2, onSelect: () => setDialog('waste') }] : undefined}
      />

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <KpiCard
          label="Prep done"
          value={view && view.total > 0 ? `${view.done} of ${view.total}` : undefined}
          target={view && view.total > 0 ? { label: 'Prep list of today', progress: view.done / view.total } : undefined}
          {...kpi}
          empty={{ title: 'No prep list today' }}
          definition={define('Tasks of the prep list of today that are ticked off, across all stations.', SOURCE, view?.calculatedAt, 'The prep list is made for each business date.')}
        />
        <KpiCard
          label="Covers booked today"
          value={view ? formatNumber(booked) : undefined}
          {...kpi}
          definition={define('Guests of the reservations for today, to judge the prep against. Walk-ins come on top.', 'Reservations entered here and by the booking channels', view?.calculatedAt, 'Reservations that are not cancelled. Counts only: no guest details are shown here.')}
          footer={view && view.covers.length > 0 ? <p className="text-sm text-muted-foreground">{view.covers.map((entry) => `${entry.service} ${entry.booked}`).join(' · ')}</p> : undefined}
        />
        <KpiCard
          label="Batches produced today"
          value={view ? formatNumber(today.length) : undefined}
          {...kpi}
          definition={define('Batches of sub-recipes recorded as produced on the current business date.', SOURCE, view?.calculatedAt, 'Only what was recorded here: a batch that was made and not recorded is not counted.')}
          footer={today.length > 0 ? <p className="text-sm text-muted-foreground">{`${formatNumber(today.reduce((total, record) => total + record.portions, 0))} portions`}</p> : undefined}
        />
        <KpiCard
          label="Waste, 7 days"
          value={view ? formatMoney(view.wasteValue) : undefined}
          {...kpi}
          definition={define('Recorded waste of the last seven days, valued at the current cost of each item.', 'Waste recorded here and in stock', view?.calculatedAt, 'Waste that was not recorded shows up as stock variance at the next count, not here.')}
          footer={view ? <p className="text-sm text-muted-foreground">{countOf(view.waste.length, 'record')}</p> : undefined}
        />
      </div>

      <ModuleTabs
        label="Kitchen views"
        tabs={[
          { id: 'prep', label: 'Prep list', count: view ? view.total - view.done : undefined, content: <PrepList board={board} /> },
          { id: 'production', label: 'Production', content: <Production board={board} /> },
          { id: 'waste', label: 'Waste', content: <Waste board={board} /> },
        ]}
      />

      {canRecord && view ? (
        <>
          <ProductionDialog open={dialog === 'production'} batches={view.batches} onOpenChange={(open) => setDialog(open ? 'production' : null)} />
          <WasteDialog open={dialog === 'waste'} ingredients={view.ingredients} onOpenChange={(open) => setDialog(open ? 'waste' : null)} />
        </>
      ) : null}
    </div>
  )
}

/** The prep list on the shared ChecklistRun, a section per station, beside how far each station is. */
function PrepList({ board }: { board: Board }) {
  const { unitId, may, userName } = useUnit()
  // A tick shows at once; the list is read again when the change has been saved.
  const [ticked, setTicked] = useState<Record<string, boolean>>({})
  const editable = may('edit', 'kitchen')
  const view = board.data
  const tasks = (view?.stations ?? []).flatMap((station) => station.tasks)
  const doneOf = (id: string, done: boolean) => ticked[id] ?? done
  const tick = useMutation({
    mutationFn: (change: { id: string; done: boolean }) => setPrepTaskDone(unitId, change.id, change.done, userName),
    onError: (error, change) => {
      setTicked((current) => ({ ...current, [change.id]: !change.done }))
      toast.error(actionMessage(error))
    },
  })
  const answers: ChecklistAnswers = Object.fromEntries(tasks.map((task) => [task.id, { done: doneOf(task.id, task.done) }]))

  return (
    <div className="grid gap-4 xl:grid-cols-3">
      <ChecklistRun
        title="Prep list"
        subtitle={view ? `${formatDate(view.date)} · by station` : undefined}
        items={tasks.map((task) => ({
          id: task.id,
          label: `${task.name}, ${quantity(task.qty, task.unit)}`,
          hint: [task.recipe ? `Batch recipe: ${task.recipe.name}` : null, doneOf(task.id, task.done) && task.doneBy ? `Done by ${task.doneBy}` : null].filter(Boolean).join(' · ') || undefined,
          section: task.station,
          kind: 'check' as const,
        }))}
        answers={answers}
        onAnswersChange={(next) => {
          if (!editable) return
          const changed = tasks.find((task) => (next[task.id]?.done ?? false) !== doneOf(task.id, task.done))
          if (!changed) return
          const done = next[changed.id]?.done ?? false
          setTicked((current) => ({ ...current, [changed.id]: done }))
          tick.mutate({ id: changed.id, done })
        }}
        status={statusOf(board)}
        error={loadError('The prep list', board)}
        empty={{ title: 'No prep list today', description: 'The prep list of the day appears here by station.' }}
        className="xl:col-span-2"
      />
      <Panel title="Stations" description="How far the prep of each station is" status={statusOf(board) ?? (view?.stations.length === 0 ? 'empty' : undefined)} error={loadError('The stations', board)} empty={{ title: 'No stations are set up' }}>
        <BarList
          label="Prep done by station"
          rows={(view?.stations ?? []).map((station) => {
            const done = station.tasks.filter((task) => doneOf(task.id, task.done)).length
            return { id: station.name, label: station.name, value: station.total > 0 ? done / station.total : 0, note: `${done} of ${station.total} done` }
          })}
          format={(value) => formatPercent(value)}
          max={1}
        />
      </Panel>
    </div>
  )
}

type ProductionRow = KitchenBoardView['production'][number]
type WasteRow = KitchenBoardView['waste'][number]

function Production({ board }: { board: Board }) {
  const { linkTo } = useUnit()
  const recipes = linkTo('recipes')
  const columns: DataTableColumn<ProductionRow>[] = [
    { id: 'at', header: 'Produced', sortValue: (record) => record.at, cell: (record) => formatDateTime(record.at) },
    {
      id: 'batch',
      header: 'Batch',
      sortValue: (record) => record.recipe.name,
      cell: (record) =>
        recipes ? (
          <Link to={`${recipes}?record=${encodeURIComponent(record.recipe.id)}`} className="font-medium text-primary hover:underline">
            {record.recipe.name}
          </Link>
        ) : (
          <span className="font-medium text-foreground">{record.recipe.name}</span>
        ),
    },
    { id: 'portions', header: 'Portions', align: 'right', sortValue: (record) => record.portions, cell: (record) => formatNumber(record.portions) },
    { id: 'by', header: 'By', hideOnPhone: true, sortValue: (record) => record.by, cell: (record) => record.by },
  ]
  const batches = [...new Set((board.data?.production ?? []).map((record) => record.recipe.name))].sort()
  return (
    <DataTable
      label="Production record"
      rows={board.data?.production ?? []}
      columns={columns}
      getRowId={(record) => record.id}
      filters={[{ id: 'batch', label: 'Batch', options: batches.map((name) => ({ value: name, label: name })), matches: (record, value) => record.recipe.name === value }]}
      pageSize={12}
      status={statusOf(board)}
      error={loadError('The production record', board)}
      empty={{ title: 'Nothing was produced in the last week', description: 'A batch appears here when it is recorded, with its portions and who made it.' }}
    />
  )
}

function Waste({ board }: { board: Board }) {
  const { linkTo } = useUnit()
  const inventory = linkTo('inventory')
  const columns: DataTableColumn<WasteRow>[] = [
    { id: 'at', header: 'Recorded', sortValue: (record) => record.at, cell: (record) => formatDateTime(record.at) },
    {
      id: 'item',
      header: 'Item',
      sortValue: (record) => record.item.name,
      cell: (record) =>
        inventory ? (
          <Link to={`${inventory}?record=${encodeURIComponent(record.item.id)}`} className="font-medium text-primary hover:underline">
            {record.item.name}
          </Link>
        ) : (
          <span className="font-medium text-foreground">{record.item.name}</span>
        ),
    },
    { id: 'qty', header: 'Quantity', align: 'right', sortValue: (record) => record.qty, cell: (record) => quantity(record.qty, record.unit) },
    {
      id: 'value',
      header: 'At cost',
      align: 'right',
      sortValue: (record) => record.value,
      cell: (record) => formatMoney(record.value),
      definition: define('The quantity thrown away at the current cost of the item.', 'Waste recorded here and supplier prices', board.data?.calculatedAt, 'The last seven days.'),
    },
    { id: 'reason', header: 'Reason', hideOnPhone: true, sortValue: (record) => record.reason, cell: (record) => record.reason },
    { id: 'by', header: 'By', hideOnPhone: true, sortValue: (record) => record.by ?? '', cell: (record) => record.by ?? <span className="text-muted-foreground">Not recorded</span> },
  ]
  const reasons = [...new Set((board.data?.waste ?? []).map((record) => record.reason))].sort()
  return (
    <DataTable
      label="Waste record"
      rows={board.data?.waste ?? []}
      columns={columns}
      getRowId={(record) => record.id}
      searchText={(record) => `${record.item.name} ${record.reason}`}
      searchPlaceholder="Search waste"
      filters={[{ id: 'reason', label: 'Reason', options: reasons.map((reason) => ({ value: reason, label: reason })), matches: (record, value) => record.reason === value }]}
      pageSize={12}
      status={statusOf(board)}
      error={loadError('The waste record', board)}
      empty={{ title: 'No waste was recorded in the last week', description: 'Waste appears here when it is recorded, and leaves stock at the same moment.' }}
    />
  )
}

const productionSchema = z.object({ recipeId: z.string().min(1, 'Choose what was produced.'), portions: wholeNumber(1, 500, 'Enter the portions produced, between 1 and 500.') })
type ProductionValues = z.infer<typeof productionSchema>

function ProductionDialog({ open, batches, onOpenChange }: { open: boolean; batches: KitchenBoardView['batches']; onOpenChange: (open: boolean) => void }) {
  const { unitId, userName } = useUnit()
  const form = useForm<ProductionValues>({ resolver: zodResolver(productionSchema), defaultValues: { recipeId: '', portions: '' } })
  const errors = form.formState.errors
  const recipeId = useWatch({ control: form.control, name: 'recipeId' })
  return (
    <FormDialog
      open={open}
      onOpenChange={onOpenChange}
      title="Record production"
      description="The batch joins the production record with the time and your name. Stock is not changed: ingredients leave stock by the dishes sold."
      submitLabel="Record production"
      form={form}
      onSubmit={async (values) => {
        const made = await recordProduction({ unitId, recipeId: values.recipeId, portions: toNumber(values.portions), by: userName })
        toast.success(`${made.recipeName}: ${made.portions} portions recorded`)
      }}
    >
      <SelectField
        label="Batch recipe"
        value={recipeId}
        onChange={(value) => {
          form.setValue('recipeId', value, { shouldValidate: form.formState.isSubmitted })
          // One batch gives the yield of its recipe: a starting point, not a rule.
          form.setValue('portions', String(batches.find((batch) => batch.id === value)?.yield ?? ''))
        }}
        options={batches.map((batch) => ({ value: batch.id, label: batch.name }))}
        error={errors.recipeId?.message}
      />
      <Field label="Portions produced" error={errors.portions?.message}>
        {(control) => <Input {...control} inputMode="numeric" className="w-32 max-md:h-11" {...form.register('portions')} />}
      </Field>
    </FormDialog>
  )
}

const wasteSchema = z.object({ itemId: z.string().min(1, 'Choose what was thrown away.'), qty: decimalNumber('Enter the quantity as a number.'), reason: z.string().min(1, 'Choose a reason.') })
type WasteValues = z.infer<typeof wasteSchema>

function WasteDialog({ open, ingredients, onOpenChange }: { open: boolean; ingredients: KitchenBoardView['ingredients']; onOpenChange: (open: boolean) => void }) {
  const { unitId, userName } = useUnit()
  const form = useForm<WasteValues>({ resolver: zodResolver(wasteSchema), defaultValues: { itemId: '', qty: '', reason: '' } })
  const errors = form.formState.errors
  const [itemId, reason] = useWatch({ control: form.control, name: ['itemId', 'reason'] })
  const unit = ingredients.find((item) => item.id === itemId)?.unit
  return (
    <FormDialog
      open={open}
      onOpenChange={onOpenChange}
      title="Record waste"
      description="The quantity leaves stock as waste, at the cost of the item, with the reason and your name."
      submitLabel="Record waste"
      form={form}
      onSubmit={async (values) => {
        const wasted = await recordKitchenWaste({ unitId, itemId: values.itemId, qty: toNumber(values.qty), reason: values.reason, by: userName })
        toast.success(`${wasted.itemName}: ${formatMoney(wasted.value)} recorded as waste`)
      }}
    >
      <SelectField label="Item" value={itemId} onChange={(value) => form.setValue('itemId', value, { shouldValidate: form.formState.isSubmitted })} options={ingredients.map((item) => ({ value: item.id, label: item.name }))} error={errors.itemId?.message} />
      <Field label={unit ? `Quantity (${unit})` : 'Quantity'} error={errors.qty?.message}>
        {(control) => <Input {...control} inputMode="decimal" className="w-32 max-md:h-11" {...form.register('qty')} />}
      </Field>
      <SelectField label="Reason" value={reason} onChange={(value) => form.setValue('reason', value, { shouldValidate: form.formState.isSubmitted })} options={WASTE_REASONS.map((value) => ({ value, label: value }))} error={errors.reason?.message} />
    </FormDialog>
  )
}
