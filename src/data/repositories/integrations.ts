import { failedSince } from '../domain/analysis'
import type { Integration } from '../types/shared'
import type { DemoWorld } from '../types/world'
import { read } from './runtime'

export type ConnectorKindView = 'pos' | 'pms' | 'ticketing' | 'access-control' | 'accounting' | 'messaging'
export type ConnectorStatusView = 'connected' | 'failed' | 'attention'

export interface IntegrationRunView {
  at: Date
  status: 'ok' | 'failed'
  records: number
  rejected: number
  message?: string
}

/** One connector, as Administration shows it (spec 8.8). Sample status only: nothing is connected. */
export interface IntegrationView {
  id: string
  kind: ConnectorKindView
  name: string
  /** The connector's product name. Invented. */
  provider: string
  /** What it serves: one unit, one company, or the whole group. */
  scope: { kind: 'unit' | 'company' | 'group'; id: string; name: string }
  companyId?: string
  status: ConnectorStatusView
  /** The last run that worked. */
  lastSuccessAt: Date
  /** Set while it is failing: when it first failed. */
  failedSince?: Date
  /** One sentence on what is wrong, when something is. */
  issue?: string
  recordsImported: number
  recordsRejected: number
  /** Share of external products, rooms or accounts mapped, 0 to 1. */
  mapping: number
  /** Newest first. */
  runs: IntegrationRunView[]
}

const RANK: Record<ConnectorStatusView, number> = { failed: 0, attention: 1, connected: 2 }
const KIND_ORDER: ConnectorKindView[] = ['pos', 'pms', 'ticketing', 'access-control', 'accounting', 'messaging']
const UNMAPPED = { pos: 'products', pms: 'room types', ticketing: 'ticket tiers', 'access-control': 'doors', accounting: 'accounts', messaging: 'senders' } as const

function toView(world: DemoWorld, integration: Integration): IntegrationView {
  const unit = integration.unitId ? world.units.find((entry) => entry.id === integration.unitId) : undefined
  const company = integration.companyId ? world.companies.find((entry) => entry.id === integration.companyId) : undefined
  const runs = [...integration.runs].sort((a, b) => b.at.getTime() - a.at.getTime())
  const scope: IntegrationView['scope'] = unit
    ? { kind: 'unit', id: unit.id, name: unit.name }
    : company
      ? { kind: 'company', id: company.id, name: company.name }
      : { kind: 'group', id: world.group.id, name: world.group.name }
  let issue: string | undefined
  if (integration.status === 'failed') issue = runs.find((run) => run.status === 'failed')?.message ?? 'The last import did not complete.'
  else if (integration.status === 'attention') issue = `${Math.round((1 - integration.mapping) * 100)}% of ${UNMAPPED[integration.kind]} are not mapped yet. Unmapped lines are imported but cannot be reported by category.`
  return {
    id: integration.id,
    kind: integration.kind,
    name: integration.name,
    provider: integration.provider,
    scope,
    companyId: integration.companyId ?? unit?.companyId,
    status: integration.status,
    lastSuccessAt: integration.lastSuccessAt,
    failedSince: failedSince(integration),
    issue,
    recordsImported: integration.recordsImported,
    recordsRejected: integration.recordsRejected,
    mapping: integration.mapping,
    runs: runs.map((run) => ({ ...run })),
  }
}

/** Every connector of the sample organization: what needs attention first, then by kind. */
export function listIntegrations(): Promise<IntegrationView[]> {
  return read((world) =>
    world.integrations
      .map((integration) => toView(world, integration))
      .sort((a, b) => RANK[a.status] - RANK[b.status] || KIND_ORDER.indexOf(a.kind) - KIND_ORDER.indexOf(b.kind)),
  )
}
