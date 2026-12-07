import { zodResolver } from '@hookform/resolvers/zod'
import { useMutation, useQuery } from '@tanstack/react-query'
import { PackageCheck } from 'lucide-react'
import { useForm, useWatch } from 'react-hook-form'
import { Link } from 'react-router'
import { toast } from 'sonner'
import { z } from 'zod'

import type { ProcurementConfig } from '@/core/packs'
import { demoNow, formatDate, formatDateTime, formatMoney } from '@/core/format'
import { ApprovalBar, DataTable, EmptyState, KpiCard, PageHeader, RecordDrawer, StatusChip, SummaryFacts, type ApprovalDecision, type DataTableColumn } from '@/design/patterns'
import { Button } from '@/design/ui/button'
import { Checkbox } from '@/design/ui/checkbox'
import { Input } from '@/design/ui/input'
import { Label } from '@/design/ui/label'
import { decidePurchaseOrder, getOrderQuotes, listPurchaseOrders, listPurchaseRequests, receivePurchaseOrder, type PurchaseOrderView, type PurchaseRequestView } from '@/data/repositories'

import { Field, ModuleTabs, NO_VALUE, actionMessage, countOf, define, loadError, quantity, statusOf, useRecordParam, useUnit, wholeMoney } from '../shared'
import { ORDER_STATUS, REQUEST_STATUS, isOnOrder } from './labels'

const SOURCE = 'Purchase orders and requests entered here'
const OUTCOMES: Record<ApprovalDecision, 'approved' | 'rejected' | 'changes-requested'> = { approve: 'approved', reject: 'rejected', 'request-changes': 'changes-requested' }
const DECISIONS = { approved: 'approve', rejected: 'reject', 'changes-requested': 'request-changes' } as const
const DAY = 86_400_000

/**
 * Procurement (spec 8.3): purchase requests and orders, the order with its
 * approval and goods receipt. Approval limits and the temperature asked for at
 * receiving come from the pack.
 */
export function Procurement({ config }: { config: ProcurementConfig }) {
  const { unitId, unitName, labelOf } = useUnit()
  const [recordId, setRecord] = useRecordParam()
  const orders = useQuery({ queryKey: ['unit', unitId, 'purchase-orders'], queryFn: () => listPurchaseOrders({ unitIds: [unitId] }) })
  const requests = useQuery({ queryKey: ['unit', unitId, 'purchase-requests'], queryFn: () => listPurchaseRequests(unitId) })

  const rows = orders.data ?? []
  const now = demoNow()
  const waiting = rows.filter((order) => order.status === 'awaiting-approval')
  const onOrder = rows.filter(isOnOrder)
  const due = onOrder.filter((order) => order.expectedAt.getTime() <= now.getTime() + 7 * DAY)
  const late = onOrder.filter((order) => order.expectedAt.getTime() < now.getTime())
  const month = rows.filter((order) => order.createdAt.getTime() >= now.getTime() - 30 * DAY && order.status !== 'rejected' && order.status !== 'draft')
  const total = (list: PurchaseOrderView[]) => list.reduce((sum, order) => sum + order.total, 0)

  return (
    <div data-slot="procurement" className="space-y-6">
      <PageHeader title={labelOf('procurement', 'Procurement')} context={unitName} />

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <KpiCard
          label="Awaiting approval"
          value={orders.data ? countOf(waiting.length, 'order') : undefined}
          status={statusOf(orders)}
          error={loadError('The purchase orders', orders)}
          definition={define('Purchase orders that have been raised and wait for someone with the right to approve them.', SOURCE, now, 'All orders of this unit.')}
          footer={waiting.length > 0 ? <p className="text-sm text-muted-foreground">{wholeMoney(total(waiting))} in total</p> : undefined}
        />
        <KpiCard
          label="On order"
          value={orders.data ? wholeMoney(total(onOrder)) : undefined}
          status={statusOf(orders)}
          error={loadError('The purchase orders', orders)}
          definition={define('The value of orders that are approved or sent to the supplier and not yet received.', SOURCE, now, `${countOf(onOrder.length, 'order')}. Prices are those agreed on the order, without VAT.`)}
        />
        <KpiCard
          label="Deliveries due in 7 days"
          value={orders.data ? countOf(due.length, 'delivery', 'deliveries') : undefined}
          status={statusOf(orders)}
          error={loadError('The purchase orders', orders)}
          definition={define('Orders on their way whose expected delivery date is within the next seven days, or already past.', SOURCE, now, 'Approved and sent orders.')}
          footer={late.length > 0 ? <StatusChip size="sm" tone="warn" label={`${late.length} past the expected date`} /> : undefined}
        />
        <KpiCard
          label="Ordered, last 30 days"
          value={orders.data ? wholeMoney(total(month)) : undefined}
          status={statusOf(orders)}
          error={loadError('The purchase orders', orders)}
          definition={define('The value of all orders raised in the last 30 days, without drafts and rejected orders.', SOURCE, now, `${countOf(month.length, 'order')}.`)}
        />
      </div>

      <ModuleTabs
        label="Procurement views"
        tabs={[
          { id: 'orders', label: 'Orders', count: waiting.length, content: <Orders orders={orders} onOpen={setRecord} selected={recordId} /> },
          { id: 'requests', label: 'Requests', count: requests.data?.filter((request) => request.status === 'open').length, content: <Requests requests={requests} onOpenOrder={setRecord} /> },
        ]}
      />

      <OrderDrawer order={rows.find((order) => order.id === recordId)} open={recordId !== null} loading={orders.isPending} config={config} onClose={() => setRecord(null)} />
    </div>
  )
}

function Orders({ orders, onOpen, selected }: { orders: { data?: PurchaseOrderView[]; isPending: boolean; isError: boolean; refetch: () => unknown }; onOpen: (id: string) => void; selected: string | null }) {
  // What needs a decision comes first, then what is on its way, then the rest; newest first inside each.
  const rows = [...(orders.data ?? [])].sort((a, b) => ORDER_STATUS[a.status].rank - ORDER_STATUS[b.status].rank || b.createdAt.getTime() - a.createdAt.getTime())
  const suppliers = [...new Set(rows.map((order) => order.supplierName))].sort()
  const statuses = [...new Set(rows.map((order) => order.status))]
  const columns: DataTableColumn<PurchaseOrderView>[] = [
    { id: 'number', header: 'Order', sortValue: (order) => order.number, cell: (order) => <span className="font-medium text-foreground">{order.number}</span> },
    { id: 'supplier', header: 'Supplier', sortValue: (order) => order.supplierName, cell: (order) => order.supplierName },
    { id: 'created', header: 'Raised', hideOnPhone: true, sortValue: (order) => order.createdAt, cell: (order) => formatDate(order.createdAt) },
    { id: 'by', header: 'Raised by', hideOnPhone: true, sortValue: (order) => order.createdBy, cell: (order) => order.createdBy },
    { id: 'expected', header: 'Expected', hideOnPhone: true, sortValue: (order) => order.expectedAt, cell: (order) => formatDate(order.expectedAt) },
    { id: 'total', header: 'Total', align: 'right', sortValue: (order) => order.total, cell: (order) => formatMoney(order.total) },
    { id: 'status', header: 'Status', sortValue: (order) => ORDER_STATUS[order.status].rank, cell: (order) => <StatusChip tone={ORDER_STATUS[order.status].tone} label={ORDER_STATUS[order.status].label} /> },
  ]
  return (
    <DataTable
      label="Purchase orders"
      rows={rows}
      columns={columns}
      getRowId={(order) => order.id}
      searchText={(order) => `${order.number} ${order.supplierName} ${order.createdBy}`}
      searchPlaceholder="Search orders"
      filters={[
        { id: 'status', label: 'Status', options: statuses.map((status) => ({ value: status, label: ORDER_STATUS[status].label })), matches: (order, value) => order.status === value },
        { id: 'supplier', label: 'Supplier', options: suppliers.map((supplier) => ({ value: supplier, label: supplier })), matches: (order, value) => order.supplierName === value },
      ]}
      onRowClick={(order) => onOpen(order.id)}
      selectedRowId={selected ?? undefined}
      status={statusOf(orders)}
      error={loadError('The purchase orders', orders)}
      empty={{ title: 'No purchase orders yet', description: 'Orders appear here once a request has been turned into one.' }}
    />
  )
}

function Requests({ requests, onOpenOrder }: { requests: { data?: PurchaseRequestView[]; isPending: boolean; isError: boolean; refetch: () => unknown }; onOpenOrder: (id: string) => void }) {
  const columns: DataTableColumn<PurchaseRequestView>[] = [
    { id: 'at', header: 'Requested', sortValue: (request) => request.requestedAt, cell: (request) => formatDate(request.requestedAt) },
    { id: 'by', header: 'By', sortValue: (request) => request.requestedBy, cell: (request) => <span className="font-medium text-foreground">{request.requestedBy}</span> },
    { id: 'reason', header: 'Reason', hideOnPhone: true, cell: (request) => <span className="text-muted-foreground">{request.reason}</span> },
    {
      id: 'lines',
      header: 'Items',
      hideOnPhone: true,
      cell: (request) => (
        <span className="text-muted-foreground">
          {request.lines.slice(0, 2).map((line) => `${line.name} ${quantity(line.qty, line.unit)}`).join(', ')}
          {request.lines.length > 2 ? ` and ${request.lines.length - 2} more` : ''}
        </span>
      ),
    },
    {
      id: 'order',
      header: 'Order',
      cell: (request) =>
        request.order ? (
          <button
            type="button"
            onClick={(event) => {
              event.stopPropagation()
              onOpenOrder(request.order?.id ?? '')
            }}
            className="font-medium text-primary hover:underline"
          >
            {request.order.number}
          </button>
        ) : (
          NO_VALUE
        ),
    },
    { id: 'status', header: 'Status', sortValue: (request) => request.status, cell: (request) => <StatusChip tone={REQUEST_STATUS[request.status].tone} label={REQUEST_STATUS[request.status].label} /> },
  ]
  return (
    <DataTable
      label="Purchase requests"
      rows={requests.data ?? []}
      columns={columns}
      getRowId={(request) => request.id}
      filters={[{ id: 'status', label: 'Status', options: Object.entries(REQUEST_STATUS).map(([value, entry]) => ({ value, label: entry.label })), matches: (request, value) => request.status === value }]}
      status={statusOf(requests)}
      error={loadError('The purchase requests', requests)}
      empty={{ title: 'No purchase requests', description: 'What the team asks to be bought appears here before it becomes an order.' }}
    />
  )
}

function OrderDrawer({ order, open, loading, config, onClose }: { order: PurchaseOrderView | undefined; open: boolean; loading: boolean; config: ProcurementConfig; onClose: () => void }) {
  const { may, userName, linkTo } = useUnit()
  const decide = useMutation({
    mutationFn: (input: { outcome: 'approved' | 'rejected' | 'changes-requested'; comment: string }) => decidePurchaseOrder(order?.id ?? '', { outcome: input.outcome, by: userName, comment: input.comment }),
    onSuccess: (decided) => toast.success(`${decided.number} ${ORDER_STATUS[decided.status].label.toLowerCase()}`),
    onError: (error) => toast.error(actionMessage(error)),
  })
  const status = order ? ORDER_STATUS[order.status] : undefined
  const canApprove = may('approve', 'procurement')
  const suppliers = order ? linkTo('procurement/suppliers', { record: order.supplierId }) : null
  // The limits are shown, not enforced: who holds which role in production is decided on the server.
  const limit = order ? config.approvalLimits.find((entry) => entry.upTo === null || order.total <= entry.upTo) : undefined

  return (
    <RecordDrawer
      open={open}
      onOpenChange={(next) => (next ? undefined : onClose())}
      title={order ? order.number : 'Purchase order'}
      subtitle={order ? order.supplierName : undefined}
      chip={status ? <StatusChip tone={status.tone} label={status.label} /> : undefined}
      status={loading ? 'loading' : order ? 'ready' : 'empty'}
      empty={{ title: 'Purchase order not found', description: 'It may belong to another unit, or the demo data was reset.' }}
      summary={
        order ? (
          <div className="space-y-4">
            <SummaryFacts
              facts={[
                { label: 'Total', value: formatMoney(order.total) },
                { label: 'Lines', value: countOf(order.lines.length, 'line') },
                { label: 'Raised', value: `${formatDate(order.createdAt)} · ${order.createdBy}` },
                { label: 'Expected', value: formatDate(order.expectedAt) },
                { label: 'Supplier', value: suppliers ? <Link to={suppliers} className="text-primary hover:underline">{order.supplierName}</Link> : order.supplierName },
                ...(limit ? [{ label: 'Approval level', value: limit.upTo === null ? limit.role : `${limit.role}, up to ${wholeMoney(limit.upTo)}` }] : []),
              ]}
            />
            {order.note ? <p className="text-base text-foreground">{order.note}</p> : null}
            {order.decision ? (
              <ApprovalBar
                subject={`purchase order ${order.number}`}
                onDecide={() => undefined}
                outcome={{ decision: DECISIONS[order.decision.outcome], comment: order.decision.comment ?? '', by: order.decision.by, at: formatDateTime(order.decision.at) }}
              />
            ) : order.status === 'awaiting-approval' && canApprove ? (
              <ApprovalBar subject={`purchase order ${order.number}`} onDecide={async (result) => void (await decide.mutateAsync({ outcome: OUTCOMES[result.decision], comment: result.comment }))} />
            ) : order.status === 'awaiting-approval' ? (
              <p className="text-sm text-muted-foreground">Waiting for approval by someone with the right to approve orders.</p>
            ) : null}
          </div>
        ) : undefined
      }
      tabs={
        order
          ? [
              {
                id: 'lines',
                label: 'Lines',
                content: (
                  <ul className="divide-y divide-border">
                    {order.lines.map((line) => (
                      <li key={line.itemId} className="flex items-start justify-between gap-3 py-2">
                        <span className="min-w-0">
                          <span className="block truncate text-base font-medium text-foreground">{line.name}</span>
                          <span className="block text-sm text-muted-foreground">
                            {quantity(line.qty, line.unit)} at {formatMoney(line.price)}
                          </span>
                        </span>
                        <span className="shrink-0 text-base text-foreground">{formatMoney(line.amount)}</span>
                      </li>
                    ))}
                  </ul>
                ),
              },
              ...(config.quoteComparison ? [{ id: 'quotes', label: 'Quotes', content: <Quotes key={order.id} order={order} requiredFrom={config.quoteComparison.requiredFrom} /> }] : []),
              { id: 'receipt', label: 'Goods receipt', content: <GoodsReceipt key={order.id} order={order} config={config} /> },
            ]
          : []
      }
    />
  )
}

/** The quotes an order was compared on (a pack switches the tab on and sets the value from which quotes are needed). */
function Quotes({ order, requiredFrom }: { order: PurchaseOrderView; requiredFrom: number }) {
  const query = useQuery({ queryKey: ['purchase-order', order.id, 'quotes'], queryFn: () => getOrderQuotes(order.id) })
  const quotes = query.data?.quotes ?? []
  const needed = order.total >= requiredFrom
  if (query.isPending) return <p className="text-sm text-muted-foreground">Loading the quotes…</p>
  if (query.isError) return <EmptyState size="sm" title="The quotes could not be loaded" description="Close the order and open it again." />
  return (
    <div data-slot="quote-comparison" className="space-y-3">
      <p className="text-sm text-muted-foreground">
        {needed ? `Orders of ${wholeMoney(requiredFrom)} or more are compared on at least two quotes.` : `Quotes are needed from ${wholeMoney(requiredFrom)}. This order is below that, so a comparison is optional.`}
      </p>
      {needed && quotes.length < 2 ? <StatusChip tone="warn" label="Only one quote on record" /> : null}
      <ul className="divide-y divide-border">
        {quotes.map((quote) => (
          <li key={quote.supplierId} className="flex items-start justify-between gap-3 py-2">
            <span className="min-w-0">
              <span className="flex flex-wrap items-center gap-2">
                <span className="truncate text-base font-medium text-foreground">{quote.supplierName}</span>
                {quote.chosen ? <StatusChip tone="accent" label="Chosen" /> : null}
                {quote.lowest ? <StatusChip tone="good" label="Lowest" /> : null}
              </span>
              <span className="block text-sm text-muted-foreground">
                Delivers in {countOf(quote.leadTimeDays, 'day')} · pays in {quote.paymentTermsDays} days · {Math.round(quote.onTime * 100)}% on time
              </span>
            </span>
            <span className="shrink-0 text-right">
              <span className="block text-base text-foreground">{formatMoney(quote.total)}</span>
              {quote.chosen ? null : <span className="block text-sm text-muted-foreground">{quote.difference >= 0 ? `${formatMoney(quote.total - order.total)} more` : `${formatMoney(order.total - quote.total)} less`}</span>}
            </span>
          </li>
        ))}
      </ul>
      {query.data?.reason ? <p className="text-sm text-foreground">Not the lowest quote: {query.data.reason}</p> : null}
    </div>
  )
}

const receiptSchema = z.object({ complete: z.boolean(), temperature: z.string().trim().refine((value) => value === '' || Number.isFinite(Number(value.replace(',', '.'))), 'Enter the temperature as a number.') })

function GoodsReceipt({ order, config }: { order: PurchaseOrderView; config: ProcurementConfig }) {
  const { may, userName } = useUnit()
  const form = useForm<z.infer<typeof receiptSchema>>({ resolver: zodResolver(receiptSchema), defaultValues: { complete: true, temperature: '' } })
  const complete = useWatch({ control: form.control, name: 'complete' })
  const receive = useMutation({
    mutationFn: (values: z.infer<typeof receiptSchema>) =>
      receivePurchaseOrder(order.id, { by: userName, complete: values.complete, temperatureC: values.temperature === '' ? undefined : Number(values.temperature.replace(',', '.')) }),
    onSuccess: (received) => toast.success(`${received.number} received and booked into stock`),
    onError: (error) => toast.error(actionMessage(error)),
  })
  const asked = config.receivingTemperature

  if (order.receipt) {
    const warm = asked && order.receipt.temperatureC !== undefined && order.receipt.temperatureC > asked.maxC
    return (
      <div className="space-y-3">
        <SummaryFacts
          facts={[
            { label: 'Received', value: formatDateTime(order.receipt.at) },
            { label: 'Received by', value: order.receipt.by },
            { label: 'Delivery', value: order.receipt.complete ? 'Complete' : 'Incomplete' },
            ...(order.receipt.temperatureC !== undefined ? [{ label: asked?.label ?? 'Delivery temperature', value: `${order.receipt.temperatureC} °C` }] : []),
          ]}
        />
        {warm ? <StatusChip tone="bad" label={`Above ${asked.maxC} °C at delivery`} /> : null}
        <p className="text-sm text-muted-foreground">The quantities on the order were booked into stock as receipts.</p>
      </div>
    )
  }
  if (!isOnOrder(order)) {
    return <EmptyState size="sm" icon={PackageCheck} title="Not ready to be received" description="Goods can be received once the order is approved." />
  }
  if (!may('edit', 'procurement')) {
    return <EmptyState size="sm" icon={PackageCheck} title="Not received yet" description={`Expected on ${formatDate(order.expectedAt)}.`} />
  }
  return (
    <form onSubmit={(event) => void form.handleSubmit((values) => receive.mutate(values))(event)} noValidate className="space-y-4">
      <p className="text-sm text-muted-foreground">Recording the receipt books the quantities on the order into stock and closes the order.</p>
      <div className="flex min-h-10 items-center gap-3 max-md:min-h-11">
        <Checkbox id="receipt-complete" checked={complete} onCheckedChange={(checked) => form.setValue('complete', checked === true)} className="max-md:size-5" />
        <Label htmlFor="receipt-complete" className="text-base font-normal">
          Everything on the order arrived
        </Label>
      </div>
      {asked ? (
        <Field label={`${asked.label} (°C)`} error={form.formState.errors.temperature?.message} hint={`Chilled goods should arrive at ${asked.maxC} °C or below.`}>
          {(control) => <Input {...control} inputMode="decimal" className="w-32 max-md:h-11" {...form.register('temperature')} />}
        </Field>
      ) : null}
      <Button type="submit" disabled={receive.isPending} className="max-md:h-11 max-md:w-full">
        <PackageCheck aria-hidden />
        Record goods receipt
      </Button>
    </form>
  )
}
