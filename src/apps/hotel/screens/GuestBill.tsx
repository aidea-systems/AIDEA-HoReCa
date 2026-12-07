import { zodResolver } from '@hookform/resolvers/zod'
import { useMutation, useQuery } from '@tanstack/react-query'
import { ArrowLeft, FileText, Plus, Split } from 'lucide-react'
import { useState } from 'react'
import { useForm, useWatch } from 'react-hook-form'
import { Link, useParams } from 'react-router'
import { toast } from 'sonner'
import { z } from 'zod'

import { formatDate, formatDateTime, formatDayMonth, formatMoney } from '@/core/format'
import { DataTable, KpiCard, PageHeader, StatusChip, type DataTableColumn } from '@/design/patterns'
import { Button } from '@/design/ui/button'
import { Checkbox } from '@/design/ui/checkbox'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/design/ui/dialog'
import { Input } from '@/design/ui/input'
import { addBillCharge, getGuestBill, moveBillLines, recordBillPayment, type BillNumber, type GuestBillView, type PaymentMethod } from '@/data/repositories'
import { BarList, Field, FormDialog, ImportChip, Panel, SelectField, actionMessage, countOf, decimalNumber, define, loadError, statusOf, toNumber, useUnit } from '@/modules/shared'

import { DEMO_DOCUMENT, PAYMENT_METHOD, PAYMENT_NOTE, RESERVATION_STATUS, guestsOf } from '../lib/labels'

const SOURCE = 'Guest bill: room charges from the PMS import, extras and payments entered here'
type Line = GuestBillView['lines'][number]
/** What can be added by hand. Room charges and tourist tax are posted with the night. */
const CHARGE_DEPARTMENTS = ['Minibar', 'Restaurant', 'Bar', 'Laundry', 'Other'] as const

/**
 * Guest bill (spec 8.4): charges by date and department, add a charge, split
 * the bill, record a payment and preview the invoice. A payment is a plain
 * entry on sample data: no card terminal and no fiscal document (spec 1).
 */
export function GuestBill() {
  const { reservationId = '' } = useParams()
  const { unitId, unitName, linkTo, may } = useUnit()
  const [dialog, setDialog] = useState<'charge' | 'payment' | 'split' | 'invoice' | null>(null)
  const query = useQuery({ queryKey: ['guest-bill', reservationId], queryFn: () => getGuestBill(reservationId), retry: false })
  const bill = query.data
  const reservation = bill?.reservation
  const canEdit = may('edit', 'reservations')
  const inHouse = reservation?.status === 'in-house'
  const closed = reservation?.status === 'cancelled' || reservation?.status === 'no-show'
  const split = (bill?.bills.length ?? 0) > 1
  const back = linkTo('reservations', reservation ? { record: reservation.id } : undefined)
  const kpi = { status: statusOf(query), error: { title: 'The bill could not be found', message: 'The reservation may belong to another property, or the demo data was reset.', onRetry: () => void query.refetch() } }
  const completeness = 'Net of VAT. Tourist tax is on the bill but is not revenue of the hotel.'

  const columns: DataTableColumn<Line>[] = [
    { id: 'date', header: 'Date', sortValue: (line) => line.date, cell: (line) => formatDate(line.date) },
    { id: 'department', header: 'Department', sortValue: (line) => line.department, cell: (line) => line.department },
    { id: 'description', header: 'Description', hideOnPhone: true, sortValue: (line) => line.description, cell: (line) => <span className="text-muted-foreground">{line.description}</span> },
    ...(split ? [{ id: 'bill', header: 'Bill', hideOnPhone: true, sortValue: (line: Line) => line.bill, cell: (line: Line) => (line.bill === 2 ? 'Bill B' : 'Bill A') }] : []),
    { id: 'amount', header: 'Amount', align: 'right', sortValue: (line) => line.amount, cell: (line) => formatMoney(line.amount) },
  ]

  return (
    <div data-slot="guest-bill" className="space-y-6">
      {back ? (
        <Link to={back} className="inline-flex items-center gap-1 text-sm font-medium text-primary hover:underline max-md:min-h-11">
          <ArrowLeft aria-hidden className="size-4" />
          Back to the reservation
        </Link>
      ) : null}
      <PageHeader
        title={reservation ? `Guest bill: ${reservation.guestName}` : 'Guest bill'}
        context={reservation ? `${unitName} · ${reservation.code}${reservation.roomNumber ? ` · room ${reservation.roomNumber}` : ''} · ${formatDayMonth(reservation.arrival)} to ${formatDate(reservation.departure)}` : unitName}
        meta={
          <>
            {reservation ? <StatusChip tone={RESERVATION_STATUS[reservation.status].tone} label={RESERVATION_STATUS[reservation.status].label} /> : null}
            {/* Room nights and tourist tax are posted by the night audit of the PMS import. */}
            <ImportChip unitId={unitId} />
          </>
        }
        primaryAction={
          canEdit && inHouse ? (
            <Button onClick={() => setDialog('charge')} className="max-md:h-11">
              <Plus aria-hidden />
              Add charge
            </Button>
          ) : undefined
        }
        menu={
          bill
            ? [
                ...(canEdit && !closed && bill.lines.length > 0 ? [{ label: 'Split bill', icon: Split, onSelect: () => setDialog('split') }] : []),
                { label: 'Invoice preview', icon: FileText, onSelect: () => setDialog('invoice') },
              ]
            : undefined
        }
      />

      <div className="grid gap-4 sm:grid-cols-3">
        <KpiCard label="Charges" value={bill ? formatMoney(bill.charges) : undefined} {...kpi} definition={define('Everything posted to the bill of this stay: room nights, tourist tax and extras.', SOURCE, undefined, completeness)} footer={bill && reservation ? <p className="text-sm text-muted-foreground">{`${countOf(bill.lines.length, 'charge')} · ${countOf(reservation.nights, 'night')} at ${formatMoney(reservation.rate)}`}</p> : undefined} />
        <KpiCard label="Paid" value={bill ? formatMoney(bill.paid) : undefined} {...kpi} definition={define('Deposits and payments recorded on the bill. Each is a plain entry: nothing is processed here.', SOURCE, undefined, 'Card, cash and bank transfer.')} footer={bill ? <p className="text-sm text-muted-foreground">{countOf(bill.payments.length, 'payment')}</p> : undefined} />
        <KpiCard
          label="Balance"
          value={bill ? formatMoney(bill.balance) : undefined}
          {...kpi}
          definition={define('Charges less payments. A positive balance is still owed; the guest cannot be checked out until it is settled.', SOURCE, undefined, completeness)}
          footer={bill ? bill.balance > 0.004 ? <StatusChip tone="warn" label="Open" /> : bill.balance < -0.004 ? <StatusChip tone="neutral" label="Paid in advance" /> : <StatusChip tone="good" label="Settled" /> : undefined}
        />
      </div>

      <div className="grid gap-4 xl:grid-cols-3">
        <Panel title="Charges" description="By date and department" flush className="xl:col-span-2">
          <DataTable
            label="Charges on the bill"
            rows={bill?.lines ?? []}
            columns={columns}
            getRowId={(line) => line.id}
            filters={[{ id: 'department', label: 'Department', options: (bill?.byDepartment ?? []).map((row) => ({ value: row.department, label: row.department })), matches: (line, value) => line.department === value }]}
            pageSize={10}
            initialSort={{ columnId: 'date', direction: 'desc' }}
            status={statusOf(query)}
            error={loadError('The charges', query)}
            empty={{ title: 'No charges yet', description: 'Room nights are posted with each night of the stay. Extras are added here.' }}
            className="rounded-none border-0"
          />
        </Panel>

        <div className="min-w-0 space-y-4">
          <Panel
            title="Payments"
            description={PAYMENT_NOTE}
            status={statusOf(query) ?? (bill?.payments.length === 0 ? 'empty' : undefined)}
            empty={{ title: 'No payment recorded', description: 'A deposit or a payment appears here once it is recorded.' }}
            error={loadError('The payments', query)}
            aside={
              canEdit && bill && !closed ? (
                <Button variant="outline" size="sm" onClick={() => setDialog('payment')} className="max-md:h-11">
                  Record payment
                </Button>
              ) : undefined
            }
          >
            <ul className="divide-y divide-border">
              {(bill?.payments ?? []).map((payment) => (
                <li key={payment.id} className="flex items-center justify-between gap-3 py-2">
                  <span className="min-w-0">
                    <span className="block truncate text-base font-medium text-foreground">{`${PAYMENT_METHOD[payment.method]} · ${payment.kind === 'deposit' ? 'deposit' : 'payment'}${split ? ` · ${payment.bill === 2 ? 'Bill B' : 'Bill A'}` : ''}`}</span>
                    <span className="block text-sm text-muted-foreground">{formatDateTime(payment.at)}</span>
                  </span>
                  <span className="shrink-0 text-base text-foreground">{formatMoney(payment.amount)}</span>
                </li>
              ))}
            </ul>
          </Panel>

          {split && bill ? (
            <Panel title="Split bill" description="Each bill with its own balance">
              <ul className="divide-y divide-border">
                {bill.bills.map((entry) => (
                  <li key={entry.bill} className="flex items-center justify-between gap-3 py-2">
                    <span className="min-w-0">
                      <span className="block text-base font-medium text-foreground">{entry.label}</span>
                      <span className="block text-sm text-muted-foreground">{`${formatMoney(entry.charges)} charged · ${formatMoney(entry.paid)} paid`}</span>
                    </span>
                    <span className="shrink-0 text-base text-foreground">{formatMoney(entry.balance)}</span>
                  </li>
                ))}
              </ul>
            </Panel>
          ) : null}

          <Panel title="By department" status={statusOf(query) ?? (bill?.byDepartment.length === 0 ? 'empty' : undefined)} empty={{ title: 'No charges yet' }} error={loadError('The departments', query)}>
            <BarList label="Charges by department" rows={(bill?.byDepartment ?? []).map((row) => ({ id: row.department, label: row.department, value: row.amount }))} format={(value) => formatMoney(value)} />
          </Panel>
        </div>
      </div>

      {bill && canEdit ? <AddCharge key={`charge:${bill.lines.length}`} bill={bill} open={dialog === 'charge'} onOpenChange={(next) => setDialog(next ? 'charge' : null)} /> : null}
      {bill && canEdit ? <RecordPayment key={`payment:${bill.payments.length}:${bill.balance}`} bill={bill} open={dialog === 'payment'} onOpenChange={(next) => setDialog(next ? 'payment' : null)} /> : null}
      {bill && canEdit && dialog === 'split' ? <SplitBill bill={bill} onClose={() => setDialog(null)} /> : null}
      {bill && dialog === 'invoice' ? <InvoicePreview bill={bill} onClose={() => setDialog(null)} /> : null}
    </div>
  )
}

const billOptions = (bill: GuestBillView) => bill.bills.map((entry) => ({ value: String(entry.bill), label: `${entry.label} · ${formatMoney(entry.balance)} open` }))

const chargeSchema = z.object({
  department: z.enum(CHARGE_DEPARTMENTS),
  description: z.string().trim().min(2, 'Describe the charge.').max(80, 'Keep it under 80 characters.'),
  amount: decimalNumber('Enter the amount as a number.').refine((value) => toNumber(value) > 0, 'Enter an amount above zero.'),
  bill: z.string(),
})
type ChargeValues = z.infer<typeof chargeSchema>

function AddCharge({ bill, open, onOpenChange }: { bill: GuestBillView; open: boolean; onOpenChange: (open: boolean) => void }) {
  const { userName } = useUnit()
  const form = useForm<ChargeValues>({ resolver: zodResolver(chargeSchema), defaultValues: { department: 'Minibar', description: '', amount: '', bill: '1' } })
  const errors = form.formState.errors
  const [department, target] = useWatch({ control: form.control, name: ['department', 'bill'] })
  return (
    <FormDialog
      open={open}
      onOpenChange={onOpenChange}
      title="Add charge"
      description="The charge is posted to the guest bill with today's date and raises the balance."
      submitLabel="Add charge"
      form={form}
      onSubmit={async (values) => {
        const amount = toNumber(values.amount)
        await addBillCharge(bill.reservation.id, { department: values.department, description: values.description, amount, bill: values.bill === '2' ? 2 : 1, by: userName })
        toast.success(`${formatMoney(amount)} added to the bill of ${bill.reservation.guestName}`)
      }}
    >
      <SelectField label="Department" value={department} onChange={(value) => form.setValue('department', value as ChargeValues['department'])} options={CHARGE_DEPARTMENTS.map((value) => ({ value, label: value }))} />
      <Field label="Description" error={errors.description?.message}>
        {(control) => <Input {...control} autoComplete="off" className="max-md:h-11" {...form.register('description')} />}
      </Field>
      <Field label="Amount, EUR" error={errors.amount?.message} hint="Net of VAT.">
        {(control) => <Input {...control} inputMode="decimal" className="max-md:h-11" {...form.register('amount')} />}
      </Field>
      {bill.bills.length > 1 ? <SelectField label="On" value={target} onChange={(value) => form.setValue('bill', value)} options={billOptions(bill)} /> : null}
    </FormDialog>
  )
}

const paymentSchema = z.object({
  method: z.enum(['card', 'cash', 'bank transfer']),
  amount: decimalNumber('Enter the amount as a number.').refine((value) => toNumber(value) > 0, 'Enter an amount above zero.'),
  bill: z.string(),
})
type PaymentValues = z.infer<typeof paymentSchema>

function RecordPayment({ bill, open, onOpenChange }: { bill: GuestBillView; open: boolean; onOpenChange: (open: boolean) => void }) {
  const { userName } = useUnit()
  const owing = bill.bills.find((entry) => entry.balance > 0.004) ?? bill.bills[0]
  const form = useForm<PaymentValues>({ resolver: zodResolver(paymentSchema), defaultValues: { method: 'card', amount: owing.balance > 0 ? owing.balance.toFixed(2) : '', bill: String(owing.bill) } })
  const [method, target] = useWatch({ control: form.control, name: ['method', 'bill'] })
  return (
    <FormDialog
      open={open}
      onOpenChange={onOpenChange}
      title="Record payment"
      description={PAYMENT_NOTE}
      submitLabel="Record payment"
      form={form}
      onSubmit={async (values) => {
        const amount = toNumber(values.amount)
        await recordBillPayment(bill.reservation.id, { method: values.method, amount, bill: values.bill === '2' ? 2 : 1, by: userName })
        toast.success(`Payment of ${formatMoney(amount)} recorded on the bill`)
      }}
    >
      <SelectField label="Paid by" value={method} onChange={(value) => form.setValue('method', value as PaymentMethod)} options={(Object.keys(PAYMENT_METHOD) as PaymentMethod[]).map((value) => ({ value, label: PAYMENT_METHOD[value] }))} />
      <Field label="Amount, EUR" error={form.formState.errors.amount?.message} hint={`Balance ${formatMoney(bill.balance)}.`}>
        {(control) => <Input {...control} inputMode="decimal" className="max-md:h-11" {...form.register('amount')} />}
      </Field>
      {bill.bills.length > 1 ? (
        <SelectField
          label="On"
          value={target}
          onChange={(value) => {
            form.setValue('bill', value)
            const chosen = bill.bills.find((entry) => String(entry.bill) === value)
            if (chosen && chosen.balance > 0) form.setValue('amount', chosen.balance.toFixed(2))
          }}
          options={billOptions(bill)}
        />
      ) : null}
    </FormDialog>
  )
}

/** Split bill: tick the charges that go on the second bill. Each bill then has its own balance and its own invoice. */
function SplitBill({ bill, onClose }: { bill: GuestBillView; onClose: () => void }) {
  const [second, setSecond] = useState(() => new Set(bill.lines.filter((line) => line.bill === 2).map((line) => line.id)))
  const save = useMutation({
    mutationFn: async () => {
      const toSecond = bill.lines.filter((line) => second.has(line.id) && line.bill !== 2).map((line) => line.id)
      const toFirst = bill.lines.filter((line) => !second.has(line.id) && line.bill === 2).map((line) => line.id)
      if (toSecond.length > 0) await moveBillLines(bill.reservation.id, toSecond, 2)
      if (toFirst.length > 0) await moveBillLines(bill.reservation.id, toFirst, 1)
      return toSecond.length + toFirst.length
    },
    onSuccess: (moved) => {
      toast.success(moved > 0 ? `${countOf(moved, 'charge')} moved` : 'The bill is unchanged')
      onClose()
    },
    onError: (error) => toast.error(actionMessage(error)),
  })
  const total = (wanted: BillNumber) => bill.lines.filter((line) => (second.has(line.id) ? 2 : 1) === wanted).reduce((sum, line) => sum + line.amount, 0)
  const toggle = (id: string, on: boolean) => {
    const next = new Set(second)
    if (on) next.add(id)
    else next.delete(id)
    setSecond(next)
  }
  return (
    <Dialog open onOpenChange={(next) => (next || save.isPending ? undefined : onClose())}>
      <DialogContent data-slot="split-bill" className="max-h-[calc(100dvh-2rem)] overflow-y-auto sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>Split bill</DialogTitle>
          <DialogDescription>Tick the charges that go on Bill B, for a company or a second guest. The rest stay on Bill A.</DialogDescription>
        </DialogHeader>
        <ul className="divide-y divide-border rounded-md border border-border">
          {bill.lines.map((line) => (
            <li key={line.id}>
              <label className="flex cursor-pointer items-center gap-3 px-3 py-2 max-md:min-h-11">
                <Checkbox checked={second.has(line.id)} onCheckedChange={(value) => toggle(line.id, value === true)} aria-label={`${line.description}, ${formatDate(line.date)}, on Bill B`} />
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-base text-foreground">{line.description}</span>
                  <span className="block text-sm text-muted-foreground">{`${formatDayMonth(line.date)} · ${line.department}`}</span>
                </span>
                <span className="shrink-0 text-base text-foreground">{formatMoney(line.amount)}</span>
              </label>
            </li>
          ))}
        </ul>
        <p className="text-sm text-muted-foreground">{`Bill A ${formatMoney(total(1))} · Bill B ${formatMoney(total(2))}`}</p>
        <DialogFooter>
          <Button variant="outline" onClick={onClose} disabled={save.isPending} className="max-md:h-11">
            Cancel
          </Button>
          <Button onClick={() => save.mutate()} disabled={save.isPending} className="max-md:h-11">
            Save split
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

/** The invoice as it would read. It is a preview on sample data and says so: no fiscal document is issued here. */
function InvoicePreview({ bill, onClose }: { bill: GuestBillView; onClose: () => void }) {
  const [shown, setShown] = useState<BillNumber>(1)
  const reservation = bill.reservation
  const lines = bill.lines.filter((line) => line.bill === shown)
  const payments = bill.payments.filter((payment) => payment.bill === shown)
  const totals = bill.bills.find((entry) => entry.bill === shown) ?? bill.bills[0]
  return (
    <Dialog open onOpenChange={(next) => (next ? undefined : onClose())}>
      <DialogContent data-slot="invoice-preview" className="max-h-[calc(100dvh-2rem)] overflow-y-auto sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle>Invoice preview</DialogTitle>
          <DialogDescription>How the bill would read as an invoice. Nothing is issued, numbered or sent to the tax authority.</DialogDescription>
        </DialogHeader>
        <p data-slot="demo-label" className="rounded-md border border-warn bg-warn-soft px-3 py-2 text-center text-base font-semibold text-foreground">
          {DEMO_DOCUMENT}
        </p>
        {bill.bills.length > 1 ? (
          <div className="flex flex-wrap gap-2" role="group" aria-label="Bill shown">
            {bill.bills.map((entry) => (
              <Button key={entry.bill} variant={entry.bill === shown ? 'default' : 'outline'} size="sm" onClick={() => setShown(entry.bill)} aria-pressed={entry.bill === shown} className="max-md:h-11">
                {entry.label}
              </Button>
            ))}
          </div>
        ) : null}
        <div className="space-y-4 rounded-md border border-border bg-surface p-4">
          <div className="flex flex-wrap justify-between gap-4">
            <div>
              <p className="text-base font-semibold text-foreground">{bill.property.name}</p>
              <p className="text-sm text-muted-foreground">{bill.property.company}</p>
              <p className="text-sm text-muted-foreground">{`${bill.property.address}, ${bill.property.city}`}</p>
            </div>
            <div className="sm:text-right">
              <p className="text-base font-semibold text-foreground">{reservation.guestName}</p>
              <p className="text-sm text-muted-foreground">{`${reservation.code}${bill.bills.length > 1 ? ` · ${totals.label}` : ''}`}</p>
              <p className="text-sm text-muted-foreground">{`${formatDate(reservation.arrival)} to ${formatDate(reservation.departure)} · ${guestsOf(reservation)}`}</p>
            </div>
          </div>
          <table className="w-full text-sm">
            <caption className="sr-only">Charges on the invoice</caption>
            <thead>
              <tr className="border-b border-border text-left text-muted-foreground">
                <th scope="col" className="py-1.5 pr-2 font-medium">Date</th>
                <th scope="col" className="py-1.5 pr-2 font-medium">Charge</th>
                <th scope="col" className="py-1.5 text-right font-medium">Amount</th>
              </tr>
            </thead>
            <tbody>
              {lines.map((line) => (
                <tr key={line.id} className="border-b border-border">
                  <td className="py-1.5 pr-2 whitespace-nowrap text-muted-foreground">{formatDayMonth(line.date)}</td>
                  <td className="py-1.5 pr-2 text-foreground">{line.description}</td>
                  <td className="py-1.5 text-right whitespace-nowrap text-foreground">{formatMoney(line.amount)}</td>
                </tr>
              ))}
            </tbody>
            <tfoot>
              <tr>
                <th scope="row" colSpan={2} className="py-1.5 pr-2 text-right font-medium text-muted-foreground">Total charges</th>
                <td className="py-1.5 text-right font-semibold text-foreground">{formatMoney(totals.charges)}</td>
              </tr>
              {payments.map((payment) => (
                <tr key={payment.id}>
                  <th scope="row" colSpan={2} className="py-1 pr-2 text-right font-normal text-muted-foreground">{`${PAYMENT_METHOD[payment.method]}, ${formatDate(payment.at)}`}</th>
                  <td className="py-1 text-right text-muted-foreground">{formatMoney(-payment.amount)}</td>
                </tr>
              ))}
              <tr className="border-t border-border">
                <th scope="row" colSpan={2} className="py-1.5 pr-2 text-right font-medium text-foreground">Balance due</th>
                <td className="py-1.5 text-right font-semibold text-foreground">{formatMoney(totals.balance)}</td>
              </tr>
            </tfoot>
          </table>
          <p className="text-sm text-muted-foreground">Amounts are in EUR, net of VAT, from sample data. {DEMO_DOCUMENT}.</p>
        </div>
        <DialogFooter>
          <Button onClick={onClose} className="max-md:h-11">
            Close
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
