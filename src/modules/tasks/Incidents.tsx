import { zodResolver } from '@hookform/resolvers/zod'
import { Lock } from 'lucide-react'
import { useForm, useWatch } from 'react-hook-form'
import { toast } from 'sonner'
import { z } from 'zod'

import type { TasksConfig } from '@/core/packs'
import { demoNow, formatAge, formatDateTime } from '@/core/format'
import { DataTable, EmptyState, RecordDrawer, StatusChip, SummaryFacts, type DataTableColumn, type Tone } from '@/design/patterns'
import { Input } from '@/design/ui/input'
import { Textarea } from '@/design/ui/textarea'
import { reportIncident, type IncidentView } from '@/data/repositories'

import { Field, FormDialog, SelectField, loadError, statusOf, useRecordParam, useUnit } from '../shared'

const STATUS: Record<IncidentView['status'], { label: string; tone: Tone }> = {
  open: { label: 'Open', tone: 'warn' },
  'under-review': { label: 'Under review', tone: 'accent' },
  closed: { label: 'Closed', tone: 'good' },
}
const SEVERITY: Record<IncidentView['severity'], { label: string; tone: Tone; rank: number }> = {
  high: { label: 'High', tone: 'bad', rank: 0 },
  medium: { label: 'Medium', tone: 'warn', rank: 1 },
  low: { label: 'Low', tone: 'neutral', rank: 2 },
}

/** The incidents list and one incident with its follow-ups. Restricted incidents are absent for a reader who may not see them. */
export function Incidents({ incidents, restricted }: { incidents: { data?: IncidentView[]; isPending: boolean; isError: boolean; refetch: () => unknown }; restricted: string[] }) {
  const [incidentId, setIncident] = useRecordParam('incident')
  const now = demoNow()
  const rows = incidents.data ?? []
  const open = rows.find((incident) => incident.id === incidentId)
  // Where incidents are logged by zone of the premises, they can be filtered by it. Three filters at
  // most (spec 4.4): the zone takes the place of severity, which the table still sorts by.
  const zones = [...new Set(rows.flatMap((incident) => (incident.zone ? [incident.zone] : [])))].sort()
  const severityFilter = { id: 'severity', label: 'Severity', options: Object.entries(SEVERITY).map(([value, entry]) => ({ value, label: entry.label })), matches: (incident: IncidentView, value: string) => incident.severity === value }
  const zoneFilter = { id: 'zone', label: 'Zone', options: zones.map((zone) => ({ value: zone, label: zone })), matches: (incident: IncidentView, value: string) => incident.zone === value }
  const columns: DataTableColumn<IncidentView>[] = [
    {
      id: 'incident',
      header: 'Incident',
      sortValue: (incident) => incident.title,
      cell: (incident) => (
        <span className="block min-w-0">
          <span className="block truncate font-medium text-foreground">{incident.title}</span>
          <span className="block truncate text-sm text-muted-foreground">{[incident.category, incident.zone].filter(Boolean).join(' · ')}</span>
        </span>
      ),
    },
    { id: 'severity', header: 'Severity', sortValue: (incident) => SEVERITY[incident.severity].rank, cell: (incident) => <StatusChip tone={SEVERITY[incident.severity].tone} label={SEVERITY[incident.severity].label} /> },
    { id: 'reported', header: 'Reported', hideOnPhone: true, sortValue: (incident) => incident.reportedAt, cell: (incident) => formatAge(incident.reportedAt, now) },
    { id: 'by', header: 'Reported by', hideOnPhone: true, sortValue: (incident) => incident.reportedBy, cell: (incident) => incident.reportedBy },
    { id: 'status', header: 'Status', sortValue: (incident) => incident.status, cell: (incident) => <StatusChip tone={STATUS[incident.status].tone} label={STATUS[incident.status].label} /> },
  ]
  return (
    <>
      <DataTable
        label="Incidents"
        rows={rows}
        columns={columns}
        getRowId={(incident) => incident.id}
        searchText={(incident) => `${incident.title} ${incident.category} ${incident.reportedBy}`}
        searchPlaceholder="Search incidents"
        filters={[
          { id: 'status', label: 'Status', options: Object.entries(STATUS).map(([value, entry]) => ({ value, label: entry.label })), matches: (incident, value) => incident.status === value },
          { id: 'category', label: 'Category', options: [...new Set(rows.map((incident) => incident.category))].sort().map((category) => ({ value: category, label: category })), matches: (incident, value) => incident.category === value },
          zones.length > 0 ? zoneFilter : severityFilter,
        ]}
        onRowClick={(incident) => setIncident(incident.id)}
        selectedRowId={incidentId ?? undefined}
        status={statusOf(incidents)}
        error={loadError('The incidents', incidents)}
        empty={{ title: 'No incidents on record', description: 'An incident reported here appears in this list and on the home screen.' }}
      />
      <RecordDrawer
        open={incidentId !== null}
        onOpenChange={(next) => (next ? undefined : setIncident(null))}
        title={open?.title ?? 'Incident'}
        subtitle={open ? [open.category, open.zone].filter(Boolean).join(' · ') : undefined}
        chip={open ? <StatusChip tone={STATUS[open.status].tone} label={STATUS[open.status].label} /> : undefined}
        status={incidents.isPending ? 'loading' : open ? 'ready' : 'empty'}
        empty={{ title: 'Incident not found', description: 'It may be restricted to other roles, or the demo data was reset.' }}
        summary={
          open ? (
            <div className="space-y-4">
              {open.restricted || restricted.includes(open.category) ? <StatusChip tone="warn" icon={Lock} label="Restricted" /> : null}
              <SummaryFacts
                facts={[
                  { label: 'Severity', value: SEVERITY[open.severity].label },
                  { label: 'Category', value: open.category },
                  ...(open.zone ? [{ label: 'Zone', value: open.zone }] : []),
                  { label: 'Reported', value: formatDateTime(open.reportedAt) },
                  { label: 'Reported by', value: open.reportedBy },
                ]}
              />
              {open.description ? <p className="text-base text-foreground">{open.description}</p> : null}
            </div>
          ) : undefined
        }
        history={
          open ? (
            open.followUps.length > 0 ? (
              <ul className="divide-y divide-border">
                {open.followUps.map((entry) => (
                  <li key={`${entry.at.toISOString()}-${entry.by}`} className="py-2">
                    <p className="text-base text-foreground">{entry.note}</p>
                    <p className="text-sm text-muted-foreground">
                      {entry.by} · {formatDateTime(entry.at)}
                    </p>
                  </li>
                ))}
              </ul>
            ) : (
              <EmptyState size="sm" title="No follow-up yet" description="Notes on what was done about the incident appear here." />
            )
          ) : undefined
        }
      />
    </>
  )
}

const incidentSchema = z.object({
  title: z.string().trim().min(3, 'Say in a few words what happened.').max(80, 'Keep it under 80 characters.'),
  category: z.string().min(1, 'Choose a category.'),
  severity: z.enum(['low', 'medium', 'high']),
  zone: z.string(),
  description: z.string().trim().max(600, 'Keep the description under 600 characters.'),
})
type IncidentValues = z.infer<typeof incidentSchema>

/** Reports an incident. Where the premises are divided into zones, `zones` offers them: the zone is optional. */
export function IncidentDialog({ open, config, zones = [], onOpenChange }: { open: boolean; config: TasksConfig; zones?: string[]; onOpenChange: (open: boolean) => void }) {
  const { unitId, userName, sees } = useUnit()
  const form = useForm<IncidentValues>({ resolver: zodResolver(incidentSchema), defaultValues: { title: '', category: '', severity: 'medium', zone: '', description: '' } })
  const errors = form.formState.errors
  const category = useWatch({ control: form.control, name: 'category' })
  const severity = useWatch({ control: form.control, name: 'severity' })
  const zone = useWatch({ control: form.control, name: 'zone' })
  // A restricted category is offered only to someone who will be able to see what they report.
  const categories = config.incidentCategories.filter((category) => sees('security-incident') || !config.restrictedCategories.includes(category))
  return (
    <FormDialog
      open={open}
      onOpenChange={onOpenChange}
      title="Report an incident"
      description="The incident appears in the list and on the home screen."
      submitLabel="Report incident"
      form={form}
      onSubmit={async (values) => {
        const incident = await reportIncident({
          unitId,
          title: values.title,
          category: values.category,
          severity: values.severity,
          zone: values.zone || undefined,
          description: values.description,
          restricted: config.restrictedCategories.includes(values.category),
          by: userName,
        })
        toast.success(`Incident reported: ${incident.title}`)
      }}
    >
      <Field label="What happened?" error={errors.title?.message}>
        {(control) => <Input {...control} autoComplete="off" className="max-md:h-11" {...form.register('title')} />}
      </Field>
      <SelectField label="Category" value={category} onChange={(value) => form.setValue('category', value, { shouldValidate: form.formState.isSubmitted })} options={categories.map((category) => ({ value: category, label: category }))} error={errors.category?.message} />
      <SelectField label="Severity" value={severity} onChange={(value) => form.setValue('severity', value as IncidentValues['severity'])} options={Object.entries(SEVERITY).map(([value, entry]) => ({ value, label: entry.label }))} />
      {zones.length > 0 ? <SelectField label="Zone (optional)" value={zone} onChange={(value) => form.setValue('zone', value)} options={zones.map((entry) => ({ value: entry, label: entry }))} /> : null}
      <Field label="Details" error={errors.description?.message}>
        {(control) => <Textarea {...control} rows={3} {...form.register('description')} />}
      </Field>
    </FormDialog>
  )
}
