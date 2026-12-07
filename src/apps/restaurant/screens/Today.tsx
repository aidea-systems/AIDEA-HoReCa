import { useQuery } from '@tanstack/react-query'
import { format } from 'date-fns'
import { Link } from 'react-router'

import { amountChange, demoNow, formatAge, formatDate, formatDayMonth, formatMoney, formatNumber, formatPercent, formatTime } from '@/core/format'
import { DataTable, ExceptionList, FloorPlan, KpiCard, PageHeader, StatusChip, type DataTableColumn, type ExceptionItem, type Tone } from '@/design/patterns'
import { getFloorPlan, getFoodSafety, getKitchenBoard, getServiceDay, listRecipes, type ServicePeriodDayView } from '@/data/repositories'
import { BarList, ImportFreshness, NO_VALUE, Panel, countOf, define, loadError, statusOf, useUnit, useUnitAttention } from '@/modules/shared'

import { RESTAURANT_MODULES } from '../config'
import { TABLE_STATUSES } from '../lib/reservations'

const SOURCE = 'Reservations and seatings entered here'
const LIST_LENGTH = 5
/** A dish is listed once its food cost has risen by this much in four weeks. */
const COST_RISE = 0.03
const TARGET_COST_SHARE = RESTAURANT_MODULES.recipes?.targetCostShare ?? 0.3
const STATE: Record<ServicePeriodDayView['state'], { label: string; tone: Tone }> = {
  upcoming: { label: 'Not started', tone: 'neutral' },
  running: { label: 'In service', tone: 'accent' },
  finished: { label: 'Finished', tone: 'neutral' },
}

/**
 * Today's service (spec 8.6): covers booked and seated by service period,
 * spend per cover, no-shows, the floor as it stands, how far the prep is,
 * food-safety checks that are overdue and dishes whose food cost is rising.
 * A block whose screen the reader may not open is absent.
 */
export function Today() {
  const { unitId, unitName, labelOf, linkTo, sees, pack } = useUnit()
  const now = demoNow()
  const showSales = sees('financial')
  const names = sees('guest-personal')
  const floorHref = linkTo('floor')
  const kitchenHref = linkTo('kitchen')
  const safetyHref = linkTo('food-safety')
  const recipesHref = linkTo('recipes')

  const day = useQuery({ queryKey: ['unit', unitId, 'service-day'], queryFn: () => getServiceDay(unitId) })
  const floor = useQuery({ queryKey: ['unit', unitId, 'floor'], queryFn: () => getFloorPlan(unitId), enabled: floorHref !== null })
  const kitchen = useQuery({ queryKey: ['unit', unitId, 'kitchen'], queryFn: () => getKitchenBoard(unitId), enabled: kitchenHref !== null })
  const safety = useQuery({ queryKey: ['unit', unitId, 'food-safety'], queryFn: () => getFoodSafety(unitId), enabled: safetyHref !== null })
  const recipes = useQuery({ queryKey: ['unit', unitId, 'recipes'], queryFn: () => listRecipes(unitId), enabled: recipesHref !== null })
  const { query: attention, items: findings } = useUnitAttention()

  const view = day.data
  const totals = view?.totals
  const comparable = view?.comparableDate ? `vs ${format(view.comparableDate, 'EEEE')} ${formatDayMonth(view.comparableDate)}, whole day` : ''
  const importNote = view?.importedThrough ? `Sales are imported up to ${formatTime(view.importedThrough)}.` : 'No sales are imported for this restaurant.'
  const nameOf = (id: string, fallback: string) => pack.metrics.find((metric) => metric.id === id)?.label ?? fallback
  const kpi = { status: statusOf(day), error: loadError('The service of today', day) }

  // Findings about the kitchen have blocks of their own below; the list keeps the rest.
  const ownBlocks = new Set([...(safetyHref ? ['food-safety'] : []), ...(recipesHref ? ['recipes'] : [])])
  const attentionItems = findings.filter((item) => item.path === null || !ownBlocks.has(item.path))
  const priceFindings = findings.filter((item) => item.path === 'recipes')

  const safetyItems: ExceptionItem[] = safetyHref
    ? [
        ...(safety.data?.equipment ?? []).flatMap((entry): ExceptionItem[] => {
          const href = `${safetyHref}?record=${encodeURIComponent(entry.id)}`
          if (entry.overdue && entry.dueAt) {
            return [{ id: `overdue:${entry.id}`, severity: 'critical', sentence: `Temperature check overdue on the ${entry.name.toLowerCase()}`, location: entry.last ? `${entry.location} · last read ${formatTime(entry.last.at)}, ${entry.last.valueC} °C` : entry.location, age: `due ${formatAge(entry.dueAt, now)}`, href }]
          }
          if (entry.outOfRange && entry.last) {
            return [{ id: `range:${entry.id}`, severity: 'warning', sentence: `${entry.name} reads ${entry.last.valueC} °C, outside ${entry.minC} to ${entry.maxC} °C`, location: entry.location, age: formatAge(entry.last.at, now), href }]
          }
          return []
        }),
        ...(safety.data?.cleaning ?? []).filter((task) => task.overdue).map((task): ExceptionItem => ({ id: `cleaning:${task.id}`, severity: 'warning', sentence: `Cleaning overdue: ${task.task.toLowerCase()}`, location: task.area, age: `due ${formatAge(task.dueAt, now)}`, href: `${safetyHref}?tab=cleaning` })),
      ]
    : []

  const rising = (recipes.data ?? []).filter((recipe) => recipe.kind === 'product' && recipe.costChange >= COST_RISE).sort((a, b) => b.costChange - a.costChange)
  const costItems: ExceptionItem[] = [
    ...priceFindings,
    ...rising.slice(0, LIST_LENGTH).map((recipe): ExceptionItem => ({
      id: recipe.id,
      severity: recipe.costShare !== null && recipe.costShare > TARGET_COST_SHARE ? 'warning' : 'info',
      sentence: `${recipe.name}: food cost up ${formatPercent(recipe.costChange, 1)} in four weeks`,
      location: `${formatMoney(recipe.portionCost)} a portion${recipe.costShare !== null ? ` · ${formatPercent(recipe.costShare)} of the price` : ''}`,
      age: 'now',
      href: `${recipesHref ?? ''}?record=${encodeURIComponent(recipe.id)}`,
    })),
  ]

  const columns: DataTableColumn<ServicePeriodDayView>[] = [
    {
      id: 'service',
      header: 'Service',
      cell: (service) => (
        <span className="block min-w-0">
          <span className="block font-medium text-foreground">{service.name}</span>
          <span className="block text-sm text-muted-foreground">{`${formatTime(service.from)} to ${formatTime(service.to)}`}</span>
        </span>
      ),
    },
    { id: 'state', header: 'Now', hideOnPhone: true, cell: (service) => <StatusChip tone={STATE[service.state].tone} label={STATE[service.state].label} /> },
    { id: 'booked', header: 'Booked', align: 'right', cell: (service) => formatNumber(service.coversBooked), definition: define('Guests of the reservations of the service that are not cancelled.', SOURCE, view?.calculatedAt, 'Every booking channel. Walk-ins are not booked.') },
    { id: 'seated', header: 'Seated', align: 'right', cell: (service) => formatNumber(service.coversSeated), definition: define('Guests seated in the service so far, walk-ins included.', SOURCE, view?.calculatedAt, 'A party seated between two services counts with the nearer one.') },
    { id: 'expected', header: 'To arrive', align: 'right', hideOnPhone: true, cell: (service) => formatNumber(service.coversExpected) },
    { id: 'no-shows', header: 'No-shows', align: 'right', hideOnPhone: true, cell: (service) => formatNumber(service.noShows) },
    ...(showSales
      ? [
          {
            id: 'spend',
            header: nameOf('average-cover', 'Spend per cover'),
            align: 'right' as const,
            cell: (service: ServicePeriodDayView) => (service.spendPerCover !== null ? formatMoney(service.spendPerCover) : NO_VALUE),
            definition: define('Imported sales of the service hours divided by the covers the POS reports for them.', view?.import?.source ?? 'POS import', view?.calculatedAt, importNote),
          },
        ]
      : []),
  ]

  return (
    <div data-slot="restaurant-today" className="space-y-6">
      <PageHeader title={labelOf('', "Today's service")} context={`${unitName} · ${format(view?.businessDate ?? now, 'EEEE')} ${formatDate(view?.businessDate ?? now)}`} meta={showSales ? <ImportFreshness source={view?.import} /> : undefined} />

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <KpiCard
          label="Covers booked"
          value={totals ? formatNumber(totals.coversBooked) : undefined}
          {...kpi}
          definition={define('Guests of the reservations for today that are not cancelled.', SOURCE, view?.calculatedAt, 'Every service period of today. Walk-ins are counted when they are seated.')}
          footer={totals ? <p className="text-sm text-muted-foreground">{`${formatNumber(totals.coversExpected)} still to arrive · ${countOf(totals.reservations, 'reservation')}`}</p> : undefined}
        />
        <KpiCard
          label="Covers seated"
          value={totals ? formatNumber(totals.coversSeated) : undefined}
          {...kpi}
          definition={define('Guests seated so far today, reservations and walk-ins, those who have left included.', SOURCE, view?.calculatedAt, 'Parties seated on the floor plan.')}
          footer={view ? <p className="text-sm text-muted-foreground">{`${formatNumber(view.services.reduce((total, service) => total + service.walkInCovers, 0))} of them walk-ins · ${formatNumber(view.seats)} seats`}</p> : undefined}
        />
        {showSales ? (
          <KpiCard
            label={nameOf('average-cover', 'Spend per cover')}
            value={totals && totals.spendPerCover !== null ? formatMoney(totals.spendPerCover) : undefined}
            change={totals && totals.spendPerCover !== null && totals.comparableSpendPerCover !== null ? amountChange(totals.spendPerCover, totals.comparableSpendPerCover, comparable) : undefined}
            {...kpi}
            empty={{ title: 'No sales yet today' }}
            definition={define('Imported sales of today divided by the covers the POS reports, so far.', view?.import?.source ?? 'POS import', view?.calculatedAt, importNote)}
            footer={totals && totals.importedCovers > 0 ? <p className="text-sm text-muted-foreground">{`${formatMoney(totals.revenue, { whole: true })} over ${formatNumber(totals.importedCovers)} covers`}</p> : undefined}
          />
        ) : null}
        <KpiCard
          label="No-shows today"
          value={totals ? formatNumber(totals.noShows) : undefined}
          {...kpi}
          definition={define('Reservations for today whose party did not come and did not cancel.', SOURCE, view?.calculatedAt, 'A reservation is marked as a no-show by hand, once its time has passed.')}
          footer={totals && totals.reservations > 0 ? <p className="text-sm text-muted-foreground">{`${formatPercent(totals.noShows / totals.reservations, 1)} of the reservations of today`}</p> : undefined}
        />
      </div>

      <div className="grid gap-4 xl:grid-cols-3">
        <Panel title="Service periods" description="Covers booked, seated and still to arrive" flush className="xl:col-span-2">
          <DataTable
            label="Covers by service period"
            rows={view?.services ?? []}
            columns={columns}
            getRowId={(service) => service.id}
            status={statusOf(day)}
            error={loadError('The service periods', day)}
            empty={{ title: 'No service periods', description: 'They appear once the restaurant has its opening hours set up.' }}
            className="rounded-none border-0"
          />
        </Panel>

        <Panel title="Needs attention" description="Findings, incidents and faults that are open" flush>
          <ExceptionList
            label="What needs attention"
            items={attentionItems}
            status={statusOf(attention)}
            error={loadError('The list', attention)}
            empty={{ title: 'Nothing needs attention', description: 'No-show patterns, stock findings, overdue maintenance and incidents of the last day appear here.' }}
          />
        </Panel>

        {floorHref ? (
          <Panel
            title="Floor now"
            description={floor.data ? `${formatNumber(floor.data.covers.seated)} guests at tables · ${countOf(floor.data.tables.filter((table) => table.status === 'free').length, 'table')} free` : undefined}
            flush
            className="xl:col-span-2"
            aside={
              <Link to={floorHref} className="text-sm font-medium text-primary hover:underline">
                Open the floor plan
              </Link>
            }
          >
            <FloorPlan
              label={`${unitName} floor now`}
              areas={(floor.data?.areas ?? []).map((area) => ({ id: area.id, label: area.name }))}
              tables={(floor.data?.tables ?? []).map((table) => ({
                id: table.id,
                areaId: table.areaId,
                label: table.label,
                seats: table.seats,
                shape: table.shape,
                x: table.x,
                y: table.y,
                status: table.status,
                note: table.party ? `${names ? table.party.guestName : 'Party'} · ${table.party.partySize}` : table.status === 'reserved' && table.next ? `${formatTime(table.next.at)} · ${table.next.partySize}` : undefined,
              }))}
              statuses={TABLE_STATUSES}
              status={statusOf(floor)}
              error={loadError('The floor', floor)}
              className="rounded-none border-0"
            />
          </Panel>
        ) : null}

        <div className={`min-w-0 space-y-4 ${floorHref ? '' : 'xl:col-span-3'}`}>
          {kitchenHref ? (
            <Panel
              title="Prep status"
              description={kitchen.data ? `${kitchen.data.done} of ${kitchen.data.total} prep tasks done` : undefined}
              status={statusOf(kitchen) ?? (kitchen.data?.total === 0 ? 'empty' : undefined)}
              empty={{ title: 'No prep list today', description: 'The prep list of the day appears here by station.' }}
              error={loadError('The prep list', kitchen)}
              aside={
                <Link to={kitchenHref} className="text-sm font-medium text-primary hover:underline">
                  Open the kitchen
                </Link>
              }
            >
              <BarList
                label="Prep done by station"
                rows={(kitchen.data?.stations ?? []).map((station) => ({ id: station.name, label: station.name, value: station.total > 0 ? station.done / station.total : 0, note: `${station.done} of ${station.total} done` }))}
                format={(value) => formatPercent(value)}
                max={1}
              />
            </Panel>
          ) : null}

          {safetyHref ? (
            <Panel title="Food safety" description="Checks that are overdue or out of range" flush>
              <ExceptionList
                label="Food-safety checks that need attention"
                items={safetyItems}
                status={statusOf(safety)}
                error={loadError('The food-safety records', safety)}
                empty={{ title: 'Every check is on time', description: 'A temperature check that is late or out of range appears here.' }}
              />
            </Panel>
          ) : null}
        </div>

        {recipesHref ? (
          <Panel title="Food-cost alerts" description="Supplier prices that went up, and the dishes that cost more to make than four weeks ago" flush className="xl:col-span-3">
            <ExceptionList
              label="Food-cost alerts"
              items={costItems}
              status={statusOf(recipes)}
              error={loadError('The food cost', recipes)}
              empty={{ title: 'Food cost is steady', description: `A dish appears here once its food cost has risen by ${formatPercent(COST_RISE)} or more in four weeks.` }}
            />
          </Panel>
        ) : null}
      </div>
    </div>
  )
}
