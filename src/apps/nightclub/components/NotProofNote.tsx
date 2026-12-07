import { ShieldAlert } from 'lucide-react'

import { cn } from '@/design/lib/utils'

import { NOT_PROOF } from '../lib/labels'

/** The fixed note shown wherever names on a guest list are shown (spec 8.7). It cannot be dismissed. */
export function NotProofNote({ className }: { className?: string }) {
  return (
    <p role="note" data-slot="not-proof" className={cn('flex items-start gap-2 rounded-md border border-border bg-surface px-3 py-2 text-sm text-muted-foreground', className)}>
      <ShieldAlert className="mt-0.5 size-4 shrink-0" aria-hidden />
      <span>{NOT_PROOF}</span>
    </p>
  )
}
