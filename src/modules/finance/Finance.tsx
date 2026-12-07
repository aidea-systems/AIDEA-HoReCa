import { useQuery } from '@tanstack/react-query'
import { format } from 'date-fns'
import { useState } from 'react'

import type { FinanceConfig } from '@/core/packs'
import { amountChange, formatChange, formatPercent, ratio, shareChange } from '@/core/format'
import { DataTable, KpiCard, PageHeader, StatusChip, type DataTableColumn } from '@/design/patterns'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/design/ui/select'
import { getFinance, type FinanceMonthView } from '@/data/repositories'

import { ColumnChart, ImportChip, Panel, define, loadError, percentOrDash, signedMoney, statusOf, useUnit, wholeMoney } from '../shared'
import { EventProfitability } from './EventProfitability'

const SOURCE = 'Revenue from imported sales; costs and budget as entered here'
const COMPLETENESS = 'Management reporting. Not an accounting result: invoices not yet entered are missing.'
const monthName = (month: Date) => format(month, 'MMMM yyyy')
const shortMonth = (month: Date) => format(month, 'MMM')
const thousands = (amount: number) => (Math.abs(amount) >= 1000 ? `€${Math.round(amount / 1000)}k` : wholeMoney(amount))

interface CostRow {
  id: string
  label: string
  actual: number
  budget: number
  share: number | null
}

/**
 * Finance (spec 8.3): the management view. Revenue, costs by category and
 * budget against actual, month by month. Which cost categories are shown and
 * what they are called come from the pack.
 */
export function Finance({ config }: { config: FinanceConfig }) {
  const { unitId, unitName, labelOf } = useUnit()
  const finance = useQuery({ queryKey: ['unit', unitId, 'finance'], queryFn: () => getFinance(unitId) })
  const [chosen, setChosen] = useState<string | null>(null)

  const months = finance.data?.months ?? []
  // The last closed month is the one to read: the running month has only part of its costs.
  const fallback = [...months].reverse().find((month) => month.closed) ?? months[months.length - 1]
  const month = months.find((entry) => String(entry.month.getTime()) === chosen) ?? fallback
  const previous = month ? months[months.indexOf(month) - 1] : undefined
  const at = finance.data?.calculatedAt
  const comparison = previous ? `vs ${monthName(previous.month)}` : ''
  const shown = (entry: FinanceMonthView) => config.costCategories.reduce((total, category) => total + (entry.costs[category.id] ?? 0), 0)

  const rows: CostRow[] = month ? config.costCategories.map((category) => ({ id: category.id, label: category.label, actual: month.costs[category.id] ?? 0, budget: month.budgetCosts[category.id] ?? 0, share: ratio(month.costs[category.id] ?? 0, month.revenue) })) : []
  const other = month ? month.totalCosts - shown(month) : 0

  const columns: DataTableColumn<CostRow>[] = [
    { id: 'category', header: 'Cost category', sortValue: (row) => row.label, cell: (row) => <span className="font-medium text-foreground">{row.label}</span> },
    { id: 'actual', header: 'Actual', align: 'right', sortValue: (row) => row.actual, cell: (row) => wholeMoney(row.actual) },
    { id: 'budget', header: 'Budget', align: 'right', hideOnPhone: true, sortValue: (row) => row.budget, cell: (row) => wholeMoney(row.budget) },
    {
      id: 'variance',
      header: 'Against budget',
      align: 'right',
      sortValue: (row) => row.actual - row.budget,
      cell: (row) => {
        const over = row.budget > 0 ? (row.actual - row.budget) / row.budget : 0
        const text = `${signedMoney(Math.round(row.actual - row.budget))}${row.budget > 0 ? ` · ${formatChange(over)}` : ''}`
        return over >= 0.05 ? <StatusChip tone="warn" label={text} /> : <span className="text-muted-foreground">{text}</span>
      },
      definition: define('Actual cost less budgeted cost of the month. Flagged from 5% over budget.', SOURCE, at, COMPLETENESS),
    },
    { id: 'share', header: 'Share of revenue', align: 'right', hideOnPhone: true, sortValue: (row) => row.share, cell: (row) => percentOrDash(row.share, 1) },
  ]

  return (
    <div data-slot="finance" className="space-y-6">
      <PageHeader
        title={labelOf('finance', 'Finance')}
        context={month ? `${unitName} · ${monthName(month.month)}${month.closed ? '' : ' · month still running'}` : unitName}
        meta={
          <>
            <StatusChip label="Management reporting" />
            <ImportChip unitId={unitId} />
          </>
        }
        primaryAction={
          months.length > 0 && month ? (
            <Select value={String(month.month.getTime())} onValueChange={setChosen}>
              <SelectTrigger aria-label="Month" className="min-w-44 max-md:h-11">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {[...months].reverse().map((entry) => (
                  <SelectItem key={entry.month.getTime()} value={String(entry.month.getTime())}>
                    {monthName(entry.month)}
                    {entry.closed ? '' : ' (running)'}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          ) : undefined
        }
      />

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <KpiCard
          label="Revenue"
          value={month ? wholeMoney(month.revenue) : undefined}
          change={month && previous ? amountChange(month.revenue, previous.revenue, comparison) : undefined}
          target={month && month.budgetRevenue > 0 ? { label: `Budget ${wholeMoney(month.budgetRevenue)}`, progress: month.revenue / month.budgetRevenue } : undefined}
          status={statusOf(finance)}
          error={loadError('The revenue', finance)}
          definition={define('Revenue of the month net of VAT, as imported.', SOURCE, at, COMPLETENESS)}
        />
        <KpiCard
          label="Costs"
          value={month ? wholeMoney(month.totalCosts) : undefined}
          change={month && previous ? amountChange(month.totalCosts, previous.totalCosts, comparison, 'down') : undefined}
          target={month && month.budgetTotalCosts > 0 ? { label: `Budget ${wholeMoney(month.budgetTotalCosts)}`, progress: month.totalCosts / month.budgetTotalCosts } : undefined}
          status={statusOf(finance)}
          error={loadError('The costs', finance)}
          definition={define('All costs recorded for the month, across every cost category.', SOURCE, at, COMPLETENESS)}
        />
        <KpiCard
          label="Result"
          value={month ? wholeMoney(month.result) : undefined}
          change={month && previous ? amountChange(month.result, previous.result, comparison) : undefined}
          status={statusOf(finance)}
          error={loadError('The result', finance)}
          definition={define('Revenue less the costs recorded for the month.', SOURCE, at, COMPLETENESS)}
          footer={month ? <p className="text-sm text-muted-foreground">Budget {wholeMoney(month.budgetResult)}</p> : undefined}
        />
        <KpiCard
          label="Result margin"
          value={month ? percentOrDash(ratio(month.result, month.revenue), 1) : undefined}
          change={month && previous ? shareChange(ratio(month.result, month.revenue), ratio(previous.result, previous.revenue), comparison, 'up') : undefined}
          status={statusOf(finance)}
          error={loadError('The result', finance)}
          definition={define('The result as a share of revenue.', SOURCE, at, COMPLETENESS)}
        />
      </div>

      <Panel
        title="Revenue and costs by month"
        description="Management reporting, the last 13 months. The running month is incomplete."
        status={statusOf(finance) ?? (months.length === 0 ? 'empty' : undefined)}
        error={loadError('The months', finance)}
        empty={{ title: 'No months on record', description: 'Revenue and costs appear here once a month has been reported.' }}
      >
        <ColumnChart
          label="Revenue and costs by month"
          data={months.map((entry) => ({ key: String(entry.month.getTime()), label: shortMonth(entry.month), title: `${monthName(entry.month)}${entry.closed ? '' : ' (running)'}`, value: Math.round(entry.revenue), compare: Math.round(entry.totalCosts) }))}
          valueLabel="Revenue"
          compareLabel="Costs"
          format={thousands}
        />
      </Panel>

      <div className="space-y-2">
        <h2 className="text-base font-semibold text-foreground">Costs by category, budget against actual{month ? ` · ${monthName(month.month)}` : ''}</h2>
        <DataTable
          label="Costs by category"
          rows={rows}
          columns={columns}
          getRowId={(row) => row.id}
          status={statusOf(finance)}
          error={loadError('The costs', finance)}
          empty={{ title: 'No costs recorded', description: 'Costs appear here by category once they are entered for the month.' }}
        />
        {month && Math.abs(other) >= 1 ? <p className="text-sm text-muted-foreground">Categories not listed here add {wholeMoney(other)} to the total costs of {wholeMoney(month.totalCosts)}.</p> : null}
        {month ? <p className="text-sm text-muted-foreground">Cost of goods is {formatPercent(ratio(month.costs['Cost of goods'] ?? 0, month.revenue) ?? 0, 1)} of revenue this month. Every figure on this screen is management reporting, not an accounting result.</p> : null}
      </div>

      {config.eventProfitability ? <EventProfitability config={config.eventProfitability} /> : null}
    </div>
  )
}
