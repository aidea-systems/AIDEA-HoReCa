import { ArrowDownRight, ArrowUpRight, Info, Minus } from 'lucide-react'
import { useState } from 'react'

import { GROUP_SCREEN_LABELS, useAccess } from '@/core/access'
import { useOrg } from '@/core/context'
import { demoNow, formatChange, formatNumber } from '@/core/format'
import { industryName, usePacks } from '@/core/packs'
import { term } from '@/core/terminology'
import { cn } from '@/design/lib/utils'
import {
  DataTable,
  FreshnessChip,
  PageHeader,
  RecordDrawer,
  StatusChip,
  SummaryFacts,
  type AsyncStatus,
  type DataTableColumn,
  type DataTableFilter,
} from '@/design/patterns'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/design/ui/table'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/design/ui/tabs'
import type { UnitPerformanceView } from '@/data/repositories'

import {
  attainedOf,
  comparisonLabel,
  contributionShare,
  costOfGoodsShare,
  labourShare,
  marginSignal,
  measureDefinitions,
  MEASURE_LABELS,
  money,
  NO_VALUE,
  percent,
  periodLabel,
  ratio,
  revenueChange,
} from '../lib/measures'
import { useGroupPerformance } from '../lib/queries'

type Row = UnitPerformanceView

/** A change with its sign, an arrow and a colour: never colour alone. */
function Change({ value }: { value: number | null }) {
  if (value === null) return <span className="text-muted-foreground">{NO_VALUE}</span>
  const flat = Math.abs(value) < 0.0005
  const Icon = flat ? Minus : value > 0 ? ArrowUpRight : ArrowDownRight
  return (
    <span className={cn('inline-flex items-center gap-0.5', flat ? 'text-muted-foreground' : value > 0 ? 'text-good' : 'text-bad')}>
      <Icon className="size-3.5" aria-hidden />
      {formatChange(value)}
    </span>
  )
}

function ImportChip({ unit }: { unit: Row }) {
  const connector = unit.import
  return (
    <FreshnessChip
      source={connector?.source ?? 'Import'}
      updatedAt={connector?.failed ? connector.failedSince : connector?.updatedAt}
      now={demoNow()}
      status={connector?.failed ? 'error' : connector ? undefined : 'empty'}
    />
  )
}

/**
 * Compare (spec 8.2): every unit against the common measures only. The spec
 * lists nine measures and limits a table to seven columns (4.5), so they sit on
 * two tabs: money, then operations and data quality. A row opens all of them
 * in the drawer.
 */
export function Compare() {
  const org = useOrg()
  const packs = usePacks()
  const access = useAccess()
  const showOperations = access.can('view', { type: 'data', category: 'operational' })
  const performance = useGroupPerformance()
  const [selectedId, setSelectedId] = useState<string | null>(null)

  const data = performance.data
  const rows = (data?.units ?? []).filter((unit) => access.canSee('financial', unit.unitId))
  const status: AsyncStatus | undefined = performance.isPending ? 'loading' : performance.isError ? 'error' : undefined
  const definitions = data ? measureDefinitions(data, rows) : undefined
  const selected = rows.find((unit) => unit.unitId === selectedId)

  const nameOf = (nodeId: string) => org.byId.get(nodeId)?.name ?? ''
  const industryOf = (unit: Row) => industryName(packs[unit.industry])
  const utilizationLabel = (unit: Row) => term(packs[unit.industry].terms, 'utilization')

  const unitColumn: DataTableColumn<Row> = {
    id: 'unit',
    header: 'Unit',
    sortValue: (unit) => unit.name,
    cell: (unit) => (
      <span className="block min-w-0">
        <span className="block truncate font-medium text-foreground">{unit.name}</span>
        <span className="block truncate text-xs text-muted-foreground">
          {industryOf(unit)}
          {unit.parentUnitId ? ` · outlet of ${nameOf(unit.parentUnitId)}` : ''}
        </span>
      </span>
    ),
  }

  const financial: DataTableColumn<Row>[] = [
    unitColumn,
    { id: 'revenue', header: MEASURE_LABELS.revenue, align: 'right', definition: definitions?.revenue, sortValue: (unit) => unit.current.revenue, cell: (unit) => money(unit.current.revenue) },
    { id: 'change', header: MEASURE_LABELS.change, align: 'right', hideOnPhone: true, definition: definitions?.change, sortValue: (unit) => revenueChange(unit), cell: (unit) => <Change value={revenueChange(unit)} /> },
    { id: 'attained', header: MEASURE_LABELS.attained, align: 'right', definition: definitions?.attained, sortValue: (unit) => attainedOf(unit.current), cell: (unit) => percent(attainedOf(unit.current)) },
    { id: 'costOfGoods', header: MEASURE_LABELS.costOfGoods, align: 'right', hideOnPhone: true, definition: definitions?.costOfGoods, sortValue: (unit) => costOfGoodsShare(unit.current), cell: (unit) => percent(costOfGoodsShare(unit.current), 1) },
    { id: 'labour', header: MEASURE_LABELS.labour, align: 'right', hideOnPhone: true, definition: definitions?.labour, sortValue: (unit) => labourShare(unit.current), cell: (unit) => percent(labourShare(unit.current), 1) },
    {
      id: 'contribution',
      header: MEASURE_LABELS.contribution,
      align: 'right',
      hideOnPhone: true,
      definition: definitions?.contribution,
      sortValue: (unit) => unit.current.contribution,
      cell: (unit) => (
        <>
          {money(unit.current.contribution)} <span className="text-sm text-muted-foreground">({percent(contributionShare(unit.current))})</span>
        </>
      ),
    },
  ]

  const quality: DataTableColumn<Row>[] = [
    unitColumn,
    ...(showOperations
      ? ([
          {
            id: 'utilization',
            header: MEASURE_LABELS.utilization,
            align: 'right',
            definition: definitions?.utilization,
            sortValue: (unit) => unit.utilization.value,
            cell: (unit) => (
              <span className="inline-flex items-center justify-end gap-1.5">
                <span className="text-xs text-muted-foreground max-md:hidden">{utilizationLabel(unit)}</span>
                {unit.utilization.estimate ? <StatusChip label="Estimate" size="sm" /> : null}
                {percent(unit.utilization.value)}
              </span>
            ),
          },
          {
            id: 'rating',
            header: MEASURE_LABELS.rating,
            align: 'right',
            definition: definitions?.rating,
            sortValue: (unit) => unit.rating.average,
            cell: (unit) =>
              unit.rating.average === null ? (
                <span className="text-muted-foreground">{NO_VALUE}</span>
              ) : (
                <>
                  {formatNumber(unit.rating.average, 1)} <span className="text-sm text-muted-foreground">({unit.rating.count})</span>
                </>
              ),
          },
        ] satisfies DataTableColumn<Row>[])
      : []),
    {
      id: 'mapped',
      header: MEASURE_LABELS.mapped,
      align: 'right',
      hideOnPhone: true,
      definition: definitions?.mapped,
      sortValue: (unit) => unit.import?.mapped,
      cell: (unit) => (unit.import ? percent(unit.import.mapped) : NO_VALUE),
    },
    { id: 'lastImport', header: MEASURE_LABELS.lastImport, definition: definitions?.lastImport, sortValue: (unit) => (unit.import?.failed ? unit.import.failedSince : unit.import?.updatedAt), cell: (unit) => <ImportChip unit={unit} /> },
  ]

  const companies = (data?.companies ?? []).filter((company) => rows.some((unit) => unit.companyId === company.id))
  const industries = [...new Set(rows.map((unit) => unit.industry))]
  const filters: DataTableFilter<Row>[] = [
    { id: 'company', label: 'Company', options: companies.map((company) => ({ value: company.id, label: company.name })), matches: (unit, value) => unit.companyId === value },
    { id: 'industry', label: 'Industry', options: industries.map((industry) => ({ value: industry, label: industryName(packs[industry]) })), matches: (unit, value) => unit.industry === value },
  ]

  const table = (label: string, columns: DataTableColumn<Row>[]) => (
    <DataTable
      label={label}
      rows={rows}
      columns={columns}
      getRowId={(unit) => unit.unitId}
      filters={filters}
      status={status}
      error={{ title: 'The comparison could not be loaded', message: 'Nothing was lost. Try again to read the sample data.', onRetry: () => void performance.refetch() }}
      empty={{ title: 'No business units to compare', description: 'Units appear here once your role includes their figures.' }}
      onRowClick={(unit) => setSelectedId(unit.unitId)}
      selectedRowId={selectedId ?? undefined}
    />
  )

  const qualityLabel = showOperations ? 'Operations and data quality' : 'Data quality'
  const margin = selected ? marginSignal(selected.current) : null
  const previousRows: { label: string; now: string; before: string }[] = selected
    ? [
        { label: MEASURE_LABELS.revenue, now: money(selected.current.revenue), before: money(selected.previous.revenue) },
        { label: MEASURE_LABELS.costOfGoods, now: percent(costOfGoodsShare(selected.current), 1), before: percent(costOfGoodsShare(selected.previous), 1) },
        { label: MEASURE_LABELS.labour, now: percent(labourShare(selected.current), 1), before: percent(labourShare(selected.previous), 1) },
        { label: MEASURE_LABELS.contribution, now: money(selected.current.contribution), before: money(selected.previous.contribution) },
      ]
    : []

  return (
    <div data-slot="compare" className="space-y-6">
      <PageHeader
        title={GROUP_SCREEN_LABELS.compare}
        context={data ? `${org.root.name} · ${periodLabel(data.period)}, ${comparisonLabel(data.period)}` : org.root.name}
      />

      <Tabs defaultValue="financial" className="gap-4">
        <TabsList>
          <TabsTrigger value="financial" className="px-3">
            Financial
          </TabsTrigger>
          <TabsTrigger value="quality" className="px-3">
            {qualityLabel}
          </TabsTrigger>
        </TabsList>
        <TabsContent value="financial">{table('Financial measures by unit', financial)}</TabsContent>
        <TabsContent value="quality">{table(`${qualityLabel} by unit`, quality)}</TabsContent>
      </Tabs>

      <p data-slot="compare-note" className="flex items-start gap-2 text-sm text-muted-foreground">
        <Info className="mt-0.5 size-4 shrink-0" aria-hidden />
        <span>
          This table holds only the measures every business unit has. Industry measures, such as RevPAR, table turnover or bar sales per guest, live
          inside each application. Common measures are a proposal: labels and formulas are open to change.
        </span>
      </p>

      <RecordDrawer
        open={selected !== undefined}
        onOpenChange={(open) => {
          if (!open) setSelectedId(null)
        }}
        title={selected?.name ?? ''}
        subtitle={selected ? `${industryOf(selected)} · ${nameOf(selected.companyId)}` : undefined}
        chip={margin ? <StatusChip label={margin.label} tone={margin.tone} /> : undefined}
        fullPageHref={selected ? (access.unitLanding(selected.unitId) ?? undefined) : undefined}
        summary={
          selected ? (
            <div className="space-y-4">
              <SummaryFacts
                facts={[
                  { label: MEASURE_LABELS.revenue, value: money(selected.current.revenue) },
                  { label: MEASURE_LABELS.change, value: <Change value={revenueChange(selected)} /> },
                  { label: MEASURE_LABELS.attained, value: `${percent(attainedOf(selected.current))} of ${money(selected.current.target)}` },
                  { label: MEASURE_LABELS.costOfGoods, value: `${percent(costOfGoodsShare(selected.current), 1)} · ${money(selected.current.costOfGoods)}` },
                  { label: MEASURE_LABELS.labour, value: `${percent(labourShare(selected.current), 1)} · ${money(selected.current.labour)}` },
                  { label: MEASURE_LABELS.contribution, value: `${money(selected.current.contribution)} · ${percent(contributionShare(selected.current))}` },
                  { label: 'Planned contribution', value: `${money(selected.current.plannedContribution)} · ${percent(ratio(selected.current.plannedContribution, selected.current.revenue))}` },
                  ...(showOperations
                    ? [
                        { label: utilizationLabel(selected), value: `${percent(selected.utilization.value)}${selected.utilization.estimate ? ' (estimate)' : ''}` },
                        {
                          label: MEASURE_LABELS.rating,
                          value: selected.rating.average === null ? 'No ratings' : `${formatNumber(selected.rating.average, 1)} from ${selected.rating.count} ratings`,
                        },
                      ]
                    : []),
                  { label: MEASURE_LABELS.mapped, value: selected.import ? percent(selected.import.mapped) : NO_VALUE },
                ]}
              />
              <ImportChip unit={selected} />
            </div>
          ) : undefined
        }
        tabs={[
          {
            id: 'previous',
            label: 'Previous period',
            content: (
              <Table aria-label="This period against the previous one">
                <TableHeader>
                  <TableRow className="hover:bg-transparent">
                    <TableHead className="px-2 text-sm text-muted-foreground">Measure</TableHead>
                    <TableHead className="px-2 text-right text-sm text-muted-foreground">Last {data?.period.days} days</TableHead>
                    <TableHead className="px-2 text-right text-sm text-muted-foreground">The {data?.period.days} before</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {previousRows.map((row) => (
                    <TableRow key={row.label} className="hover:bg-transparent">
                      <TableCell className="px-2 text-base">{row.label}</TableCell>
                      <TableCell className="px-2 text-right text-base">{row.now}</TableCell>
                      <TableCell className="px-2 text-right text-base text-muted-foreground">{row.before}</TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            ),
          },
        ]}
      />
    </div>
  )
}
