import { Hammer } from 'lucide-react'
import type { ReactNode } from 'react'

import { EmptyState, PageHeader } from '@/design/patterns'

/**
 * BUILD SCAFFOLD — not a product screen. Every route in spec 5.4 exists from
 * Phase 0 so that navigation, access and deep links can be verified, but its
 * screen is built in a later phase. Each phase replaces uses of this component;
 * Phase 7 deletes the file. CLAUDE.md forbids placeholder pages in the finished
 * demo, and the route smoke test will fail while any remain.
 */
export function NotBuiltYet({
  title,
  context,
  phase,
  children,
}: {
  title: string
  context?: string
  phase: number
  children?: ReactNode
}) {
  return (
    <div data-slot="not-built-yet" className="space-y-6">
      <PageHeader title={title} context={context} />
      <div className="rounded-lg border border-dashed border-border-strong bg-surface">
        <EmptyState
          icon={Hammer}
          title={`This screen is built in Phase ${phase}`}
          description="The route, its navigation item and its access rules already work. The screen itself arrives with that phase."
        />
      </div>
      {children}
    </div>
  )
}
