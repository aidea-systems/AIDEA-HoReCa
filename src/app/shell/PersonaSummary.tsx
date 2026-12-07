import { Smartphone } from 'lucide-react'

import type { Persona } from '@/core/access'

/**
 * One persona as a choice: what the spec calls them, who they are and where
 * they hold which role. The user menu and the sign-in screen both list these.
 */
export function PersonaSummary({ persona, withName = false }: { persona: Persona; withName?: boolean }) {
  return (
    <span className="min-w-0">
      <span className="flex items-center gap-1.5 text-sm text-foreground">
        {persona.label}
        {persona.device === 'phone' ? <Smartphone className="size-3.5 text-muted-foreground" aria-label="Phone flow" /> : null}
      </span>
      <span className="block text-xs text-muted-foreground">{withName ? `${persona.name} · ${persona.summary}` : persona.summary}</span>
    </span>
  )
}
