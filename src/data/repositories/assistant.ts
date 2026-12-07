import { format } from 'date-fns'

import { formatDate, formatDayMonth, formatTime } from '@/core/format/dates'
import { formatChange, formatMoney, formatNumber, formatPercent } from '@/core/format/numbers'

import {
  countVariances,
  eventStockCover,
  isAboveStandard,
  isPromoterFlagged,
  onHandOf,
  overdueWorkOrders,
  promoterStats,
  recentPriceChanges,
  roomConsumption,
  temperatureWatch,
} from '../domain/analysis'
import { productCost, productIndex, recipePortionCost } from '../domain/costing'
import { eventFigures, perAttendee } from '../domain/events'
import { hotelNights, nightKey, onTheBooks, roomsAvailable } from '../domain/hotel'
import { dayOfIndex, dayProductQty } from '../domain/sales'
import { listExceptions as findExceptions } from '../domain/stories'
import type { GuestList, NightclubData } from '../types/industry'
import type { SalesCube } from '../types/shared'
import type { DemoWorld } from '../types/world'
import { groupPerformanceOf, type PeriodFiguresView, type UnitPerformanceView } from './group'
import type { DataCategoryView } from './links'
import { lapsedPeople } from './people'
import { read, unitOf } from './runtime'

/**
 * One suggested question of the assistant with its sample answer (spec 5.5).
 * Scripted, not generated: the wording is fixed and the figures are read from
 * the same sample data as the screens, so the answer and "Open report" agree.
 */
export interface AssistantAnswerView {
  id: string
  question: string
  answer: string
  /** Reporting period in words. */
  period: string
  sources: { label: string; value: string }[]
  completeness: string
  /** Where "Open report" leads, under /group. '' is the portfolio. */
  reportPath: '' | 'compare' | 'exceptions'
  /** The kind of data the answer reveals. A reader who may not see it is not offered the question. */
  category: DataCategoryView
}

const money = (amount: number) => formatMoney(amount, { whole: true })
const ratio = (part: number, whole: number) => (whole > 0 ? part / whole : 0)
const change = (figures: { current: PeriodFiguresView; previous: PeriodFiguresView }) => ratio(figures.current.revenue - figures.previous.revenue, figures.previous.revenue)
const lowest = <T>(list: T[], value: (entry: T) => number) => list.reduce((best, entry) => (value(entry) < value(best) ? entry : best))
const highest = <T>(list: T[], value: (entry: T) => number) => list.reduce((best, entry) => (value(entry) > value(best) ? entry : best))
const count = (total: number, one: string, many = `${one}s`) => `${total} ${total === 1 ? one : many}`

/** The suggested questions of the group layer, in the order they are offered. */
export function listGroupAssistantAnswers(): Promise<AssistantAnswerView[]> {
  return read((world) => {
    const performance = groupPerformanceOf(world)
    const { period, group } = performance
    const units = performance.units.filter((unit) => unit.current.revenue > 0)
    if (units.length === 0) return []
    const nameOf = (unitId: string) => world.units.find((unit) => unit.id === unitId)?.name ?? 'a unit'

    const periodText = `Last ${period.days} days, ${formatDayMonth(period.from)} to ${formatDayMonth(period.to)}`
    const against = `${periodText}, against the ${period.days} days before`
    const failing = performance.units.filter((unit) => unit.import?.failed)
    const imports =
      failing.length > 0
        ? `${failing.map((unit) => `${unit.name}'s ${unit.import?.source ?? 'import'} has been failing since ${formatTime(unit.import?.failedSince ?? world.anchor)}`).join('; ')}. The period ends yesterday, so its figures are complete.`
        : `All ${performance.units.length} units are imported up to yesterday.`
    const management = `Costs come from the monthly management reporting, applied to the revenue of the period. ${imports}`

    const answers: AssistantAnswerView[] = []

    /* Furthest behind target. */
    const withTarget = units.filter((unit) => unit.current.target > 0)
    if (withTarget.length > 0) {
      const attained = (unit: UnitPerformanceView) => ratio(unit.current.revenue, unit.current.target)
      const behind = lowest(withTarget, attained)
      const groupAttained = ratio(group.current.revenue, group.current.target)
      answers.push({
        id: 'group-target',
        question: 'Which business unit is furthest behind target?',
        answer:
          attained(behind) < 1
            ? `${behind.name} is furthest behind: ${money(behind.current.revenue)} against a target of ${money(behind.current.target)}, which is ${formatPercent(attained(behind))}. The group as a whole is at ${formatPercent(groupAttained)} of its target.`
            : `Every unit is at or above its target. The closest to it is ${behind.name}, at ${formatPercent(attained(behind))}. The group as a whole is at ${formatPercent(groupAttained)}.`,
        period: periodText,
        sources: [
          { label: `${behind.name}, revenue`, value: money(behind.current.revenue) },
          { label: `${behind.name}, target`, value: money(behind.current.target) },
          { label: `${group.name}, revenue against target`, value: formatPercent(groupAttained) },
        ],
        completeness: `Targets are the monthly revenue targets, counted by day. ${imports}`,
        reportPath: 'compare',
        category: 'financial',
      })
    }

    /* What is open now. */
    const exceptions = findExceptions(world)
    const critical = exceptions.filter((exception) => exception.severity === 'critical')
    const places = new Set(exceptions.map((exception) => exception.unitId)).size
    answers.push({
      id: 'group-attention',
      question: 'What needs attention across the group right now?',
      answer:
        exceptions.length === 0
          ? 'Nothing is open. No unit has a finding outside its normal range.'
          : `${count(exceptions.length, 'exception')} ${exceptions.length === 1 ? 'is' : 'are'} open in ${count(places, 'unit')}. ${
              critical.length > 0
                ? `${critical.length === 1 ? 'One is' : `${critical.length} are`} critical: ${critical.map((exception) => `${exception.sentence} (${nameOf(exception.unitId)})`).join('; ')}.`
                : 'None is critical.'
            }`,
      period: `Now, ${formatTime(world.anchor)}`,
      sources: [
        { label: 'Critical', value: String(critical.length) },
        { label: 'Warnings', value: String(exceptions.filter((exception) => exception.severity === 'warning').length) },
        { label: 'Notes', value: String(exceptions.filter((exception) => exception.severity === 'info').length) },
      ],
      completeness: `Exceptions are found in the records of all ${performance.units.length} units each time they are read.`,
      reportPath: 'exceptions',
      category: 'operational',
    })

    /* Labour cost share. */
    const labourShare = (unit: UnitPerformanceView) => ratio(unit.current.labour, unit.current.revenue)
    const leanest = lowest(units, labourShare)
    const heaviest = highest(units, labourShare)
    answers.push({
      id: 'group-labour',
      question: 'How does labour cost share compare across units?',
      answer: `Labour cost runs from ${formatPercent(labourShare(leanest), 1)} of revenue at ${leanest.name} to ${formatPercent(labourShare(heaviest), 1)} at ${heaviest.name}. The group is at ${formatPercent(ratio(group.current.labour, group.current.revenue), 1)}.`,
      period: periodText,
      sources: [
        { label: `Lowest, ${leanest.name}`, value: formatPercent(labourShare(leanest), 1) },
        { label: `Highest, ${heaviest.name}`, value: formatPercent(labourShare(heaviest), 1) },
        { label: group.name, value: formatPercent(ratio(group.current.labour, group.current.revenue), 1) },
      ],
      completeness: management,
      reportPath: 'compare',
      category: 'financial',
    })

    /* Largest improvement. */
    const compared = units.filter((unit) => unit.previous.revenue > 0)
    if (compared.length > 0) {
      const best = highest(compared, change)
      answers.push({
        id: 'group-improved',
        question: 'Which unit improved most on the previous four weeks?',
        answer:
          change(best) > 0
            ? `${best.name} improved most: revenue is ${formatChange(change(best))} on the ${period.days} days before, at ${money(best.current.revenue)}. Group revenue is ${formatChange(change(group))}.`
            : `No unit grew. ${best.name} held up best, at ${formatChange(change(best))} on the ${period.days} days before. Group revenue is ${formatChange(change(group))}.`,
        period: against,
        sources: [
          { label: `${best.name}, last ${period.days} days`, value: money(best.current.revenue) },
          { label: `${best.name}, ${period.days} days before`, value: money(best.previous.revenue) },
          { label: `${group.name}, change`, value: formatChange(change(group)) },
        ],
        completeness: `Both periods hold the same weekdays. ${imports}`,
        reportPath: '',
        category: 'financial',
      })
    }

    /* Margin against plan. */
    const margin = (unit: UnitPerformanceView) => ratio(unit.current.contribution, unit.current.revenue)
    const planned = (unit: UnitPerformanceView) => ratio(unit.current.plannedContribution, unit.current.revenue)
    const gap = (unit: UnitPerformanceView) => margin(unit) - planned(unit)
    const squeezed = lowest(units, gap)
    answers.push({
      id: 'group-margin',
      question: 'Where is the margin under pressure?',
      answer:
        gap(squeezed) < 0
          ? `${squeezed.name} is furthest below plan: its estimated contribution is ${formatPercent(margin(squeezed), 1)} of revenue against ${formatPercent(planned(squeezed), 1)} planned. Cost of goods takes ${formatPercent(ratio(squeezed.current.costOfGoods, squeezed.current.revenue), 1)} of revenue and labour ${formatPercent(labourShare(squeezed), 1)}.`
          : `No unit is below its planned margin. ${squeezed.name} is closest to it, at ${formatPercent(margin(squeezed), 1)} of revenue against ${formatPercent(planned(squeezed), 1)} planned.`,
      period: periodText,
      sources: [
        { label: `${squeezed.name}, estimated contribution`, value: `${money(squeezed.current.contribution)} (${formatPercent(margin(squeezed), 1)})` },
        { label: `${squeezed.name}, planned`, value: formatPercent(planned(squeezed), 1) },
        { label: `${squeezed.name}, cost of goods`, value: formatPercent(ratio(squeezed.current.costOfGoods, squeezed.current.revenue), 1) },
      ],
      completeness: `Estimate: revenue less cost of goods and labour, nothing else deducted. ${management}`,
      reportPath: 'compare',
      category: 'financial',
    })

    /* Guest rating. */
    const rated = performance.units.filter((unit) => unit.rating.average !== null)
    if (rated.length > 1) {
      const rating = (unit: UnitPerformanceView) => unit.rating.average ?? 0
      const worst = lowest(rated, rating)
      const top = highest(rated, rating)
      answers.push({
        id: 'group-rating',
        question: 'Which unit has the lowest guest rating?',
        answer: `${worst.name} has the lowest rating: ${rating(worst).toFixed(1)} of 5 from ${count(worst.rating.count, 'rating')}. The highest is ${top.name}, at ${rating(top).toFixed(1)}.`,
        period: `Last ${performance.basis.ratingDays} days`,
        sources: [
          { label: worst.name, value: `${rating(worst).toFixed(1)} of 5` },
          { label: top.name, value: `${rating(top).toFixed(1)} of 5` },
        ],
        completeness: 'Ratings come from surveys, review sites, email and direct feedback. Every rating counts the same.',
        reportPath: 'compare',
        category: 'operational',
      })
    }

    return answers
  })
}

/* ---------- Inside a unit ---------- */

/**
 * The answer to one suggested question of a unit's application. The questions
 * themselves (wording, "Open report" target) belong to the pack, which names an
 * answer by its id; the figures are read here, from the same records as the
 * screens the answer links to.
 */
export interface UnitAssistantAnswerView {
  id: UnitAnswerId
  answer: string
  period: string
  sources: { label: string; value: string }[]
  completeness: string
}

export type UnitAnswerId =
  | 'best-location'
  | 'top-products'
  | 'declining-products'
  | 'stock-variance'
  | 'lowest-margin'
  | 'reorder'
  | 'lapsed-people'
  | 'latest-campaign'
  | 'overdue-maintenance'
  // Answered where there is a kitchen and a reservation book.
  | 'rising-food-cost'
  | 'supplier-price-rise'
  | 'no-show-by-source'
  | 'overdue-food-safety'
  // Answered where rooms are sold.
  | 'occupancy-tonight'
  | 'consumption-above-standard'
  | 'rooms-out-of-order'
  | 'channel-revenue'
  // Answered where nights are sold as events.
  | 'stock-out-forecast'
  | 'promoter-arrivals'
  | 'event-contribution'
  | 'revenue-per-attendee'
  | 'guest-list-arrival-rate'
  | 'weekend-issues'

const list = (parts: string[]) => (parts.length <= 1 ? (parts[0] ?? '') : `${parts.slice(0, -1).join(', ')} and ${parts[parts.length - 1]}`)

function soldBetween(cube: SalesCube, fromDay: number, toDay: number): number[] {
  const qty = new Array<number>(cube.productIds.length).fill(0)
  for (let day = Math.max(0, fromDay); day <= toDay; day++) dayProductQty(cube, day).forEach((sold, index) => (qty[index] += sold))
  return qty
}

const LIST_TYPES: Record<GuestList['type'], string> = { general: 'General lists', promoter: 'Promoter lists', birthday: 'Birthday lists', staff: 'Staff lists' }

/** The answers of a venue that sells its nights as events. Every figure is grouped by the business date of the night. */
function clubAnswers(world: DemoWorld, club: NightclubData, asOf: Date): UnitAssistantAnswerView[] {
  const answers: UnitAssistantAnswerView[] = []
  const finished = club.events.filter((event) => event.endsAt <= asOf).sort((a, b) => b.businessDate.getTime() - a.businessDate.getTime())

  /* Bar stock the coming events are forecast to use up. */
  const cover = eventStockCover(world, club.unitId, asOf)
  if (cover) {
    const short = cover.rows.filter((row) => row.cover < 1)
    const when = cover.tonight ? 'tonight' : 'before Saturday'
    answers.push({
      id: 'stock-out-forecast',
      answer:
        short.length > 0
          ? `${count(short.length, 'product is', 'products are')} likely to run out ${when}: ${list(short.slice(0, 4).map((row) => `${row.item.name} (${formatPercent(row.cover)} of the forecast need on hand)`))}.${short.length > 4 ? ` ${count(short.length - 4, 'other is', 'others are')} on the alert list.` : ''}`
          : `Nothing is forecast to run out ${when}: every product in use covers the forecast need of the coming events.`,
      period: `From now, ${formatTime(asOf)}, to the end of the next Saturday night`,
      sources: (short.length > 0 ? short : cover.rows).slice(0, 4).map((row) => ({ label: row.item.name, value: `${formatNumber(Math.round(row.onHand * 10) / 10)} ${row.item.unit} on hand, about ${formatNumber(Math.ceil(row.need))} needed` })),
      completeness: 'A forecast: the use per guest of the nights already served, times the guests the plan expects. Stock counts that are not yet entered are not in it.',
    })
  }

  /* Which promoters brought the most guests through the door. */
  const promoters = promoterStats(world, club.unitId, asOf).filter((stats) => stats.registrations > 0).sort((a, b) => b.guests - a.guests)
  const promoterName = (id: string) => club.promoters.find((promoter) => promoter.id === id)?.name ?? 'Promoter'
  if (promoters.length > 0) {
    const flagged = promoters.filter(isPromoterFlagged)
    answers.push({
      id: 'promoter-arrivals',
      answer: `${promoterName(promoters[0].promoterId)} brought the most guests through the door: ${formatNumber(promoters[0].guests)} from ${count(promoters[0].arrivals, 'checked-in entry', 'checked-in entries')}.${promoters[1] ? ` ${promoterName(promoters[1].promoterId)} follows with ${formatNumber(promoters[1].guests)}.` : ''}${flagged.length > 0 ? ` ${list(flagged.map((stats) => promoterName(stats.promoterId)))} ${flagged.length === 1 ? 'has' : 'have'} a no-show rate of ${list(flagged.map((stats) => formatPercent(stats.noShowRate)))}.` : ''}`,
      period: 'Guest lists of every night that is over',
      sources: promoters.slice(0, 4).map((stats) => ({ label: promoterName(stats.promoterId), value: `${formatNumber(stats.guests)} guests, ${formatPercent(stats.noShowRate)} no-shows` })),
      completeness: 'Guests are entries checked in at the door with their plus-ones. Cancelled entries are left out. Commission is an estimate, never a payable amount.',
    })
  }

  /* The events of the last four weeks, by what they came to. */
  const recent = finished.filter((event) => asOf.getTime() - event.endsAt.getTime() <= 28 * 86_400_000)
  const results = recent.map((event) => {
    const figures = eventFigures(world, club, event)
    return { event, figures, ...perAttendee(figures) }
  })
  const period = recent.length > 0 ? `Events from ${formatDayMonth(recent[recent.length - 1].businessDate)} to ${formatDayMonth(recent[0].businessDate)}` : 'The last four weeks'
  const nightOf = (event: (typeof recent)[number]) => `${event.name} on ${formatDayMonth(event.businessDate)}`
  if (results.length > 0) {
    const byContribution = [...results].sort((a, b) => b.figures.contribution - a.figures.contribution)
    const best = byContribution[0]
    const worst = byContribution[byContribution.length - 1]
    answers.push({
      id: 'event-contribution',
      answer: `${nightOf(best.event)} generated the highest contribution: ${money(best.figures.contribution)} on ${money(best.figures.revenue)} of revenue and ${formatNumber(best.figures.attendance)} guests.${worst !== best ? ` The lowest was ${nightOf(worst.event)}, at ${money(worst.figures.contribution)}.` : ''}`,
      period,
      sources: byContribution.slice(0, 4).map((entry) => ({ label: nightOf(entry.event), value: money(entry.figures.contribution) })),
      completeness: 'Contribution is revenue less the event costs entered, the beverage cost worked out from recipes and the promoter commission of the arrivals. An estimate, not an accounting result.',
    })

    const byGuest = results.filter((entry) => entry.revenuePerAttendee !== null).sort((a, b) => (b.revenuePerAttendee ?? 0) - (a.revenuePerAttendee ?? 0))
    if (byGuest.length > 0) {
      answers.push({
        id: 'revenue-per-attendee',
        answer: `${nightOf(byGuest[0].event)} had the highest revenue per guest: ${formatMoney(byGuest[0].revenuePerAttendee ?? 0)}.${byGuest[1] ? ` ${nightOf(byGuest[1].event)} follows with ${formatMoney(byGuest[1].revenuePerAttendee ?? 0)}.` : ''} Across the period a guest brought in ${formatMoney(ratio(results.reduce((sum, entry) => sum + entry.figures.revenue, 0), results.reduce((sum, entry) => sum + entry.figures.attendance, 0)))} on average.`,
        period,
        sources: byGuest.slice(0, 4).map((entry) => ({ label: nightOf(entry.event), value: `${formatMoney(entry.revenuePerAttendee ?? 0)} from ${formatNumber(entry.figures.attendance)} guests` })),
        completeness: 'Revenue is bar sales and ticket revenue of the business date. Guests are the people through the door: ticket scans, guest-list arrivals and VIP parties. Tickets sold but not scanned are not guests.',
      })
    }
  }

  /* Which kind of guest list turns into guests. */
  const ids = new Set(finished.map((event) => event.id))
  const typeOf = new Map(club.guestLists.map((entry) => [entry.id, entry.type]))
  const byType = new Map<GuestList['type'], { registered: number; arrived: number }>()
  for (const entry of club.entries) {
    if (!ids.has(entry.eventId) || entry.status === 'cancelled') continue
    const type = typeOf.get(entry.listId) ?? 'general'
    const row = byType.get(type) ?? { registered: 0, arrived: 0 }
    row.registered += 1
    if (entry.status === 'checked-in') row.arrived += 1
    byType.set(type, row)
  }
  const types = [...byType].map(([type, row]) => ({ type, ...row, rate: ratio(row.arrived, row.registered) })).sort((a, b) => b.rate - a.rate)
  if (types.length > 0) {
    answers.push({
      id: 'guest-list-arrival-rate',
      answer: `${LIST_TYPES[types[0].type]} have the highest arrival rate: ${formatPercent(types[0].rate)} of the names on them came.${types.length > 1 ? ` ${LIST_TYPES[types[types.length - 1].type]} have the lowest, at ${formatPercent(types[types.length - 1].rate)}.` : ''}`,
      period: 'Guest lists of every night that is over',
      sources: types.map((row) => ({ label: LIST_TYPES[row.type], value: `${formatNumber(row.arrived)} of ${formatNumber(row.registered)} arrived` })),
      completeness: 'An entry counts once, whatever its plus-ones. Cancelled entries are left out. A guest-list entry is not proof of identity or admission.',
    })
  }

  /* The incidents of last weekend: the Thursday to Saturday of the latest Saturday that is over. */
  const saturday = finished.find((event) => event.businessDate.getDay() === 6)
  if (saturday) {
    const from = new Date(saturday.businessDate.getTime() - 2 * 86_400_000)
    const nights = finished.filter((event) => event.businessDate >= from && event.businessDate <= saturday.businessDate)
    const nightIds = new Set(nights.map((event) => event.id))
    const incidents = world.incidents.filter((incident) => incident.unitId === club.unitId && incident.eventId !== undefined && nightIds.has(incident.eventId))
    const categories = new Map<string, number>()
    for (const incident of incidents) categories.set(incident.category, (categories.get(incident.category) ?? 0) + 1)
    const ranked = [...categories].sort((a, b) => b[1] - a[1])
    const high = incidents.filter((incident) => incident.severity === 'high')
    answers.push({
      id: 'weekend-issues',
      answer:
        incidents.length > 0
          ? `${count(incidents.length, 'incident was', 'incidents were')} logged over ${count(nights.length, 'night')}: ${list(ranked.slice(0, 3).map(([category, total]) => `${category.toLowerCase()} (${total})`))}.${high.length > 0 ? ` ${count(high.length, 'was', 'were')} of high severity: ${list(high.slice(0, 2).map((incident) => incident.title.toLowerCase()))}.` : ' None was of high severity.'}`
          : `No incident was logged over the ${count(nights.length, 'night')} of last weekend.`,
      period: `Nights from ${formatDayMonth(from)} to ${formatDayMonth(saturday.businessDate)}`,
      sources: ranked.length > 0 ? ranked.slice(0, 4).map(([category, total]) => ({ label: category, value: String(total) })) : [{ label: 'Incidents', value: '0' }],
      completeness: 'Incidents as the door and security teams logged them. Security incidents are shown only to roles that may see them.',
    })
  }

  return answers
}

/**
 * The sample answers of a unit, for the questions that can be answered from its
 * records. `person` is what the application calls its guests ("customer").
 */
export function listUnitAssistantAnswers(unitId: string, words: { person: { one: string; many: string } }): Promise<UnitAssistantAnswerView[]> {
  return read((world, { asOf }) => {
    const unit = unitOf(world, unitId)
    const answers: UnitAssistantAnswerView[] = []
    const cube = world.sales[unit.id]
    const products = productIndex(world.products)
    const integration = world.integrations.find((entry) => entry.unitId === unit.id && entry.kind === 'pos')
    const imports =
      integration?.status === 'failed'
        ? `The POS import has been failing since ${formatTime(integration.lastSuccessAt)}. The period ends yesterday, so its figures are complete.`
        : 'Sales are imported up to yesterday; today is left out because it is still trading.'
    const people = words.person.many.toLowerCase()

    /* Best location of the company last month. */
    const lastMonth = world.finance.filter((month) => month.closed).reduce<Date | null>((latest, month) => (!latest || month.month > latest ? month.month : latest), null)
    const siblings = world.units.filter((entry) => entry.companyId === unit.companyId && entry.industry === unit.industry && !entry.parentUnitId)
    if (lastMonth && siblings.length > 1 && siblings.some((entry) => entry.id === unit.id)) {
      const ranked = siblings
        .map((entry) => ({ unit: entry, month: world.finance.find((month) => month.unitId === entry.id && month.month.getTime() === lastMonth.getTime()) }))
        .flatMap((entry) => (entry.month ? [{ unit: entry.unit, revenue: entry.month.revenue, budget: entry.month.budgetRevenue }] : []))
        .sort((a, b) => b.revenue - a.revenue)
      const own = ranked.find((entry) => entry.unit.id === unit.id)
      const rank = ranked.findIndex((entry) => entry.unit.id === unit.id) + 1
      const company = world.companies.find((entry) => entry.id === unit.companyId)?.name ?? 'the company'
      if (own && ranked.length > 1) {
        const monthName = format(lastMonth, 'MMMM')
        const attained = own.budget > 0 ? own.revenue / own.budget : 0
        answers.push({
          id: 'best-location',
          answer:
            rank === 1
              ? `${unit.name} had the highest sales of the ${ranked.length} ${company} locations in ${monthName}: ${money(own.revenue)}, which is ${formatPercent(attained)} of its target.`
              : `${ranked[0].unit.name} had the highest sales of the ${ranked.length} ${company} locations in ${monthName}. ${unit.name} came ${rank === 2 ? 'second' : rank === 3 ? 'third' : `in place ${rank}`}, with ${money(own.revenue)}, which is ${formatPercent(attained)} of its target.`,
          period: `${format(lastMonth, 'MMMM yyyy')}, the last closed month`,
          sources: [
            { label: `${unit.name}, sales`, value: money(own.revenue) },
            { label: `${unit.name}, target`, value: money(own.budget) },
            { label: 'Place among the locations', value: `${rank} of ${ranked.length}` },
          ],
          completeness: 'From management reporting of the closed month. The figures of the other locations are on the group screens, for those who may open them.',
        })
      }
    }

    if (cube && cube.days > 58) {
      const last = cube.days - 2
      const nameOf = (index: number) => products.get(cube.productIds[index])?.name ?? 'Product'

      /* Top sellers of the last seven days. */
      const week = soldBetween(cube, last - 6, last)
      const top = week.map((qty, index) => ({ index, qty })).filter((entry) => entry.qty > 0).sort((a, b) => b.qty - a.qty).slice(0, 3)
      if (top.length > 0) {
        const weekRevenue = week.reduce((total, qty, index) => total + qty * cube.prices[index], 0)
        answers.push({
          id: 'top-products',
          answer: `${list(top.map((entry) => `${nameOf(entry.index)} (${formatNumber(entry.qty)} sold)`))} sold most. Together they brought in ${formatPercent(top.reduce((total, entry) => total + entry.qty * cube.prices[entry.index], 0) / Math.max(1, weekRevenue))} of the week's sales.`,
          period: `Last 7 days, ${formatDayMonth(dayOfIndex(cube, last - 6))} to ${formatDayMonth(dayOfIndex(cube, last))}`,
          sources: top.map((entry) => ({ label: nameOf(entry.index), value: `${formatNumber(entry.qty)} sold, ${money(entry.qty * cube.prices[entry.index])}` })),
          completeness: imports,
        })
      }

      /* Products that sell less than four weeks ago. */
      const current = soldBetween(cube, last - 27, last)
      const previous = soldBetween(cube, last - 55, last - 28)
      const falling = current
        .map((qty, index) => ({ index, qty, before: previous[index], change: previous[index] > 0 ? (qty - previous[index]) / previous[index] : 0 }))
        .filter((entry) => entry.before >= 40 && entry.change < -0.03)
        .sort((a, b) => a.change - b.change)
        .slice(0, 3)
      answers.push({
        id: 'declining-products',
        answer:
          falling.length > 0
            ? `${list(falling.map((entry) => `${nameOf(entry.index)} (${formatChange(entry.change)})`))} sold less than in the four weeks before. Both periods hold the same weekdays, so the weekly rhythm is not the reason.`
            : 'No product with steady sales fell by more than 3% against the four weeks before.',
        period: `Last 28 days, ${formatDayMonth(dayOfIndex(cube, last - 27))} to ${formatDayMonth(dayOfIndex(cube, last))}, against the 28 days before`,
        sources:
          falling.length > 0
            ? falling.map((entry) => ({ label: nameOf(entry.index), value: `${formatNumber(entry.qty)} sold, was ${formatNumber(entry.before)}` }))
            : [{ label: 'Products compared', value: String(current.filter((_, index) => previous[index] >= 40).length) }],
        completeness: `Only products that sold at least 40 in the earlier period are compared. ${imports}`,
      })

      /* Lowest estimated margin. */
      const margins = cube.productIds
        .flatMap((productId) => {
          const product = products.get(productId)
          if (!product || !(product.recipeId || product.resaleItemId) || product.price <= 0) return []
          const cost = productCost(world, product)
          return [{ product, cost, share: (product.price - cost) / product.price }]
        })
        .sort((a, b) => a.share - b.share)
      if (margins.length > 0) {
        const lowest = margins.slice(0, 3)
        answers.push({
          id: 'lowest-margin',
          answer: `${list(lowest.map((entry) => `${entry.product.name} (${formatPercent(entry.share)})`))} keep the smallest share of their price after ingredients. These are estimates from recipes and current supplier prices.`,
          period: `Prices and costs as of ${formatDate(asOf)}`,
          sources: lowest.map((entry) => ({ label: entry.product.name, value: `price ${formatMoney(entry.product.price)}, cost ${formatMoney(entry.cost)}` })),
          completeness: `${margins.length} of ${cube.productIds.length} products have a recipe or a purchase cost. Labour and packaging are not in the cost.`,
        })
      }
    }

    /* Stock the last counts could not account for. */
    const variances = countVariances(world, unit.id).filter((row) => row.value > 0).slice(0, 3)
    if (variances.length > 0) {
      const worst = variances[0]
      answers.push({
        id: 'stock-variance',
        answer: `${worst.item.name} has the highest variance: ${formatNumber(worst.missing, 1)} ${worst.item.unit} could not be found at the last count${worst.line.usage > 0 ? `, which is ${formatPercent(worst.ofUsage)} of what recipes and sales say was used` : ''}. That is ${formatMoney(worst.value)} at cost.`,
        period: `Stock count of ${formatDate(worst.count.countedAt)}, covering the week before it`,
        sources: variances.map((row) => ({ label: row.item.name, value: `${formatNumber(row.missing, 1)} ${row.item.unit} missing, ${formatMoney(row.value)}` })),
        completeness: 'Expected use comes from recipes and imported sales. An item no recipe draws on has no expected use to compare with.',
      })
    }

    /* What is at or below its reorder point. */
    const low = world.stockItems
      .filter((item) => item.unitId === unit.id && onHandOf(item) <= item.reorderPoint)
      .map((item) => ({ item, onHand: onHandOf(item), cover: item.dailyUsage > 0 ? onHandOf(item) / item.dailyUsage : Infinity }))
      .sort((a, b) => a.cover - b.cover)
    answers.push({
      id: 'reorder',
      answer:
        low.length > 0
          ? `${low.length} ${low.length === 1 ? 'item is' : 'items are'} at or below the reorder point. ${list(low.slice(0, 3).map((entry) => entry.item.name))} ${low.slice(0, 3).length === 1 ? 'has' : 'have'} the least cover; ordering each back up to its par level would last about twelve trading days.`
          : 'Nothing is at or below its reorder point. No order is needed for the next few days.',
      period: `Stock on hand now, ${formatTime(asOf)}; use is the average of the last four weeks`,
      sources:
        low.length > 0
          ? low.slice(0, 4).map((entry) => ({ label: entry.item.name, value: `${formatNumber(entry.onHand, entry.item.unit === 'pcs' ? 0 : 1)} ${entry.item.unit} on hand, par ${formatNumber(entry.item.par, entry.item.unit === 'pcs' ? 0 : 1)}` }))
          : [{ label: 'Items below the reorder point', value: '0' }],
      completeness: 'Based on the stock records since the last count. Deliveries that are on their way are not counted in.',
    })

    /* People who stopped coming. */
    const known = world.people.filter((person) => person.unitId === unit.id)
    const lapsed = lapsedPeople(world, unit.id, asOf)
    if (known.length > 0) {
      const reachable = lapsed.filter((person) => person.consent.email || person.consent.sms).length
      answers.push({
        id: 'lapsed-people',
        answer: `${formatNumber(lapsed.length)} ${people} with two or more visits have not been in for more than 60 days. ${formatNumber(reachable)} of them have agreed to email or SMS, so a win-back campaign can reach them.`,
        period: `As of ${formatDate(asOf)}; the last visit is more than 60 days ago`,
        sources: [
          { label: `Lapsed ${people}`, value: formatNumber(lapsed.length) },
          { label: `Share of all known ${people}`, value: formatPercent(lapsed.length / known.length) },
          { label: 'Reachable by email or SMS', value: formatNumber(reachable) },
        ],
        completeness: `Only ${people} who identify themselves are known: anonymous sales are not in these figures.`,
      })
    }

    /* The latest campaign that went out. */
    const campaign = world.campaigns.filter((entry) => entry.unitId === unit.id && entry.status === 'sent' && entry.sentAt).sort((a, b) => (b.sentAt?.getTime() ?? 0) - (a.sentAt?.getTime() ?? 0))[0]
    if (campaign?.sentAt) {
      answers.push({
        id: 'latest-campaign',
        answer: `"${campaign.name}" went to ${formatNumber(campaign.delivered)} ${people} by ${campaign.channel === 'sms' ? 'SMS' : 'email'}. ${campaign.channel === 'email' ? `${formatPercent(campaign.delivered > 0 ? campaign.opened / campaign.delivered : 0)} opened it and ` : ''}${formatNumber(campaign.converted)} came in afterwards, with an estimated ${money(campaign.revenue)} in sales.`,
        period: `Sent on ${formatDate(campaign.sentAt)}; results up to ${formatDate(asOf)}`,
        sources: [
          { label: 'Delivered', value: formatNumber(campaign.delivered) },
          { label: campaign.channel === 'email' ? 'Opened' : 'Clicked', value: formatNumber(campaign.channel === 'email' ? campaign.opened : campaign.clicked) },
          { label: 'Came in afterwards', value: formatNumber(campaign.converted) },
        ],
        completeness: 'Attributed sales are an estimate: a visit within the campaign window counts, whatever the reason for it.',
      })
    }

    /* Maintenance past its due date. */
    const overdue = overdueWorkOrders(world, unit.id, asOf).sort((a, b) => a.dueAt.getTime() - b.dueAt.getTime())
    answers.push({
      id: 'overdue-maintenance',
      answer:
        overdue.length > 0
          ? `${overdue.length} maintenance work ${overdue.length === 1 ? 'order is' : 'orders are'} past the due date. The oldest is "${overdue[0].title}", due on ${formatDate(overdue[0].dueAt)}.`
          : 'No maintenance work order is overdue.',
      period: `Now, ${formatTime(asOf)}`,
      sources: overdue.length > 0 ? overdue.slice(0, 3).map((order) => ({ label: order.title, value: `due ${formatDayMonth(order.dueAt)}` })) : [{ label: 'Overdue work orders', value: '0' }],
      completeness: 'Work orders are sample data of this unit. Service dates of equipment without an open work order are not included.',
    })

    const restaurant = world.restaurants[unit.id]
    if (restaurant) {
      /* Dishes that cost more to make than four weeks ago. */
      const before = new Date(asOf.getTime() - 28 * 86_400_000)
      const dishes = world.recipes
        .filter((recipe) => recipe.unitId === unit.id && recipe.kind === 'product')
        .map((recipe) => {
          const cost = recipePortionCost(world, recipe)
          const earlier = recipePortionCost(world, recipe, before)
          return { recipe, cost, earlier, change: earlier > 0 ? (cost - earlier) / earlier : 0 }
        })
      const rising = dishes.filter((entry) => entry.change >= 0.02).sort((a, b) => b.change - a.change)
      answers.push({
        id: 'rising-food-cost',
        answer:
          rising.length > 0
            ? `${count(rising.length, 'dish', 'dishes')} cost at least 2% more to make than four weeks ago. ${list(rising.slice(0, 3).map((entry) => `${entry.recipe.name} (${formatChange(entry.change)})`))} rose most.`
            : 'No dish costs noticeably more to make than four weeks ago.',
        period: `Food cost on ${formatDate(asOf)} against ${formatDate(before)}`,
        sources: rising.length > 0 ? rising.slice(0, 4).map((entry) => ({ label: entry.recipe.name, value: `${formatMoney(entry.cost)} a portion, was ${formatMoney(entry.earlier)}` })) : [{ label: 'Dishes compared', value: String(dishes.length) }],
        completeness: `${dishes.length} dishes have a recipe. The cost follows the recipe and the supplier prices of each day; labour is not in it.`,
      })

      /* The supplier whose prices went up most. */
      const changes = recentPriceChanges(world, unit.id, asOf).filter((entry) => entry.change > 0)
      const bySupplier = [...new Set(changes.map((entry) => entry.supplier))]
        .map((supplier) => {
          const own = changes.filter((entry) => entry.supplier === supplier)
          return { supplier, items: own, average: own.reduce((total, entry) => total + entry.change, 0) / own.length }
        })
        .sort((a, b) => b.average - a.average)
      answers.push({
        id: 'supplier-price-rise',
        answer:
          bySupplier.length > 0
            ? `${bySupplier[0].supplier.name} raised prices most: ${formatPercent(bySupplier[0].average)} on average across ${count(bySupplier[0].items.length, 'item')}, ${list(bySupplier[0].items.slice(0, 3).map((entry) => entry.item.name.toLowerCase()))} among them.`
            : 'No supplier has raised a price in the last 14 days.',
        period: `Price lists that changed in the 14 days up to ${formatDate(asOf)}`,
        sources: bySupplier.length > 0 ? bySupplier[0].items.slice(0, 4).map((entry) => ({ label: entry.item.name, value: `${formatMoney(entry.after)} per ${entry.item.unit}, was ${formatMoney(entry.before)}` })) : [{ label: 'Price rises', value: '0' }],
        completeness: 'Only the items this unit buys are compared. A price that fell is not counted against a supplier.',
      })

      /* No-shows by where the booking came from. */
      const past = restaurant.reservations.filter((entry) => entry.at < world.today && entry.status !== 'cancelled')
      const sources = [...new Set(past.map((entry) => entry.source))]
        .map((source) => {
          const own = past.filter((entry) => entry.source === source)
          return { source, total: own.length, missed: own.filter((entry) => entry.status === 'no-show').length }
        })
        .filter((entry) => entry.total >= 20)
        .sort((a, b) => b.missed / b.total - a.missed / a.total)
      if (past.length > 0 && sources.length > 0) {
        const missed = past.filter((entry) => entry.status === 'no-show').length
        answers.push({
          id: 'no-show-by-source',
          answer: `${formatPercent(missed / past.length, 1)} of reservations did not turn up. Bookings taken by ${sources[0].source} miss most often (${formatPercent(sources[0].missed / sources[0].total, 1)}), those by ${sources[sources.length - 1].source} least (${formatPercent(sources[sources.length - 1].missed / sources[sources.length - 1].total, 1)}).`,
          period: `Reservations of the 30 days up to ${formatDate(new Date(world.today.getTime() - 86_400_000))}`,
          sources: sources.map((entry) => ({ label: `Booked by ${entry.source}`, value: `${entry.missed} of ${formatNumber(entry.total)} did not come` })),
          completeness: 'Cancelled reservations are left out. A source with fewer than 20 reservations is not ranked.',
        })
      }

      /* Cold storage that has not been checked in time. */
      const late = temperatureWatch(world, unit.id, asOf).filter((watch) => watch.overdue)
      answers.push({
        id: 'overdue-food-safety',
        answer:
          late.length > 0
            ? `${count(late.length, 'temperature check is', 'temperature checks are')} overdue: ${list(late.map((watch) => `the ${watch.equipment.name.toLowerCase()}${watch.dueAt ? `, due at ${formatTime(watch.dueAt)}` : ''}`))}.`
            : 'Every temperature check is up to date.',
        period: `Now, ${formatTime(asOf)}`,
        sources: late.length > 0 ? late.map((watch) => ({ label: watch.equipment.name, value: watch.last ? `last read ${formatTime(watch.last.at)}, ${watch.last.valueC} °C` : 'no reading on record' })) : [{ label: 'Checks overdue', value: '0' }],
        completeness: 'Readings are the ones recorded here. The cleaning schedule and the checklists are on the Food safety screen.',
      })
    }

    const hotel = world.hotels[unit.id]
    if (hotel) {
      /* The house tonight against last night. */
      const yesterday = new Date(world.today.getTime() - 86_400_000)
      const books = onTheBooks(hotel, world.today)
      const available = roomsAvailable(hotel, world.today)
      const posted = hotelNights(world, unit.id).get(nightKey(yesterday))
      const lastAvailable = roomsAvailable(hotel, yesterday)
      const stillDue = hotel.reservations.filter((entry) => (entry.status === 'booked' || entry.status === 'confirmed') && entry.arrival.getTime() === world.today.getTime()).length
      answers.push({
        id: 'occupancy-tonight',
        answer: `${formatPercent(ratio(books.roomsSold, available))} of the rooms are sold for tonight: ${books.roomsSold} of ${available}, at an average rate of ${formatMoney(ratio(books.roomRevenue, books.roomsSold))}. Last night closed at ${formatPercent(ratio(posted?.roomsSold ?? 0, lastAvailable))}. ${stillDue > 0 ? `${count(stillDue, 'arrival is', 'arrivals are')} still expected today.` : 'Every arrival of today has checked in.'}`,
        period: `Tonight, ${formatDate(world.today)}, as booked at ${formatTime(asOf)}`,
        sources: [
          { label: 'Rooms sold tonight', value: `${books.roomsSold} of ${available}` },
          { label: 'Room revenue on the books', value: money(books.roomRevenue) },
          { label: 'Rooms sold last night', value: `${posted?.roomsSold ?? 0} of ${lastAvailable}` },
        ],
        completeness: 'Tonight counts guests in the house who stay and reservations still expected. A no-show or a walk-in changes it. Rooms out of order are not counted as available.',
      })

      /* Amenities used above the room standard. */
      const consumption = roomConsumption(world, unit.id)
      const above = consumption.filter(isAboveStandard).sort((a, b) => b.variance - a.variance)
      const nameOf = (itemKey: string) => world.stockItems.find((item) => item.unitId === unit.id && item.key === itemKey)?.name ?? itemKey
      answers.push({
        id: 'consumption-above-standard',
        answer:
          above.length > 0
            ? `${nameOf(above[0].itemKey)} on floor ${above[0].floor} is ${formatPercent(above[0].variance)} above the room standard: ${formatNumber(above[0].actual)} used where the standard allows ${formatNumber(above[0].expected)}.${above.length > 1 ? ` ${count(above.length - 1, 'other item is', 'other items are')} also above standard.` : ' Every other floor and item is within 10% of the standard.'}`
            : 'Every floor is within 10% of the room standard on every item.',
        period: 'Cleans recorded by housekeeping over the last 30 days',
        sources: above.length > 0 ? above.slice(0, 4).map((row) => ({ label: `${nameOf(row.itemKey)}, floor ${row.floor}`, value: `${formatNumber(row.actual)} used, standard ${formatNumber(row.expected)}` })) : [{ label: 'Floor and item pairs compared', value: String(consumption.length) }],
        completeness: 'Only cleans with consumables recorded are compared. An item is flagged from 10% above standard, once the standard allows at least 50 of it.',
      })

      /* Rooms that cannot be sold. */
      const out = hotel.rooms.filter((room) => room.status === 'out-of-order')
      answers.push({
        id: 'rooms-out-of-order',
        answer:
          out.length > 0
            ? `${count(out.length, 'room is', 'rooms are')} out of order: ${list(out.map((room) => `room ${room.number}${room.outOfOrder ? `, since ${formatDayMonth(room.outOfOrder.since)} (${room.outOfOrder.reason.toLowerCase()})` : ''}`))}.`
            : 'No room is out of order.',
        period: `Now, ${formatTime(asOf)}`,
        sources: out.length > 0 ? out.map((room) => ({ label: `Room ${room.number}`, value: room.outOfOrder ? `since ${formatDate(room.outOfOrder.since)}` : 'out of order' })) : [{ label: 'Rooms out of order', value: '0' }],
        completeness: 'Room status as housekeeping and the front desk keep it here.',
      })

      /* Where the room revenue of the last four weeks was booked. */
      const from = new Date(world.today.getTime() - 28 * 86_400_000)
      const stays = hotel.reservations.filter((entry) => (entry.status === 'in-house' || entry.status === 'checked-out') && entry.arrival >= from && entry.arrival < world.today)
      const worth = (entry: (typeof stays)[number]) => entry.rate * Math.round((entry.departure.getTime() - entry.arrival.getTime()) / 86_400_000)
      const total = stays.reduce((sum, entry) => sum + worth(entry), 0)
      const channels = hotel.channels.map((channel) => ({ channel, revenue: stays.filter((entry) => entry.channel === channel).reduce((sum, entry) => sum + worth(entry), 0) })).sort((a, b) => b.revenue - a.revenue)
      if (total > 0 && channels.length > 0) {
        answers.push({
          id: 'channel-revenue',
          answer: `${channels[0].channel} brought the most room revenue: ${money(channels[0].revenue)}, ${formatPercent(channels[0].revenue / total)} of the total.${channels[1] ? ` ${channels[1].channel} follows with ${formatPercent(channels[1].revenue / total)}.` : ''}`,
          period: `Stays that arrived from ${formatDate(from)} to ${formatDate(yesterday)}`,
          sources: channels.slice(0, 4).map((entry) => ({ label: entry.channel, value: money(entry.revenue) })),
          completeness: 'Room revenue at the booked rate, net of VAT. Commission paid to a channel is not taken off: the sample data does not hold it.',
        })
      }
    }

    const club = world.nightclubs[unit.id]
    if (club) answers.push(...clubAnswers(world, club, asOf))

    return answers
  })
}
