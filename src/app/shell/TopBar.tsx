import { Database } from 'lucide-react'
import { Link } from 'react-router'

import { useAccess } from '@/core/access'
import { AssistantPanel } from '@/core/assistant/AssistantPanel'
import { ContextSwitcher } from '@/core/context/ContextSwitcher'
import { NotificationsPanel } from '@/core/notifications/NotificationsPanel'
import { CommandPalette } from '@/core/search/CommandPalette'

import { UserMenu } from './UserMenu'

/**
 * Honesty rule (spec 2.3): this badge sits in the top bar at all times. On a
 * phone it stacks to two lines, so the context name beside it stays readable.
 */
export function SampleDataBadge() {
  return (
    <span
      data-slot="sample-data-badge"
      className="inline-flex h-6 shrink-0 items-center gap-1 rounded-md border border-border px-2 text-xs font-medium whitespace-nowrap text-muted-foreground max-sm:h-7 max-sm:w-min max-sm:px-1.5 max-sm:text-center max-sm:leading-none max-sm:whitespace-normal"
    >
      <Database className="size-3.5 max-sm:hidden" aria-hidden />
      Sample data
    </span>
  )
}

/**
 * Top bar, 56 px: context switcher, search, "Sample data" badge, notifications,
 * AI assistant, user menu (spec 5.1).
 */
export function TopBar() {
  const access = useAccess()
  return (
    <header
      data-slot="top-bar"
      className="flex h-14 shrink-0 items-center gap-1 border-b border-border bg-surface px-2 md:gap-2 md:px-4"
    >
      <Link to={access.home()} className="mr-2 text-lg font-semibold tracking-tight text-foreground max-md:hidden">
        AIDEA <span className="font-normal text-muted-foreground">HoReCa</span>
      </Link>
      <ContextSwitcher />
      {/* On a phone the controls keep their size and the context switcher gives way (its name truncates). */}
      <div className="flex items-center justify-end max-md:ml-auto max-md:flex-none md:min-w-0 md:flex-1 md:gap-2">
        <div className="lg:mr-auto lg:ml-2">
          <CommandPalette />
        </div>
        <SampleDataBadge />
        <div className="flex items-center">
          <NotificationsPanel />
          <AssistantPanel />
        </div>
        <UserMenu />
      </div>
    </header>
  )
}
