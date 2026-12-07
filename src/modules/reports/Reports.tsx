import { ArrowUpRight, ChevronRight, FileText } from 'lucide-react'
import { Link } from 'react-router'

import type { ReportDefinition, ReportsConfig } from '@/core/packs'
import { EmptyState, PageHeader } from '@/design/patterns'

import { countOf, useUnit } from '../shared'

/** Where a catalogue entry leads for this reader, or null when they may not open it. */
function useReportHref(): (report: ReportDefinition) => string | null {
  const { linkTo, sees } = useUnit()
  return (report) => {
    if (!sees(report.category)) return null
    if (report.dataset) return linkTo(`reports/${report.id}`)
    if (report.screen) return linkTo(report.screen.path, report.screen.tab ? { tab: report.screen.tab } : undefined)
    return null
  }
}

/**
 * The report catalogue (spec 8.3): the standard reports of the application,
 * from the pack. A report is either rendered here as a table or already lives
 * on a screen, and then the entry leads there. Reports the reader may not see
 * are absent.
 */
export function Reports({ config }: { config: ReportsConfig }) {
  const { unitName, labelOf } = useUnit()
  const hrefOf = useReportHref()
  const offered = config.reports.flatMap((report) => {
    const href = hrefOf(report)
    return href ? [{ report, href }] : []
  })
  const groups: { name: string; entries: typeof offered }[] = []
  for (const entry of offered) {
    const group = groups.find((candidate) => candidate.name === entry.report.group)
    if (group) group.entries.push(entry)
    else groups.push({ name: entry.report.group, entries: [entry] })
  }

  return (
    <div data-slot="reports" className="space-y-6">
      <PageHeader title={labelOf('reports', 'Reports')} context={`${unitName} · ${countOf(offered.length, 'report')}`} />
      {groups.length === 0 ? (
        <div className="rounded-lg border border-border bg-surface">
          <EmptyState icon={FileText} title="No reports for your role" description="Reports appear here for the kinds of data your role may see at this unit." />
        </div>
      ) : (
        <div className="grid gap-4 lg:grid-cols-2">
          {groups.map((group) => (
            <section key={group.name} aria-label={`${group.name} reports`} className="rounded-lg border border-border bg-surface">
              <h2 className="border-b border-border px-4 py-3 text-base font-semibold text-foreground">{group.name}</h2>
              <ul className="divide-y divide-border">
                {group.entries.map(({ report, href }) => {
                  const Icon = report.dataset ? ChevronRight : ArrowUpRight
                  return (
                    <li key={report.id}>
                      <Link to={href} className="flex items-start gap-3 px-4 py-3 hover:bg-surface-muted focus-visible:bg-surface-muted focus-visible:outline-offset-[-2px] max-md:min-h-11">
                        <span className="min-w-0 flex-1">
                          <span className="block text-base font-medium text-foreground">{report.title}</span>
                          <span className="block text-sm text-muted-foreground">{report.description}</span>
                          {report.screen ? <span className="mt-0.5 block text-xs text-muted-foreground">Opens {labelOf(report.screen.path, 'the screen that holds it')}</span> : null}
                        </span>
                        <Icon className="mt-1 size-4 shrink-0 text-muted-foreground" aria-hidden />
                      </Link>
                    </li>
                  )
                })}
              </ul>
            </section>
          ))}
        </div>
      )}
    </div>
  )
}
