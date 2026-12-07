import { useQuery } from '@tanstack/react-query'

import type { MarketingConfig } from '@/core/packs'
import { demoNow, formatDate, formatDateTime, formatNumber, formatPercent } from '@/core/format'
import { DataTable, EmptyState, KpiCard, PageHeader, RecordDrawer, StatusChip, SummaryFacts, type DataTableColumn, type Tone } from '@/design/patterns'
import { listCampaigns, type CampaignView } from '@/data/repositories'

import { BarList, NO_VALUE, countOf, define, loadError, percentOrDash, statusOf, useRecordParam, useUnit, wholeMoney } from '../shared'

const SOURCE = 'Campaigns sent from here; results from the email and SMS connector and the imported sales'
const CHANNEL: Record<CampaignView['channel'], string> = { email: 'Email', sms: 'SMS' }
const STATUS: Record<CampaignView['status'], { label: string; tone: Tone }> = {
  draft: { label: 'Draft', tone: 'neutral' },
  scheduled: { label: 'Scheduled', tone: 'accent' },
  sent: { label: 'Sent', tone: 'good' },
}

/**
 * Marketing (spec 8.3): the campaigns list and one campaign with its audience,
 * message preview and results. Campaign types and what counts as a conversion
 * come from the pack.
 */
export function Marketing({ config }: { config: MarketingConfig }) {
  const { unitId, unitName, labelOf, t } = useUnit()
  const [recordId, setRecord] = useRecordParam()
  const campaigns = useQuery({ queryKey: ['unit', unitId, 'campaigns'], queryFn: () => listCampaigns(unitId) })
  const rows = campaigns.data ?? []
  const now = demoNow()
  const sent = rows.filter((campaign) => campaign.status === 'sent')
  const delivered = sent.reduce((total, campaign) => total + campaign.delivered, 0)
  const converted = sent.reduce((total, campaign) => total + campaign.converted, 0)
  const revenue = sent.reduce((total, campaign) => total + campaign.revenue, 0)
  const latest = [...sent].sort((a, b) => (b.sentAt?.getTime() ?? 0) - (a.sentAt?.getTime() ?? 0))[0]
  const open = rows.find((campaign) => campaign.id === recordId)
  // The pack's order first; a type it does not name follows.
  const types = [...config.campaignTypes.filter((type) => rows.some((campaign) => campaign.type === type)), ...[...new Set(rows.map((campaign) => campaign.type))].filter((type) => !config.campaignTypes.includes(type)).sort()]
  const conversion = define(config.conversion.definition, SOURCE, now, 'Sent campaigns. Attribution is an estimate: a person may have come anyway.')

  const columns: DataTableColumn<CampaignView>[] = [
    {
      id: 'campaign',
      header: 'Campaign',
      sortValue: (campaign) => campaign.name,
      cell: (campaign) => (
        <span className="block min-w-0">
          <span className="block truncate font-medium text-foreground">{campaign.name}</span>
          <span className="block truncate text-sm text-muted-foreground">
            {campaign.type} · {CHANNEL[campaign.channel]}
          </span>
        </span>
      ),
    },
    { id: 'segment', header: 'Audience', hideOnPhone: true, sortValue: (campaign) => campaign.segment.name, cell: (campaign) => `${campaign.segment.name} · ${formatNumber(campaign.audience)}` },
    { id: 'when', header: 'Sent', hideOnPhone: true, sortValue: (campaign) => campaign.sentAt ?? campaign.scheduledAt ?? campaign.createdAt, cell: (campaign) => (campaign.sentAt ? formatDate(campaign.sentAt) : campaign.scheduledAt ? `Planned ${formatDate(campaign.scheduledAt)}` : NO_VALUE) },
    { id: 'delivered', header: 'Delivered', align: 'right', hideOnPhone: true, sortValue: (campaign) => campaign.delivered, cell: (campaign) => (campaign.status === 'sent' ? formatNumber(campaign.delivered) : NO_VALUE) },
    { id: 'converted', header: config.conversion.label, align: 'right', sortValue: (campaign) => campaign.conversionRate, cell: (campaign) => (campaign.conversionRate === null ? NO_VALUE : `${formatNumber(campaign.converted)} · ${formatPercent(campaign.conversionRate, 1)}`), definition: conversion },
    { id: 'revenue', header: 'Attributed sales', align: 'right', hideOnPhone: true, sortValue: (campaign) => campaign.revenue, cell: (campaign) => (campaign.status === 'sent' ? wholeMoney(campaign.revenue) : NO_VALUE) },
    { id: 'status', header: 'Status', sortValue: (campaign) => campaign.status, cell: (campaign) => <StatusChip tone={STATUS[campaign.status].tone} label={STATUS[campaign.status].label} /> },
  ]

  return (
    <div data-slot="marketing" className="space-y-6">
      <PageHeader title={labelOf('marketing', 'Marketing')} context={unitName} />

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <KpiCard
          label="Campaigns sent"
          value={campaigns.data ? formatNumber(sent.length) : undefined}
          status={statusOf(campaigns)}
          error={loadError('The campaigns', campaigns)}
          definition={define('Campaigns that have gone out. Drafts and scheduled campaigns are not counted.', SOURCE, now, `${countOf(rows.length, 'campaign')} on record.`)}
          footer={latest?.sentAt ? <p className="truncate text-sm text-muted-foreground">Latest: {latest.name}, {formatDate(latest.sentAt)}</p> : undefined}
        />
        <KpiCard label="Messages delivered" value={campaigns.data ? formatNumber(delivered) : undefined} status={statusOf(campaigns)} error={loadError('The campaigns', campaigns)} definition={define(`Messages that reached a ${t('person', { lower: true })} who agreed to the channel. People without consent are never included.`, SOURCE, now, 'All sent campaigns.')} />
        <KpiCard label={config.conversion.label} value={campaigns.data ? percentOrDash(delivered > 0 ? converted / delivered : null, 1) : undefined} status={statusOf(campaigns)} error={loadError('The campaigns', campaigns)} estimate definition={conversion} footer={delivered > 0 ? <p className="text-sm text-muted-foreground">{formatNumber(converted)} of {formatNumber(delivered)}</p> : undefined} />
        <KpiCard label="Attributed sales" value={campaigns.data ? wholeMoney(revenue) : undefined} status={statusOf(campaigns)} error={loadError('The campaigns', campaigns)} estimate definition={define(`Sales of the people who converted, in the days after the campaign. ${config.conversion.definition}`, SOURCE, now, 'An estimate: it cannot tell who would have come without the message.')} />
      </div>

      <DataTable
        label="Campaigns"
        rows={rows}
        columns={columns}
        getRowId={(campaign) => campaign.id}
        searchText={(campaign) => `${campaign.name} ${campaign.type} ${campaign.segment.name}`}
        searchPlaceholder="Search campaigns"
        filters={[
          { id: 'type', label: 'Type', options: types.map((type) => ({ value: type, label: type })), matches: (campaign, value) => campaign.type === value },
          { id: 'status', label: 'Status', options: Object.entries(STATUS).map(([value, entry]) => ({ value, label: entry.label })), matches: (campaign, value) => campaign.status === value },
          { id: 'channel', label: 'Channel', options: Object.entries(CHANNEL).map(([value, label]) => ({ value, label })), matches: (campaign, value) => campaign.channel === value },
        ]}
        onRowClick={(campaign) => setRecord(campaign.id)}
        selectedRowId={recordId ?? undefined}
        status={statusOf(campaigns)}
        error={loadError('The campaigns', campaigns)}
        empty={{ title: 'No campaigns yet', description: 'A campaign sends one message to one segment, to the people who agreed to the channel.' }}
      />

      <RecordDrawer
        open={recordId !== null}
        onOpenChange={(next) => (next ? undefined : setRecord(null))}
        title={open?.name ?? 'Campaign'}
        subtitle={open ? `${open.type} · ${CHANNEL[open.channel]}` : undefined}
        chip={open ? <StatusChip tone={STATUS[open.status].tone} label={STATUS[open.status].label} /> : undefined}
        status={campaigns.isPending ? 'loading' : open ? 'ready' : 'empty'}
        empty={{ title: 'Campaign not found', description: 'It may belong to another unit, or the demo data was reset.' }}
        summary={
          open ? (
            <SummaryFacts
              facts={[
                { label: 'Segment', value: open.segment.name },
                { label: 'Audience', value: `${formatNumber(open.audience)} with consent` },
                { label: 'Created', value: formatDate(open.createdAt) },
                { label: open.sentAt ? 'Sent' : 'Planned for', value: open.sentAt ? formatDateTime(open.sentAt) : open.scheduledAt ? formatDateTime(open.scheduledAt) : 'Not planned yet' },
              ]}
            />
          ) : undefined
        }
        tabs={
          open
            ? [
                {
                  id: 'results',
                  label: 'Results',
                  content:
                    open.status === 'sent' ? (
                      <div className="space-y-4">
                        <BarList
                          label="Campaign results"
                          rows={[
                            { id: 'delivered', label: 'Delivered', value: open.delivered, note: `${formatPercent(open.audience > 0 ? open.delivered / open.audience : 0)} of the audience` },
                            ...(open.channel === 'email' ? [{ id: 'opened', label: 'Opened', value: open.opened, note: `${formatPercent(open.delivered > 0 ? open.opened / open.delivered : 0)} of delivered` }] : []),
                            { id: 'clicked', label: 'Followed the link', value: open.clicked, note: `${formatPercent(open.delivered > 0 ? open.clicked / open.delivered : 0)} of delivered` },
                            { id: 'converted', label: config.conversion.label, value: open.converted, note: `${percentOrDash(open.conversionRate, 1)} of delivered` },
                          ]}
                          format={(value) => formatNumber(value)}
                        />
                        <div className="flex items-center justify-between gap-3 border-t border-border pt-3">
                          <span className="flex items-center gap-2 text-base text-foreground">
                            Attributed sales <StatusChip size="sm" label="Estimate" />
                          </span>
                          <span className="text-base font-medium text-foreground">{wholeMoney(open.revenue)}</span>
                        </div>
                        <p className="text-sm text-muted-foreground">{config.conversion.definition}</p>
                      </div>
                    ) : (
                      <EmptyState size="sm" title="Not sent yet" description="Results appear here once the campaign has gone out." />
                    ),
                },
                {
                  id: 'message',
                  label: 'Message',
                  content: (
                    <div className="space-y-2">
                      <p className="text-sm text-muted-foreground">Preview, as the {CHANNEL[open.channel].toLowerCase()} is sent</p>
                      <div className="space-y-2 rounded-lg border border-border bg-surface-muted p-4">
                        {open.channel === 'email' ? <p className="text-base font-semibold text-foreground">{open.subject}</p> : null}
                        <p className="text-base whitespace-pre-line text-foreground">{open.message}</p>
                      </div>
                    </div>
                  ),
                },
                {
                  id: 'audience',
                  label: 'Audience',
                  content: (
                    <div className="space-y-3">
                      <SummaryFacts
                        facts={[
                          { label: 'Segment', value: open.segment.name },
                          { label: `Reachable by ${CHANNEL[open.channel]}`, value: formatNumber(open.audience) },
                        ]}
                      />
                      <p className="text-base text-foreground">{open.segment.rule}</p>
                      <p className="text-sm text-muted-foreground">Only people in the segment who agreed to {CHANNEL[open.channel]} marketing receive the message.</p>
                    </div>
                  ),
                },
              ]
            : []
        }
      />
    </div>
  )
}
