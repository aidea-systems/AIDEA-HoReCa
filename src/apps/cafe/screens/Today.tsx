import { useQuery } from '@tanstack/react-query'
import { format, isSameDay } from 'date-fns'
import { Link } from 'react-router'

import { amountChange, demoNow, formatAge, formatDate, formatDayMonth, formatMoney, formatNumber, formatTime, ratio } from '@/core/format'
import { ExceptionList, KpiCard, PageHeader } from '@/design/patterns'
import { getTradingDay, listStockAlerts, listTasks } from '@/data/repositories'
import { ColumnChart, ImportFreshness, Panel, define, loadError, statusOf, useUnit, useUnitAttention, wholeMoney, type ColumnDatum } from '@/modules/shared'

import { CAFE_MODULES } from '../config'

const LIST_LENGTH = 5
const hourLabel = (hour: number) => String(hour).padStart(2, '0')
const VARIANCE_SHARE = CAFE_MODULES.inventory?.varianceAlertShare ?? 0.05

/**
 * Today (spec 8.5): the cafe's trading day so far against the same weekday a
 * week earlier, the hourly pattern, what needs attention, low stock and open
 * tasks. A block whose screen the reader may not open is absent.
 */
export function Today() {
  const { unitId, unitName, labelOf, linkTo, sees, userId, pack } = useUnit()
  const now = demoNow()
  const showSales = sees('financial')
  const inventory = linkTo('inventory')
  const tasksHref = linkTo('tasks')

  const day = useQuery({ queryKey: ['unit', unitId, 'trading-day'], queryFn: () => getTradingDay(unitId), enabled: showSales })
  // An entry leads to its record where the screen has a drawer for it.
  const { query: attention, items: attentionItems } = useUnitAttention()
  const alerts = useQuery({ queryKey: ['unit', unitId, 'stock-alerts', VARIANCE_SHARE], queryFn: () => listStockAlerts(unitId, { varianceShare: VARIANCE_SHARE }), enabled: inventory !== null })
  const tasks = useQuery({ queryKey: ['unit', unitId, 'tasks', userId], queryFn: () => listTasks(unitId, { userId }), enabled: tasksHref !== null })

  const view = day.data ?? undefined
  const noSales = day.isSuccess && !view
  const comparableDay = view ? format(view.comparableDate, 'EEEE') : 'the same weekday'
  const comparison = view ? `vs ${comparableDay} ${formatDayMonth(view.comparableDate)}, same hours` : ''
  const completeness = view
    ? `Sales are imported up to ${formatTime(view.importedThrough)}. The comparison covers the same hours of ${comparableDay} ${formatDate(view.comparableDate)}.`
    : 'The trading day so far.'
  const source = view?.import?.source ?? 'POS import'
  const nameOf = (id: string, fallback: string) => pack.metrics.find((metric) => metric.id === id)?.label ?? fallback
  const kpi = { status: statusOf(day), empty: { title: noSales ? 'No sales are imported here' : 'No sales yet today' } }

  const hours: ColumnDatum[] = (view?.hours ?? []).map((hour) => ({
    key: String(hour.hour),
    label: hourLabel(hour.hour),
    title: `${hourLabel(hour.hour)}:00 to ${hourLabel((hour.hour + 1) % 24)}:00`,
    value: hour.imported ? hour.revenue : null,
    compare: hour.comparable,
  }))

  const lowStock = (alerts.data ?? []).filter((alert) => alert.kind === 'out-of-stock' || alert.kind === 'low-stock')
  const openTasks = (tasks.data ?? [])
    .filter((task) => task.status !== 'done')
    .sort((a, b) => Number(b.overdue) - Number(a.overdue) || a.dueAt.getTime() - b.dueAt.getTime())

  return (
    <div data-slot="cafe-today" className="space-y-6">
      <PageHeader
        title={labelOf('', 'Today')}
        context={`${unitName} · ${format(view?.businessDate ?? now, 'EEEE')} ${formatDate(view?.businessDate ?? now)}`}
        meta={showSales ? <ImportFreshness source={view?.import} /> : undefined}
      />

      {showSales ? (
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          <KpiCard
            label={`${nameOf('revenue', 'Sales')} so far`}
            value={view ? wholeMoney(view.today.revenue) : undefined}
            change={view ? amountChange(view.today.revenue, view.comparableSoFar.revenue, comparison) : undefined}
            target={view && view.target > 0 ? { label: `Target for the day ${wholeMoney(view.target)}`, progress: view.today.revenue / view.target } : undefined}
            {...kpi}
            error={loadError('The sales of today', day)}
            definition={define(
              'Sales of the current business date net of VAT, up to the last import. The target is the sales target of the month, counted by day.',
              source,
              view?.calculatedAt,
              view ? `${completeness} ${comparableDay} closed at ${wholeMoney(view.comparableFullDay)}.` : completeness,
            )}
          />
          <KpiCard
            label={nameOf('transactions', 'Transactions')}
            value={view ? formatNumber(view.today.transactions) : undefined}
            change={view ? amountChange(view.today.transactions, view.comparableSoFar.transactions, comparison) : undefined}
            {...kpi}
            error={loadError('The transactions of today', day)}
            definition={define('Receipts of the current business date, up to the last import.', source, view?.calculatedAt, completeness)}
          />
          <KpiCard
            label={nameOf('average-transaction', 'Average transaction value')}
            value={view && view.today.transactions > 0 ? formatMoney(view.today.revenue / view.today.transactions) : undefined}
            change={
              view
                ? amountChange(ratio(view.today.revenue, view.today.transactions) ?? 0, ratio(view.comparableSoFar.revenue, view.comparableSoFar.transactions) ?? 0, comparison)
                : undefined
            }
            {...kpi}
            error={loadError('The average transaction value', day)}
            definition={define('Sales so far divided by the number of transactions so far.', source, view?.calculatedAt, completeness)}
          />
          <KpiCard
            label={nameOf('items', 'Items sold')}
            value={view ? formatNumber(view.today.items) : undefined}
            change={view ? amountChange(view.today.items, view.comparableSoFar.items, comparison) : undefined}
            {...kpi}
            error={loadError('The items sold today', day)}
            definition={define('Products sold on the current business date, counting every line of every receipt.', source, view?.calculatedAt, completeness)}
          />
        </div>
      ) : null}

      <div className="grid gap-4 xl:grid-cols-3">
        {showSales ? (
          <Panel
            title="Sales by hour"
            description={view ? `Today against ${comparableDay} ${formatDayMonth(view.comparableDate)} · imported up to ${formatTime(view.importedThrough)}` : undefined}
            className="xl:col-span-2"
            status={statusOf(day) ?? (noSales ? 'empty' : undefined)}
            empty={{ title: 'No sales are imported here', description: 'The hourly pattern appears once the POS import is connected for this cafe.' }}
            error={loadError('The sales by hour', day)}
          >
            <ColumnChart label="Sales by hour, today against the same weekday a week earlier" data={hours} valueLabel="Today" compareLabel={view ? `${comparableDay} ${formatDayMonth(view.comparableDate)}` : 'A week earlier'} format={wholeMoney} />
          </Panel>
        ) : null}

        <Panel title="Needs attention" description="Findings, incidents and faults that are open" flush className={showSales ? undefined : 'xl:col-span-3'}>
          <ExceptionList
            label="What needs attention"
            items={attentionItems}
            status={statusOf(attention)}
            error={loadError('The list', attention)}
            empty={{ title: 'Nothing needs attention', description: 'Stock findings, overdue maintenance and incidents of the last day appear here.' }}
          />
        </Panel>

        {inventory ? (
          <Panel
            title="Low stock"
            description="At or below the reorder point"
            flush
            className={tasksHref ? 'xl:col-span-2' : 'xl:col-span-3'}
            aside={
              lowStock.length > LIST_LENGTH ? (
                <Link to={`${inventory}?tab=alerts`} className="text-sm font-medium text-primary hover:underline">
                  All {lowStock.length}
                </Link>
              ) : undefined
            }
          >
            <ExceptionList
              label="Low stock"
              items={lowStock.slice(0, LIST_LENGTH).map((alert) => ({
                id: alert.id,
                severity: alert.severity,
                sentence: alert.sentence,
                location: alert.detail,
                age: 'now',
                href: `${inventory}?${alert.record.param}=${encodeURIComponent(alert.record.id)}`,
              }))}
              status={statusOf(alerts)}
              error={loadError('The stock levels', alerts)}
              empty={{ title: 'Nothing is running low', description: 'Items appear here when they reach their reorder point.' }}
            />
          </Panel>
        ) : null}

        {tasksHref ? (
          <Panel
            title="Open tasks"
            description="Overdue first, then the soonest due"
            flush
            className={inventory ? undefined : 'xl:col-span-3'}
            aside={
              openTasks.length > LIST_LENGTH ? (
                <Link to={tasksHref} className="text-sm font-medium text-primary hover:underline">
                  All {openTasks.length}
                </Link>
              ) : undefined
            }
          >
            <ExceptionList
              label="Open tasks"
              items={openTasks.slice(0, LIST_LENGTH).map((task) => ({
                id: task.id,
                severity: task.overdue ? 'warning' : 'info',
                sentence: task.title,
                location: `${task.department}${task.mine ? ' · assigned to you' : task.assigneeName ? ` · ${task.assigneeName}` : ''}`,
                age: task.overdue ? `was due ${formatAge(task.dueAt, now)}` : `due ${isSameDay(task.dueAt, now) ? formatTime(task.dueAt) : formatDayMonth(task.dueAt)}`,
                href: `${tasksHref}?record=${encodeURIComponent(task.id)}`,
              }))}
              status={statusOf(tasks)}
              error={loadError('The tasks', tasks)}
              empty={{ title: 'No open tasks', description: 'Tasks appear here when someone adds one or a checklist asks for a follow-up.' }}
            />
          </Panel>
        ) : null}
      </div>
    </div>
  )
}
