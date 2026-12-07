import { useQuery } from '@tanstack/react-query'
import { Calculator, DoorOpen, Hotel, Mail, Plug, ShoppingCart, Ticket, type LucideIcon } from 'lucide-react'
import { useState } from 'react'
import { useSearchParams } from 'react-router'

import { ADMIN_SCREEN_LABELS } from '@/core/access'
import { useOrg } from '@/core/context'
import { demoNow, formatDateTime, formatNumber, formatPercent } from '@/core/format'
import { EmptyState, ErrorState, FreshnessChip, LoadingRegion, PageHeader, RecordDrawer, Skeleton, StatusChip, SummaryFacts, type Tone } from '@/design/patterns'
import { Button } from '@/design/ui/button'
import { Progress } from '@/design/ui/progress'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/design/ui/select'
import { listIntegrations, type ConnectorKindView, type ConnectorStatusView, type IntegrationView } from '@/data/repositories'

/** `staleAfter`: minutes without a sync before the chip turns amber. Tills sync every few minutes, accounting once a day. */
const KIND: Record<ConnectorKindView, { label: string; icon: LucideIcon; staleAfter: number }> = {
  pos: { label: 'POS', icon: ShoppingCart, staleAfter: 60 },
  pms: { label: 'PMS', icon: Hotel, staleAfter: 60 },
  ticketing: { label: 'Ticketing', icon: Ticket, staleAfter: 60 },
  'access-control': { label: 'Access control', icon: DoorOpen, staleAfter: 60 },
  accounting: { label: 'Accounting', icon: Calculator, staleAfter: 26 * 60 },
  messaging: { label: 'Email and SMS', icon: Mail, staleAfter: 3 * 60 },
}

const STATUS: Record<ConnectorStatusView, { label: string; tone: Tone }> = {
  failed: { label: 'Failed', tone: 'bad' },
  attention: { label: 'Needs attention', tone: 'warn' },
  connected: { label: 'Connected', tone: 'good' },
}
const STATUS_ORDER: ConnectorStatusView[] = ['failed', 'attention', 'connected']
const ALL = '__all'

/** The last sync of a connector: when it last worked, or since when it has been failing. */
function SyncChip({ connector }: { connector: IntegrationView }) {
  const failed = connector.status === 'failed'
  return (
    <FreshnessChip
      source="Last sync"
      updatedAt={failed ? (connector.failedSince ?? connector.lastSuccessAt) : connector.lastSuccessAt}
      now={demoNow()}
      status={failed ? 'error' : undefined}
      staleAfterMinutes={KIND[connector.kind].staleAfter}
    />
  )
}

/**
 * Integrations (spec 8.8): one card per connector with its status, last sync,
 * records imported and rejected, and mapping completeness. What needs attention
 * comes first. Sample status only: nothing is connected, so there is nothing to retry.
 */
export function Integrations() {
  const org = useOrg()
  const query = useQuery({ queryKey: ['integrations'], queryFn: listIntegrations })
  const [status, setStatus] = useState(ALL)
  // The open connector is kept in the address, so an exception can link straight to it.
  const [params, setParams] = useSearchParams()
  const selectedId = params.get('connector')
  const select = (id: string | null) => setParams(id ? { connector: id } : {}, { replace: true })

  const connectors = query.data ?? []
  const visible = connectors.filter((connector) => status === ALL || connector.status === status)
  const selected = connectors.find((connector) => connector.id === selectedId)
  const countOf = (value: ConnectorStatusView) => connectors.filter((connector) => connector.status === value).length

  return (
    <div data-slot="integrations" className="space-y-6">
      <PageHeader
        title={ADMIN_SCREEN_LABELS.integrations}
        context={query.data ? `${org.root.name} · ${connectors.length} connectors` : `${org.root.name} · Administration`}
        meta={
          query.data && connectors.length > 0 ? (
            <span className="flex flex-wrap items-center gap-1.5">
              {STATUS_ORDER.map((value) => (countOf(value) > 0 ? <StatusChip key={value} label={`${countOf(value)} ${STATUS[value].label.toLowerCase()}`} tone={STATUS[value].tone} /> : null))}
            </span>
          ) : undefined
        }
      />

      {query.isPending ? (
        <LoadingRegion label="Loading connectors" className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {Array.from({ length: 6 }, (_, index) => (
            <div key={index} className="space-y-3 rounded-lg border border-border bg-surface p-4">
              <Skeleton className="h-5 w-40" />
              <Skeleton className="h-3.5 w-28" />
              <Skeleton className="h-6 w-36 rounded-md" />
              <Skeleton className="h-1.5 w-full" />
            </div>
          ))}
        </LoadingRegion>
      ) : query.isError ? (
        <div className="rounded-lg border border-border bg-surface">
          <ErrorState title="The connectors could not be loaded" message="Nothing was lost. Try again to read the sample data." onRetry={() => void query.refetch()} />
        </div>
      ) : connectors.length === 0 ? (
        <div className="rounded-lg border border-border bg-surface">
          <EmptyState icon={Plug} title="No connectors yet" description="POS, PMS, ticketing, access control, accounting and messaging connectors appear here once they are set up." />
        </div>
      ) : (
        <>
          <Select value={status} onValueChange={setStatus}>
            <SelectTrigger aria-label="Status" className="min-w-44">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value={ALL}>Status: all</SelectItem>
              {STATUS_ORDER.map((value) => (
                <SelectItem key={value} value={value}>
                  {STATUS[value].label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>

          {visible.length === 0 ? (
            <div className="rounded-lg border border-border bg-surface">
              <EmptyState
                icon={Plug}
                title="No connectors with this status"
                action={
                  <Button variant="outline" onClick={() => setStatus(ALL)}>
                    Show all connectors
                  </Button>
                }
              />
            </div>
          ) : (
            <ul aria-label="Connectors" className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3">
              {visible.map((connector) => {
                const kind = KIND[connector.kind]
                return (
                  <li key={connector.id}>
                    <article
                      data-slot="connector-card"
                      data-connector={connector.id}
                      data-kind={connector.kind}
                      data-status={connector.status}
                      className="relative flex h-full flex-col gap-3 rounded-lg border border-border bg-surface p-4 transition-colors focus-within:border-border-strong hover:border-border-strong"
                    >
                      <header className="flex items-start gap-3">
                        <span className="flex size-8 shrink-0 items-center justify-center rounded-md bg-surface-muted text-muted-foreground">
                          <kind.icon className="size-4" aria-hidden />
                        </span>
                        <h2 className="min-w-0 flex-1 text-base leading-tight font-semibold text-foreground">
                          {/* The button covers the card: the whole card opens the connector. */}
                          <button type="button" onClick={() => select(connector.id)} className="block w-full rounded-sm text-left after:absolute after:inset-0 after:rounded-lg">
                            {connector.scope.name} · {kind.label}
                            <span className="sr-only">: </span>
                            <span className="mt-0.5 block text-sm font-normal text-muted-foreground">
                              {connector.name} · {connector.provider}
                            </span>
                          </button>
                        </h2>
                      </header>

                      <div className="flex flex-wrap items-center gap-1.5">
                        <StatusChip label={STATUS[connector.status].label} tone={STATUS[connector.status].tone} />
                        <SyncChip connector={connector} />
                      </div>

                      <dl className="grid grid-cols-2 gap-3">
                        <div>
                          <dt className="text-xs text-muted-foreground">Records imported</dt>
                          <dd className="text-base text-foreground">{formatNumber(connector.recordsImported)}</dd>
                        </div>
                        <div>
                          <dt className="text-xs text-muted-foreground">Rejected</dt>
                          <dd className="text-base text-foreground">{formatNumber(connector.recordsRejected)}</dd>
                        </div>
                      </dl>

                      <div className="mt-auto space-y-1">
                        <div className="flex items-center justify-between text-xs text-muted-foreground">
                          <span>Mapping completeness</span>
                          <span className="text-foreground">{formatPercent(connector.mapping)}</span>
                        </div>
                        <Progress value={Math.round(connector.mapping * 100)} aria-label={`${connector.scope.name} ${kind.label}: mapping completeness`} className="h-1.5 bg-surface-muted" />
                      </div>

                      {connector.issue ? <p className="text-sm text-foreground">{connector.issue}</p> : null}
                    </article>
                  </li>
                )
              })}
            </ul>
          )}
        </>
      )}

      <RecordDrawer
        open={selectedId !== null}
        onOpenChange={(open) => {
          if (!open) select(null)
        }}
        status={query.isPending ? 'loading' : query.isError ? 'error' : selected ? 'ready' : 'empty'}
        error={{ onRetry: () => void query.refetch() }}
        empty={{ title: 'Connector not found', description: 'It may have been removed, or the link is out of date.' }}
        title={selected ? `${selected.scope.name} · ${KIND[selected.kind].label}` : 'Connector'}
        subtitle={selected ? `${selected.name} · ${selected.provider}` : undefined}
        chip={selected ? <StatusChip label={STATUS[selected.status].label} tone={STATUS[selected.status].tone} /> : undefined}
        summary={
          selected ? (
            <div className="space-y-4">
              {selected.issue ? <p className="text-base text-foreground">{selected.issue}</p> : null}
              <SummaryFacts
                facts={[
                  { label: 'Last successful sync', value: formatDateTime(selected.lastSuccessAt) },
                  { label: 'Failing since', value: selected.failedSince ? formatDateTime(selected.failedSince) : 'Not failing' },
                  { label: 'Records imported', value: formatNumber(selected.recordsImported) },
                  { label: 'Records rejected', value: formatNumber(selected.recordsRejected) },
                  { label: 'Mapping completeness', value: formatPercent(selected.mapping) },
                  { label: 'Serves', value: selected.scope.name },
                ]}
              />
              <SyncChip connector={selected} />
            </div>
          ) : undefined
        }
        history={
          selected ? (
            selected.runs.length === 0 ? (
              <EmptyState size="sm" title="No runs yet" description="Runs appear here once the connector has synchronised." />
            ) : (
              <ul aria-label="Recent runs" className="divide-y divide-border">
                {selected.runs.map((run) => (
                  <li key={run.at.getTime()} className="space-y-0.5 py-2.5">
                    <div className="flex items-center justify-between gap-3">
                      <p className="text-base text-foreground">{formatDateTime(run.at)}</p>
                      <StatusChip label={run.status === 'ok' ? 'Completed' : 'Failed'} tone={run.status === 'ok' ? 'good' : 'bad'} size="sm" />
                    </div>
                    <p className="text-sm text-muted-foreground">
                      {run.status === 'ok' ? `${formatNumber(run.records)} records, ${formatNumber(run.rejected)} rejected` : (run.message ?? 'The run did not complete.')}
                    </p>
                  </li>
                ))}
              </ul>
            )
          ) : undefined
        }
      />
    </div>
  )
}
