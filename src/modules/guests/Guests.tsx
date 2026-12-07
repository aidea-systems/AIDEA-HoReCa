import { useQuery } from '@tanstack/react-query'
import { Lock } from 'lucide-react'
import type { ReactNode } from 'react'

import type { GuestsConfig, ProfileFieldId } from '@/core/packs'
import { demoNow, formatAge, formatDate, formatMoney, formatNumber, formatPercent } from '@/core/format'
import { DataTable, KpiCard, PageHeader, PersonTimeline, RecordDrawer, StatusChip, SummaryFacts, type DataTableColumn } from '@/design/patterns'
import { getPerson, listPeople, listSegments, type PersonView, type SegmentView } from '@/data/repositories'

import { ModuleTabs, countOf, define, loadError, statusOf, useRecordParam, useUnit, wholeMoney } from '../shared'

const SOURCE = 'Profiles kept here, with visits and spend imported from the point of sale'
const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December']
const ACTIVE_DAYS = 60
const DAY = 86_400_000

const consentText = (consent: PersonView['consent']) => [consent.email ? 'Email' : null, consent.sms ? 'SMS' : null].filter(Boolean).join(' and ') || 'No marketing'
const capital = (word: string) => word.charAt(0).toUpperCase() + word.slice(1)

/**
 * Guests (spec 8.3): the people list, the profile with its timeline, and
 * segments. What a person and a visit are called, the timeline event types, the
 * profile fields and the sensitivity labels come from the pack.
 */
export function Guests({ config }: { config: GuestsConfig }) {
  const { unitId, unitName, labelOf, sees, t } = useUnit()
  const [recordId, setRecord] = useRecordParam()
  const includeSensitive = sees('guest-sensitive')
  const people = useQuery({ queryKey: ['unit', unitId, 'people', includeSensitive], queryFn: () => listPeople(unitId, { includeSensitive }) })
  const segments = useQuery({ queryKey: ['unit', unitId, 'segments'], queryFn: () => listSegments(unitId) })

  const rows = people.data ?? []
  const now = demoNow()
  const persons = t('person', { count: rows.length })
  const visits = capital(config.visitWord.many)
  const active = rows.filter((person) => now.getTime() - person.lastVisitAt.getTime() <= ACTIVE_DAYS * DAY)
  const totalVisits = rows.reduce((total, person) => total + person.visits, 0)
  const totalSpend = rows.reduce((total, person) => total + person.totalSpend, 0)
  const reachable = rows.filter((person) => person.consent.email || person.consent.sms)

  const columns: DataTableColumn<PersonView>[] = [
    {
      id: 'name',
      header: t('person'),
      sortValue: (person) => person.name,
      cell: (person) => (
        <span className="block min-w-0">
          <span className="flex items-center gap-1.5">
            <span className="truncate font-medium text-foreground">{person.name}</span>
            {person.vip ? <StatusChip size="sm" tone="accent" label="VIP" /> : null}
          </span>
          <span className="block truncate text-sm text-muted-foreground">{person.city}</span>
        </span>
      ),
    },
    { id: 'visits', header: visits, align: 'right', sortValue: (person) => person.visits, cell: (person) => formatNumber(person.visits) },
    { id: 'last', header: `Last ${config.visitWord.one}`, sortValue: (person) => person.lastVisitAt, cell: (person) => formatAge(person.lastVisitAt, now) },
    { id: 'total', header: 'Total spend', align: 'right', hideOnPhone: true, sortValue: (person) => person.totalSpend, cell: (person) => wholeMoney(person.totalSpend) },
    { id: 'average', header: `Per ${config.visitWord.one}`, align: 'right', hideOnPhone: true, sortValue: (person) => person.averageSpend, cell: (person) => formatMoney(person.averageSpend) },
    { id: 'segments', header: 'Segments', hideOnPhone: true, cell: (person) => <span className="text-muted-foreground">{person.segments.join(', ') || 'None'}</span> },
    { id: 'consent', header: 'Marketing consent', hideOnPhone: true, sortValue: (person) => consentText(person.consent), cell: (person) => consentText(person.consent) },
  ]

  return (
    <div data-slot="guests" className="space-y-6">
      <PageHeader title={labelOf('guests', 'Guests')} context={unitName} />

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <KpiCard label={`${t('person', { plural: true })} on record`} value={people.data ? formatNumber(rows.length) : undefined} status={statusOf(people)} error={loadError('The profiles', people)} definition={define(`Everyone with a profile at this unit. A profile is created when a ${t('person').toLowerCase()} gives their details.`, SOURCE, now, 'Walk-ins without a profile are not counted.')} />
        <KpiCard
          label={`Active, last ${ACTIVE_DAYS} days`}
          value={people.data ? `${formatNumber(active.length)} of ${formatNumber(rows.length)}` : undefined}
          status={statusOf(people)}
          error={loadError('The profiles', people)}
          definition={define(`${t('person', { plural: true })} whose last ${config.visitWord.one} was within the last ${ACTIVE_DAYS} days.`, SOURCE, now, `All ${rows.length} ${persons.toLowerCase()} on record.`)}
        />
        <KpiCard
          label={`Spend per ${config.visitWord.one}`}
          value={people.data ? (totalVisits > 0 ? formatMoney(totalSpend / totalVisits) : undefined) : undefined}
          status={statusOf(people)}
          error={loadError('The profiles', people)}
          definition={define(`Total spend of everyone on record divided by their ${config.visitWord.many}.`, SOURCE, now, `Only ${config.visitWord.many} tied to a profile.`)}
        />
        <KpiCard
          label="Can be contacted"
          value={people.data ? (rows.length > 0 ? formatPercent(reachable.length / rows.length) : undefined) : undefined}
          status={statusOf(people)}
          error={loadError('The profiles', people)}
          definition={define('People who agreed to marketing by email or by SMS, as a share of everyone on record. Nobody else is included in a campaign.', 'Consent recorded on the profile', now, `${countOf(reachable.length, 'profile')} with consent.`)}
        />
      </div>

      <ModuleTabs
        label="Views"
        tabs={[
          {
            id: 'people',
            label: t('person', { plural: true }),
            content: (
              <DataTable
                label={t('person', { plural: true })}
                rows={rows}
                columns={columns}
                getRowId={(person) => person.id}
                searchText={(person) => `${person.name} ${person.email} ${person.city} ${person.tags.join(' ')}`}
                searchPlaceholder={`Search ${t('person', { plural: true }).toLowerCase()}`}
                filters={[
                  { id: 'segment', label: 'Segment', options: (segments.data ?? []).map((segment) => ({ value: segment.name, label: segment.name })), matches: (person, value) => person.segments.includes(value) },
                  {
                    id: 'consent',
                    label: 'Consent',
                    options: [
                      { value: 'email', label: 'Email' },
                      { value: 'sms', label: 'SMS' },
                      { value: 'none', label: 'No marketing' },
                    ],
                    matches: (person, value) => (value === 'none' ? !person.consent.email && !person.consent.sms : value === 'email' ? person.consent.email : person.consent.sms),
                  },
                ]}
                initialSort={{ columnId: 'last', direction: 'desc' }}
                pageSize={12}
                onRowClick={(person) => setRecord(person.id)}
                selectedRowId={recordId ?? undefined}
                status={statusOf(people)}
                error={loadError('The profiles', people)}
                empty={{ title: `No ${t('person', { plural: true }).toLowerCase()} on record`, description: 'Profiles appear here once someone gives their details.' }}
              />
            ),
          },
          { id: 'segments', label: 'Segments', content: <Segments segments={segments} personWord={t('person', { plural: true })} visitWord={config.visitWord.one} /> },
        ]}
      />

      <ProfileDrawer personId={recordId} config={config} includeSensitive={includeSensitive} onClose={() => setRecord(null)} />
    </div>
  )
}

function Segments({ segments, personWord, visitWord }: { segments: { data?: SegmentView[]; isPending: boolean; isError: boolean; refetch: () => unknown }; personWord: string; visitWord: string }) {
  const columns: DataTableColumn<SegmentView>[] = [
    {
      id: 'segment',
      header: 'Segment',
      sortValue: (segment) => segment.name,
      cell: (segment) => (
        <span className="block min-w-0">
          <span className="block truncate font-medium text-foreground">{segment.name}</span>
          <span className="block truncate text-sm text-muted-foreground">{segment.rule}</span>
        </span>
      ),
    },
    { id: 'members', header: personWord, align: 'right', sortValue: (segment) => segment.members, cell: (segment) => formatNumber(segment.members) },
    { id: 'share', header: 'Share', align: 'right', hideOnPhone: true, sortValue: (segment) => segment.share, cell: (segment) => formatPercent(segment.share) },
    { id: 'spend', header: `Spend per ${visitWord}`, align: 'right', hideOnPhone: true, sortValue: (segment) => segment.averageSpend, cell: (segment) => formatMoney(segment.averageSpend) },
    { id: 'email', header: 'Reachable by email', align: 'right', hideOnPhone: true, sortValue: (segment) => segment.reachableByEmail, cell: (segment) => formatNumber(segment.reachableByEmail) },
    { id: 'sms', header: 'Reachable by SMS', align: 'right', hideOnPhone: true, sortValue: (segment) => segment.reachableBySms, cell: (segment) => formatNumber(segment.reachableBySms) },
  ]
  return (
    <DataTable
      label="Segments"
      rows={segments.data ?? []}
      columns={columns}
      getRowId={(segment) => segment.id}
      status={statusOf(segments)}
      error={loadError('The segments', segments)}
      empty={{ title: 'No segments yet', description: 'A segment is a rule, such as "no visit in 60 days". People move in and out of it as the rule applies.' }}
    />
  )
}

function ProfileDrawer({ personId, config, includeSensitive, onClose }: { personId: string | null; config: GuestsConfig; includeSensitive: boolean; onClose: () => void }) {
  const { t } = useUnit()
  const query = useQuery({ queryKey: ['person', personId, includeSensitive], queryFn: () => getPerson(personId ?? '', { includeSensitive }), enabled: personId !== null, retry: false })
  const person = query.data
  const fields: Record<ProfileFieldId, { label: string; value: (profile: PersonView) => ReactNode }> = {
    email: { label: 'Email', value: (profile) => profile.email },
    phone: { label: 'Phone', value: (profile) => profile.phone },
    city: { label: 'City', value: (profile) => profile.city },
    country: { label: 'Country', value: (profile) => profile.country },
    since: { label: `${t('person')} since`, value: (profile) => formatDate(profile.since) },
    visits: { label: capital(config.visitWord.many), value: (profile) => formatNumber(profile.visits) },
    'last-visit': { label: `Last ${config.visitWord.one}`, value: (profile) => formatDate(profile.lastVisitAt) },
    'total-spend': { label: 'Total spend', value: (profile) => formatMoney(profile.totalSpend) },
    'average-spend': { label: `Spend per ${config.visitWord.one}`, value: (profile) => formatMoney(profile.averageSpend) },
    'birth-month': { label: 'Birthday month', value: (profile) => MONTHS[profile.birthMonth - 1] ?? 'Not given' },
    consent: { label: 'Marketing consent', value: (profile) => consentText(profile.consent) },
    tags: { label: 'Tags', value: (profile) => profile.tags.join(', ') || 'None' },
  }
  // The timeline shows the event types the pack names, in its order; anything else is left out.
  const kinds = new Set(config.timeline.map((entry) => entry.kind))

  return (
    <RecordDrawer
      open={personId !== null}
      onOpenChange={(open) => (open ? undefined : onClose())}
      title={person?.name ?? t('person')}
      subtitle={person ? [person.city, person.segments.join(', ')].filter(Boolean).join(' · ') : undefined}
      chip={person?.vip ? <StatusChip tone="accent" label="VIP" /> : undefined}
      status={personId === null ? 'ready' : (statusOf(query) ?? 'ready')}
      error={loadError('The profile', query)}
      summary={
        person ? (
          <div className="space-y-4">
            <SummaryFacts facts={config.profileFields.map((id) => ({ label: fields[id].label, value: fields[id].value(person) }))} />
            {person.sensitiveNote ? (
              <div className="space-y-1 rounded-lg border border-border bg-surface-muted p-3">
                <StatusChip size="sm" tone="warn" icon={Lock} label={config.sensitivity.chipLabel} />
                <p className="text-sm text-muted-foreground">{config.sensitivity.noteLabel}</p>
                <p className="text-base text-foreground">{person.sensitiveNote}</p>
              </div>
            ) : null}
          </div>
        ) : undefined
      }
      tabs={
        person
          ? [
              {
                id: 'timeline',
                label: 'Timeline',
                content: (
                  <div className="space-y-3">
                    <PersonTimeline
                      label={`Timeline for ${person.name}`}
                      types={config.timeline.map((entry) => ({ id: entry.kind, label: entry.label, icon: entry.icon, tone: entry.tone }))}
                      events={person.timeline.filter((entry) => kinds.has(entry.kind)).map((entry) => ({ id: entry.id, typeId: entry.kind, at: entry.at, title: entry.title, detail: entry.detail, meta: entry.meta, sensitive: entry.sensitive }))}
                      empty={{ title: 'Nothing on the timeline yet' }}
                    />
                    {person.visitsShown < person.visits ? (
                      <p className="text-sm text-muted-foreground">
                        The latest {person.visitsShown} of {formatNumber(person.visits)} {config.visitWord.many} are shown.
                      </p>
                    ) : null}
                  </div>
                ),
              },
            ]
          : []
      }
    />
  )
}
