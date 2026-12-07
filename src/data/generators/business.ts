import { addMonths, endOfMonth, startOfMonth } from 'date-fns'

import { dayOfIndex, dayTotals } from '../domain/sales'
import type { SeedUnit } from '../types/organization'
import { COST_CATEGORIES, type CostCategory, type FinanceMonth, type Integration, type IntegrationRun } from '../types/shared'
import { minutesBefore, round, seasonOf, SEASON, type Gen } from './gen'
import { PLANTED } from './planted'
import type { Rng } from './rng'

/* ------------------------------------------------------------------ */
/* Integrations (spec 8.8). Connector names are invented.                */
/* ------------------------------------------------------------------ */

function runs(rng: Rng, last: Date, everyMinutes: number, records: [number, number], failedSince?: Date, message?: string): IntegrationRun[] {
  const list: IntegrationRun[] = []
  for (let index = 0; index < 10; index++) {
    const at = minutesBefore(last, index * everyMinutes)
    const failed = failedSince !== undefined && at >= failedSince
    list.push({ at, status: failed ? 'failed' : 'ok', records: failed ? 0 : rng.int(records[0], records[1]), rejected: failed ? 0 : rng.chance(0.15) ? rng.int(1, 3) : 0, message: failed ? message : undefined })
  }
  return list
}

export function generateIntegrations(gen: Gen): void {
  const { anchor } = gen
  const push = (integration: Omit<Integration, 'recordsImported' | 'recordsRejected'> & { imported: number }) => {
    const { imported, ...rest } = integration
    gen.world.integrations.push({ ...rest, recordsImported: imported, recordsRejected: Math.round(imported * 0.0015) })
  }

  for (const unit of gen.world.units) {
    const rng = gen.rng.fork(`integrations/${unit.id}`)
    const cube = gen.world.sales[unit.id]
    if (cube) {
      let transactions = 0
      for (const count of cube.transactions) transactions += count
      const failed = unit.id === PLANTED.posFailure.unitId
      // The connection failed three hours ago and every retry since has failed too (spec 7.4).
      const failedAt = minutesBefore(anchor, PLANTED.posFailure.hoursAgo * 60)
      push({
        id: `int-pos-${unit.id}`,
        kind: 'pos',
        name: 'POS sales import',
        provider: 'TillBridge',
        unitId: unit.id,
        companyId: unit.companyId,
        status: failed ? 'failed' : 'connected',
        lastSuccessAt: cube.importedThrough,
        imported: transactions,
        mapping: failed ? 0.97 : round(rng.float(0.97, 1), 2),
        runs: failed
          ? [
              // Retried every 30 minutes since; the imports before the failure ran every 15.
              ...runs(rng, minutesBefore(anchor, 30), 30, [0, 0], failedAt, 'The POS did not answer: connection refused. The import retries every 30 minutes.').filter((run) => run.status === 'failed'),
              ...runs(rng, cube.importedThrough, 15, [10, 90]).slice(0, 4),
            ]
          : runs(rng, cube.importedThrough, 15, [10, 90]),
      })
    }
    if (unit.hotel) {
      const last = minutesBefore(anchor, rng.int(3, 9))
      push({ id: `int-pms-${unit.id}`, kind: 'pms', name: 'Property management system', provider: 'StayLedger', unitId: unit.id, companyId: unit.companyId, status: 'connected', lastSuccessAt: last, imported: gen.world.hotels[unit.id]?.reservations.length ?? 0, mapping: 1, runs: runs(rng, last, 10, [2, 14]) })
    }
    if (unit.nightclub) {
      const ticketing = minutesBefore(anchor, rng.int(3, 9))
      const door = minutesBefore(anchor, rng.int(1, 4))
      const sold = (gen.world.nightclubs[unit.id]?.ticketing ?? []).reduce((total, entry) => total + entry.sales.reduce((sum, sale) => sum + sale.qty, 0), 0)
      push({ id: `int-ticketing-${unit.id}`, kind: 'ticketing', name: 'Ticket sales and scans', provider: 'GateTix', unitId: unit.id, companyId: unit.companyId, status: 'connected', lastSuccessAt: ticketing, imported: sold, mapping: 1, runs: runs(rng, ticketing, 10, [0, 40]) })
      push({ id: `int-access-${unit.id}`, kind: 'access-control', name: 'Door counters', provider: 'DoorCount', unitId: unit.id, companyId: unit.companyId, status: 'connected', lastSuccessAt: door, imported: Math.round(sold * 1.4), mapping: 1, runs: runs(rng, door, 5, [0, 60]) })
    }
  }

  for (const company of gen.world.companies) {
    const rng = gen.rng.fork(`integrations/${company.id}`)
    const last = minutesBefore(anchor, rng.int(40, 600))
    // One connector that needs attention without being broken: accounts still to be mapped.
    const attention = company.id === 'orbita-events'
    push({ id: `int-accounting-${company.id}`, kind: 'accounting', name: 'Accounting export', provider: 'Konto Sync', companyId: company.id, status: attention ? 'attention' : 'connected', lastSuccessAt: last, imported: rng.int(900, 4200), mapping: attention ? 0.86 : round(rng.float(0.96, 1), 2), runs: runs(rng, last, 24 * 60, [20, 180]) })
  }

  const rng = gen.rng.fork('integrations/group')
  const last = minutesBefore(anchor, rng.int(5, 50))
  push({ id: 'int-messaging', kind: 'messaging', name: 'Email and SMS', provider: 'PostaLink', status: 'connected', lastSuccessAt: last, imported: gen.world.campaigns.reduce((total, campaign) => total + campaign.delivered, 0), mapping: 1, runs: runs(rng, last, 60, [0, 400]) })
}

/* ------------------------------------------------------------------ */
/* Finance: management reporting by month (spec 8.3)                    */
/* ------------------------------------------------------------------ */

/** Costs as a share of revenue, by industry. Illustrative. */
const COST_SHARE: Record<SeedUnit['industry'], Record<CostCategory, number>> = {
  hotel: { 'Cost of goods': 0.09, Labour: 0.27, 'Rent and premises': 0.04, Utilities: 0.065, Marketing: 0.03, Maintenance: 0.045, Other: 0.06 },
  cafe: { 'Cost of goods': 0.3, Labour: 0.28, 'Rent and premises': 0.09, Utilities: 0.035, Marketing: 0.015, Maintenance: 0.015, Other: 0.03 },
  restaurant: { 'Cost of goods': 0.32, Labour: 0.31, 'Rent and premises': 0.07, Utilities: 0.04, Marketing: 0.02, Maintenance: 0.02, Other: 0.03 },
  nightclub: { 'Cost of goods': 0.22, Labour: 0.18, 'Rent and premises': 0.08, Utilities: 0.05, Marketing: 0.06, Maintenance: 0.03, Other: 0.05 },
}

/** Revenue by calendar day, from what the unit actually recorded: sales, or room nights and guest bills. */
function recordedDays(gen: Gen, unit: SeedUnit): Map<number, number> {
  const days = new Map<number, number>()
  const add = (date: Date, amount: number) => {
    const key = new Date(date.getFullYear(), date.getMonth(), date.getDate()).getTime()
    days.set(key, (days.get(key) ?? 0) + amount)
  }
  const cube = gen.world.sales[unit.id]
  if (cube) for (let day = 0; day < cube.days; day++) add(dayOfIndex(cube, day), dayTotals(cube, day).revenue)
  const hotel = gen.world.hotels[unit.id]
  if (hotel) {
    for (const night of hotel.history) add(night.date, night.roomRevenue * 1.12)
    for (const line of hotel.folioLines) if (line.department !== 'Tourist tax') add(line.date, line.amount)
  }
  return days
}

export function generateFinance(gen: Gen): void {
  const { today } = gen
  for (const unit of gen.world.units) {
    const rng = gen.rng.fork(`finance/${unit.id}`)
    const days = recordedDays(gen, unit)
    const shares = COST_SHARE[unit.industry]
    // Records start on the first day with revenue: the club's sales begin with its first recorded
    // event, later than the sales history of the other units.
    let firstRecorded = Infinity
    for (const [time, amount] of days) if (amount > 0 && time < firstRecorded) firstRecorded = time
    // An ordinary day, with the season taken out, to fill the months before the records start.
    let total = 0
    let weight = 0
    for (const [time, amount] of days) {
      if (time < firstRecorded || time >= today.getTime()) continue
      total += amount
      weight += seasonOf(unit, new Date(time))
    }
    const ordinaryDay = weight > 0 ? total / weight : 0

    for (let back = 12; back >= 0; back--) {
      const month = startOfMonth(addMonths(today, -back))
      const end = endOfMonth(month)
      const length = end.getDate()
      const season = unit.seasonal ? SEASON[month.getMonth()] : 1
      const expected = ordinaryDay * season * length * (1 - 0.004 * back)
      const open = back === 0

      let revenue: number
      if (month.getTime() >= firstRecorded || open) {
        revenue = 0
        for (const [time, amount] of days) if (time >= month.getTime() && time <= end.getTime()) revenue += amount
      } else {
        revenue = expected * rng.float(0.94, 1.06)
      }
      const budgetRevenue = Math.round((expected * rng.float(0.98, 1.06)) / 100) * 100

      const costs = {} as Record<CostCategory, number>
      const budgetCosts = {} as Record<CostCategory, number>
      for (const category of COST_CATEGORIES) {
        let share = shares[category]
        // Sol's food cost has been creeping up, and the beef price rise pushes it further (spec 7.4).
        if (unit.id === PLANTED.beef.unitId && category === 'Cost of goods') share += back === 0 ? 0.028 : back === 1 ? 0.012 : back === 2 ? 0.005 : 0
        const fixed = category === 'Rent and premises'
        costs[category] = Math.round((fixed ? expected * (open ? today.getDate() / length : 1) : revenue) * share * rng.float(0.96, 1.05))
        budgetCosts[category] = Math.round(budgetRevenue * shares[category])
      }
      gen.world.finance.push({ unitId: unit.id, month, revenue: Math.round(revenue), budgetRevenue, costs, budgetCosts, closed: !open } satisfies FinanceMonth)
      if (open) gen.world.monthlyTargets[unit.id] = budgetRevenue
    }
  }
}
