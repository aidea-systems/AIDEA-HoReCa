import { useMutation } from '@tanstack/react-query'
import { isSameDay } from 'date-fns'
import { ArrowLeft, ChevronRight } from 'lucide-react'
import { useState } from 'react'
import { toast } from 'sonner'

import type { TasksConfig } from '@/core/packs'
import { demoNow, formatDate, formatDateTime } from '@/core/format'
import { ChecklistRun, EmptyState, ErrorState, LoadingRegion, SkeletonRows, StatusChip, type ChecklistAnswers, type Tone } from '@/design/patterns'
import { Button } from '@/design/ui/button'
import { saveChecklistRun, type ChecklistRunView } from '@/data/repositories'

import { actionMessage, useRecordParam, useUnit } from '../shared'

const RUN_STATUS: Record<ChecklistRunView['status'], { label: string; tone: Tone }> = {
  pending: { label: 'Not started', tone: 'warn' },
  'in-progress': { label: 'In progress', tone: 'accent' },
  completed: { label: 'Completed', tone: 'good' },
}

/**
 * The checklists of the last week, today's first; one of them opens on the shared ChecklistRun.
 * `module` is the screen that owns the kinds listed: its edit permission decides who may fill them in.
 */
export function Checklists({ config, runs, module = 'tasks' }: { config: Pick<TasksConfig, 'checklistKinds'>; runs: { data?: ChecklistRunView[]; isPending: boolean; isError: boolean; refetch: () => unknown }; module?: string }) {
  const [runId, setRun] = useRecordParam('run')
  const now = demoNow()
  const labels = new Map(config.checklistKinds.map((entry) => [entry.kind, entry.label]))
  // Only the kinds the pack offers here; another kind is run in the screen that owns it.
  const rows = (runs.data ?? []).filter((run) => labels.has(run.kind))
  const open = rows.find((run) => run.id === runId)

  if (runs.isPending) {
    return (
      <LoadingRegion label="Loading checklists" className="rounded-lg border border-border bg-surface">
        <SkeletonRows rows={4} />
      </LoadingRegion>
    )
  }
  if (runs.isError) return <ErrorState title="The checklists could not be loaded" message="Nothing was lost. Try again to read the sample data." onRetry={() => void runs.refetch()} />

  if (runId) {
    return (
      <div className="mx-auto max-w-2xl space-y-3">
        <Button variant="ghost" size="touch" onClick={() => setRun(null)} className="-ml-3">
          <ArrowLeft aria-hidden />
          All checklists
        </Button>
        {open ? <RunForm key={open.id} run={open} kindLabel={labels.get(open.kind) ?? ''} module={module} /> : <EmptyState title="Checklist not found" description="It may be older than a week, or the demo data was reset." />}
      </div>
    )
  }
  if (rows.length === 0) return <EmptyState title="No checklists in the last week" description="A checklist is created for each business date from its template." />

  const days: { date: Date; runs: ChecklistRunView[] }[] = []
  for (const run of rows) {
    const day = days[days.length - 1]
    if (day && isSameDay(day.date, run.date)) day.runs.push(run)
    else days.push({ date: run.date, runs: [run] })
  }

  return (
    <div data-slot="checklists" className="space-y-4">
      {days.map((day) => (
        <section key={day.date.toISOString()} aria-label={`Checklists of ${formatDate(day.date)}`} className="rounded-lg border border-border bg-surface">
          <h2 className="border-b border-border px-4 py-2 text-sm font-medium text-muted-foreground">{isSameDay(day.date, now) ? `Today, ${formatDate(day.date)}` : formatDate(day.date)}</h2>
          <ul className="divide-y divide-border">
            {day.runs.map((run) => (
              <li key={run.id}>
                <button type="button" onClick={() => setRun(run.id)} className="flex w-full items-center gap-3 px-4 py-2.5 text-left hover:bg-surface-muted max-md:min-h-14">
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-base font-medium text-foreground">{run.name}</span>
                    <span className="block truncate text-sm text-muted-foreground">
                      {[labels.get(run.kind), `${run.done} of ${run.total} steps`, run.completedBy ?? run.assigneeName].filter(Boolean).join(' · ')}
                    </span>
                  </span>
                  {run.flagged > 0 ? <StatusChip tone="warn" label={`${run.flagged} out of range`} className="max-sm:hidden" /> : null}
                  <StatusChip tone={RUN_STATUS[run.status].tone} label={RUN_STATUS[run.status].label} />
                  <ChevronRight className="size-4 shrink-0 text-muted-foreground" aria-hidden />
                </button>
              </li>
            ))}
          </ul>
        </section>
      ))}
    </div>
  )
}

function RunForm({ run, kindLabel, module }: { run: ChecklistRunView; kindLabel: string; module: string }) {
  const { may, userName } = useUnit()
  const [answers, setAnswers] = useState<ChecklistAnswers>(run.answers)
  const save = useMutation({
    mutationFn: (complete: boolean) => saveChecklistRun(run.id, { answers, complete, by: userName }),
    onSuccess: (saved) => toast.success(saved.status === 'completed' ? `${saved.name} completed${saved.flagged > 0 ? `, ${saved.flagged} out of range` : ''}` : `${saved.name} saved`),
    onError: (error) => toast.error(actionMessage(error)),
  })
  const editable = run.status !== 'completed' && may('edit', module)
  return (
    <div className="space-y-3">
      <ChecklistRun
        title={run.name}
        subtitle={`${kindLabel} · ${formatDate(run.date)}`}
        items={run.items.map((item) => ({ id: item.id, label: item.label, hint: item.hint, section: item.section, kind: item.kind, unit: item.unit, required: item.required, expected: item.min !== undefined || item.max !== undefined ? { min: item.min, max: item.max } : undefined }))}
        answers={answers}
        onAnswersChange={editable ? setAnswers : () => undefined}
        onSubmit={editable && !save.isPending ? () => save.mutate(true) : undefined}
        completion={run.status === 'completed' ? { by: run.completedBy ?? run.assigneeName ?? 'the team', at: run.completedAt ? formatDateTime(run.completedAt) : formatDate(run.date) } : undefined}
      />
      {editable ? (
        <Button variant="outline" disabled={save.isPending} onClick={() => save.mutate(false)} className="max-md:h-11 max-md:w-full">
          Save and finish later
        </Button>
      ) : null}
    </div>
  )
}
