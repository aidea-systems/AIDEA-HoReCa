import { useQuery } from '@tanstack/react-query'
import { ArrowLeft, Download, Printer } from 'lucide-react'
import { useState } from 'react'
import { Link, useParams } from 'react-router'
import { toast } from 'sonner'

import type { ReportsConfig } from '@/core/packs'
import { formatDate, formatDateTime, formatMoney, formatNumber, formatPercent } from '@/core/format'
import { DataTable, EmptyState, PageHeader, type DataTableColumn } from '@/design/patterns'
import { Button } from '@/design/ui/button'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/design/ui/select'
import { getReport, type ReportCellView, type ReportColumnView, type ReportTableView } from '@/data/repositories'

import { ImportFreshness, NO_VALUE, countOf, loadError, statusOf, useUnit } from '../shared'

const PERIODS = [7, 28, 90]
const NO_EXPORT = 'Export is not available in the demo'

function write(value: ReportCellView | undefined, kind: ReportColumnView['kind']): string {
  if (value === null || value === undefined || value === '') return NO_VALUE
  if (value instanceof Date) return formatDate(value)
  if (typeof value === 'string') return value
  if (kind === 'money') return formatMoney(value)
  if (kind === 'percent') return formatPercent(value, 1)
  return formatNumber(value, Number.isInteger(value) ? 0 : 2)
}

type Row = ReportTableView['rows'][number]

/**
 * One rendered report (spec 8.3): a table with a period and one filter, and
 * export buttons that say export is not part of the demo. Which reports exist
 * comes from the pack; what a data set holds comes from the repository.
 */
export function ReportView({ config }: { config: ReportsConfig }) {
  const { reportId = '' } = useParams()
  const { unitId, unitName, linkTo, sees, t } = useUnit()
  const [days, setDays] = useState(28)
  const report = config.reports.find((entry) => entry.id === reportId)
  const dataset = report && sees(report.category) ? report.dataset : undefined
  const table = useQuery({ queryKey: ['unit', unitId, 'report', dataset, days], queryFn: () => getReport(unitId, dataset ?? 'daily-sales', { days }), enabled: dataset !== undefined })
  const back = linkTo('reports') ?? '..'
  const view = table.data

  if (!report || !dataset) {
    return (
      <div className="rounded-lg border border-border bg-surface">
        <EmptyState
          title="Report not found"
          description="It is not in the catalogue of this application, or it shows data your role may not see here."
          action={
            <Button asChild variant="outline">
              <Link to={back}>Back to reports</Link>
            </Button>
          }
        />
      </div>
    )
  }

  // The data set calls what is sold a product; the application has its own word for it.
  const labelOf = (column: ReportColumnView) => (column.id === 'product' ? t('item') : column.label)
  const columns: DataTableColumn<Row>[] = (view?.columns ?? []).map((column) => ({
    id: column.id,
    header: labelOf(column),
    align: column.align,
    hideOnPhone: view ? view.columns.indexOf(column) > 2 : false,
    sortValue: (row) => row.cells[column.id],
    cell: (row) => write(row.cells[column.id], column.kind),
  }))
  const totals = view?.totals
  const filter = view?.filter

  return (
    <div data-slot="report" data-report={report.id} className="space-y-6">
      <PageHeader
        title={report.title}
        context={`${unitName}${view?.period ? ` · ${formatDate(view.period.from)} to ${formatDate(view.period.to)}` : view ? ' · as it stands now' : ''}`}
        meta={<ImportFreshness source={view?.import} />}
      />

      <div className="flex flex-wrap items-center gap-2">
        <Button asChild variant="ghost" className="-ml-2.5 max-md:h-11">
          <Link to={back}>
            <ArrowLeft aria-hidden />
            All reports
          </Link>
        </Button>
        {view?.period ? (
          <Select value={String(days)} onValueChange={(value) => setDays(Number(value))}>
            <SelectTrigger aria-label="Period" className="min-w-36 max-md:h-11">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {PERIODS.map((period) => (
                <SelectItem key={period} value={String(period)}>
                  Last {period} days
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        ) : null}
        <div className="ml-auto flex flex-wrap gap-2">
          <Button variant="outline" onClick={() => toast.info(NO_EXPORT)} className="max-md:h-11">
            <Download aria-hidden />
            Export CSV
          </Button>
          <Button variant="outline" onClick={() => toast.info(NO_EXPORT)} className="max-md:h-11">
            <Download aria-hidden />
            Export PDF
          </Button>
          <Button variant="outline" onClick={() => toast.info(NO_EXPORT)} className="max-md:hidden">
            <Printer aria-hidden />
            Print
          </Button>
        </div>
      </div>

      <p className="text-sm text-muted-foreground">{report.description}</p>

      {totals && view ? (
        <dl data-slot="report-totals" className="flex flex-wrap gap-x-8 gap-y-3 rounded-lg border border-border bg-surface px-4 py-3">
          {view.columns
            .filter((column) => column.kind !== 'text' && column.kind !== 'date' && totals[column.id] !== undefined && totals[column.id] !== null)
            .map((column) => (
              <div key={column.id}>
                <dt className="text-xs text-muted-foreground">
                  {column.kind === 'percent' || column.id === 'average' ? labelOf(column) : `Total ${labelOf(column).toLowerCase()}`}
                </dt>
                <dd className="text-lg font-semibold text-foreground">{write(totals[column.id], column.kind)}</dd>
              </div>
            ))}
          <div>
            <dt className="text-xs text-muted-foreground">Rows</dt>
            <dd className="text-lg font-semibold text-foreground">{countOf(view.rows.length, 'row')}</dd>
          </div>
        </dl>
      ) : null}

      <DataTable
        label={report.title}
        rows={view?.rows ?? []}
        columns={columns}
        getRowId={(row) => row.id}
        searchText={(row) => (view?.columns ?? []).filter((column) => column.kind === 'text').map((column) => String(row.cells[column.id] ?? '')).join(' ')}
        searchPlaceholder="Search the report"
        filters={filter ? [{ id: filter.columnId, label: filter.label, options: filter.options.map((option) => ({ value: option, label: option })), matches: (row, value) => row.cells[filter.columnId] === value }] : []}
        pageSize={15}
        status={statusOf(table)}
        error={loadError('The report', table)}
        empty={{ title: 'Nothing to report', description: view?.period ? 'There is no data in this period. Try a longer one.' : 'There is no data for this report yet.' }}
      />

      {view ? (
        <p className="text-sm text-muted-foreground">
          Source: {view.source}. {view.note} Generated {formatDateTime(view.generatedAt)}.
        </p>
      ) : null}
    </div>
  )
}
