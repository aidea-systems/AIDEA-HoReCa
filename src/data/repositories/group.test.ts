import { afterAll, beforeEach, describe, expect, it } from 'vitest'

import { configureDemoStore, resetWorld } from '../store'
import { getGroupPerformance, getOrganizationDetail, listExceptions, listGroupAssistantAnswers, listIntegrations, listUsers } from './index'

/** The spec's example moment: Saturday 19 December 2026, 21:00. */
const NOW = new Date(2026, 11, 19, 21, 0)

configureDemoStore({ clock: () => NOW, latency: [0, 0] })
beforeEach(() => resetWorld())
afterAll(() => configureDemoStore({ latency: [150, 400] }))

const share = (part: number, whole: number) => part / whole

describe('the group layer (spec 8.2)', () => {
  it('covers four companies and nine units, outlets after the unit they live in', async () => {
    const performance = await getGroupPerformance()
    expect(performance.companies.map((company) => company.name)).toEqual(['Navela Hotels d.o.o.', 'Mlin Coffee d.o.o.', 'Sol i Dim d.o.o.', 'Orbita Events d.o.o.'])
    expect(performance.units.map((unit) => unit.unitId)).toEqual(['hotel-navela', 'navela-terrace', 'lobby-bar', 'mlin-centar', 'mlin-jarun', 'mlin-maksimir', 'sol', 'dim', 'klub-orbita'])
    expect(performance.companies.flatMap((company) => company.unitIds)).toHaveLength(9)
  })

  it('compares the last 28 completed days with the 28 before', async () => {
    const { period } = await getGroupPerformance()
    expect(period.days).toBe(28)
    expect(period.to).toEqual(new Date(2026, 11, 18))
    expect(period.from).toEqual(new Date(2026, 10, 21))
    expect(period.previousTo).toEqual(new Date(2026, 10, 20))
    expect(period.previousFrom).toEqual(new Date(2026, 9, 24))
  })

  it('every unit has believable common measures', async () => {
    const { units } = await getGroupPerformance()
    for (const unit of units) {
      const { current, previous } = unit
      expect(current.revenue, `${unit.name} revenue`).toBeGreaterThan(10_000)
      expect(previous.revenue, `${unit.name} previous revenue`).toBeGreaterThan(10_000)
      // Targets come from the same history as the revenue, so nobody is wildly off.
      expect(share(current.revenue, current.target), `${unit.name} against target`).toBeGreaterThan(0.75)
      expect(share(current.revenue, current.target), `${unit.name} against target`).toBeLessThan(1.3)
      expect(Math.abs(share(current.revenue - previous.revenue, previous.revenue)), `${unit.name} change`).toBeLessThan(0.35)
      expect(share(current.costOfGoods, current.revenue), `${unit.name} cost of goods`).toBeGreaterThan(0.05)
      expect(share(current.costOfGoods, current.revenue), `${unit.name} cost of goods`).toBeLessThan(0.45)
      expect(share(current.labour, current.revenue), `${unit.name} labour`).toBeGreaterThan(0.1)
      expect(share(current.labour, current.revenue), `${unit.name} labour`).toBeLessThan(0.4)
      expect(current.contribution).toBeCloseTo(current.revenue - current.costOfGoods - current.labour, 6)
      expect(unit.utilization.value, `${unit.name} utilization`).not.toBeNull()
      expect(unit.utilization.value ?? 0, `${unit.name} utilization`).toBeGreaterThan(0.08)
      expect(unit.utilization.value ?? 0, `${unit.name} utilization`).toBeLessThanOrEqual(1)
      expect(unit.rating.count, `${unit.name} ratings`).toBeGreaterThan(10)
      expect(unit.rating.average ?? 0).toBeGreaterThanOrEqual(1)
      expect(unit.rating.average ?? 0).toBeLessThanOrEqual(5)
      expect(unit.import, `${unit.name} import`).toBeDefined()
    }
  })

  it('utilization is labelled per industry, and a cafe is an estimate', async () => {
    const { units } = await getGroupPerformance()
    const of = (unitId: string) => units.find((unit) => unit.unitId === unitId)?.utilization
    expect(of('hotel-navela')).toMatchObject({ kind: 'occupancy', estimate: false })
    expect(of('sol')).toMatchObject({ kind: 'seats', estimate: false })
    expect(of('mlin-centar')).toMatchObject({ kind: 'seats', estimate: true })
    expect(of('klub-orbita')).toMatchObject({ kind: 'capacity', estimate: false })
    // The hotel is generated at about 70% occupancy (spec 7.3).
    expect(of('hotel-navela')?.value ?? 0).toBeGreaterThan(0.55)
    expect(of('hotel-navela')?.value ?? 0).toBeLessThan(0.85)
  })

  it('the group and each company are the sum of their units', async () => {
    const performance = await getGroupPerformance()
    const sum = (unitIds: string[]) => performance.units.filter((unit) => unitIds.includes(unit.unitId)).reduce((total, unit) => total + unit.current.revenue, 0)
    expect(performance.group.current.revenue).toBeCloseTo(sum(performance.units.map((unit) => unit.unitId)), 4)
    for (const company of performance.companies) expect(company.current.revenue).toBeCloseTo(sum(company.unitIds), 4)
  })

  it("Mlin Maksimir's failed import shows on its figures, and only there (spec 7.4)", async () => {
    const { units } = await getGroupPerformance()
    expect(units.filter((unit) => unit.import?.failed).map((unit) => unit.unitId)).toEqual(['mlin-maksimir'])
    const maksimir = units.find((unit) => unit.unitId === 'mlin-maksimir')?.import
    expect(maksimir?.source).toBe('POS import')
    expect(maksimir?.connectorId).toBe('int-pos-mlin-maksimir')
    expect(Math.round((NOW.getTime() - (maksimir?.failedSince?.getTime() ?? 0)) / 3_600_000)).toBe(3)
    expect(units.find((unit) => unit.unitId === 'hotel-navela')?.import?.source).toBe('PMS import')
  })

  it("Sol's rising food cost shows against Dim's (spec 7.4)", async () => {
    const { units } = await getGroupPerformance()
    const cost = (unitId: string) => {
      const unit = units.find((entry) => entry.unitId === unitId)
      return unit ? share(unit.current.costOfGoods, unit.current.revenue) : 0
    }
    expect(cost('sol')).toBeGreaterThan(cost('dim'))
  })
})

describe('the assistant in the group layer (spec 5.5)', () => {
  it('offers scripted answers whose figures come from the same data as the screens', async () => {
    const answers = await listGroupAssistantAnswers()
    const performance = await getGroupPerformance()
    expect(answers.map((answer) => answer.id)).toEqual(['group-target', 'group-attention', 'group-labour', 'group-improved', 'group-margin', 'group-rating'])
    for (const answer of answers) {
      expect(answer.question.endsWith('?')).toBe(true)
      expect(answer.answer.length).toBeGreaterThan(20)
      expect(answer.sources.length).toBeGreaterThanOrEqual(2)
      expect(answer.period).not.toBe('')
      expect(answer.completeness).not.toBe('')
    }

    const behind = performance.units.reduce((worst, unit) => (unit.current.revenue / unit.current.target < worst.current.revenue / worst.current.target ? unit : worst))
    expect(answers[0].answer).toContain(behind.name)
    expect(answers[0].reportPath).toBe('compare')

    const exceptions = await listExceptions()
    expect(answers[1].answer).toContain(`${exceptions.length} exceptions are open`)
    expect(answers[1].answer).toContain('POS import failed (Mlin Maksimir)')
    expect(answers[1].category).toBe('operational')
  })

  it('has four questions for a reader who sees financial data only', async () => {
    const answers = await listGroupAssistantAnswers()
    expect(answers.filter((answer) => answer.category === 'financial' && answer.reportPath !== 'exceptions')).toHaveLength(4)
  })
})

describe('administration (spec 8.8)', () => {
  it('the organization: every unit with industry, address, business day and departments', async () => {
    const detail = await getOrganizationDetail()
    expect(detail.group.name).toBe('Navela Group')
    expect(detail.companies).toHaveLength(4)
    expect(detail.units).toHaveLength(9)
    for (const unit of detail.units) {
      expect(unit.address, unit.name).not.toBe('')
      expect(unit.departments.length, unit.name).toBeGreaterThan(0)
      expect(unit.employees, unit.name).toBeGreaterThan(0)
      expect(unit.departments.reduce((total, department) => total + department.employees, 0), unit.name).toBe(unit.employees)
    }
    const club = detail.units.find((unit) => unit.id === 'klub-orbita')
    expect(club?.businessDay).toEqual({ startHour: 18, endHour: 6 })
    expect(club?.facts).toEqual(['Capacity 900', '3 bars, 24 VIP tables', 'Events Thursday to Saturday'])
    expect(detail.units.find((unit) => unit.id === 'hotel-navela')?.facts[0]).toBe('86 rooms on 4 floors')
    expect(detail.units.find((unit) => unit.id === 'sol')?.facts[0]).toBe('70 seats at 22 tables')
    expect(detail.units.filter((unit) => unit.kind === 'outlet').map((unit) => [unit.name, unit.parentUnitId])).toEqual([['Navela Terrace', 'hotel-navela'], ['Lobby Bar', 'hotel-navela']])
  })

  it('users carry their grants as role at place', async () => {
    const users = await listUsers()
    expect(users).toHaveLength(11)
    expect(users.find((user) => user.id === 'restaurant-manager')?.grants).toEqual([{ roleId: 'unit-manager', at: 'sol' }, { roleId: 'employee', at: 'dim' }])
    expect(users.filter((user) => user.external).map((user) => user.persona)).toEqual(['Promoter'])
  })

  it('integrations: every connector kind, the failed POS import first', async () => {
    const connectors = await listIntegrations()
    expect(new Set(connectors.map((connector) => connector.kind))).toEqual(new Set(['pos', 'pms', 'ticketing', 'access-control', 'accounting', 'messaging']))
    const [first, second] = connectors
    expect(first).toMatchObject({ id: 'int-pos-mlin-maksimir', status: 'failed', scope: { kind: 'unit', name: 'Mlin Maksimir' } })
    expect(first.issue).toContain('The POS did not answer')
    expect(first.runs[0].status).toBe('failed')
    expect(first.runs[0].at.getTime()).toBeGreaterThan(first.lastSuccessAt.getTime())
    expect(second.status).toBe('attention')
    expect(second.issue).toContain('14% of accounts are not mapped yet')
    expect(connectors.filter((connector) => connector.status === 'failed')).toHaveLength(1)
    expect(connectors.find((connector) => connector.kind === 'messaging')?.scope.kind).toBe('group')
    for (const connector of connectors) {
      expect(connector.mapping).toBeGreaterThan(0.8)
      expect(connector.mapping).toBeLessThanOrEqual(1)
      expect(connector.runs.length).toBeGreaterThan(0)
    }
  })
})
