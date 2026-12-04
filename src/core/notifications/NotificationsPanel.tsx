import { useQuery } from '@tanstack/react-query'
import { Bell } from 'lucide-react'
import { useState } from 'react'

import { useAccess } from '@/core/access/useAccess'
import { useOrg } from '@/core/context/OrgProvider'
import { demoNow, formatAge } from '@/core/format'
import { ExceptionList, type ExceptionItem } from '@/design/patterns'
import { Button } from '@/design/ui/button'
import { Popover, PopoverContent, PopoverTrigger } from '@/design/ui/popover'
import { listNotifications } from '@/data/repositories'

import { notificationHref } from './visible'

/**
 * Fed by the planted stories and the purchase orders waiting for approval
 * (spec 5.5). Each entry links to its record. An entry the persona may not
 * open, whose data category they may not see, or that asks for something they
 * may not do, is absent.
 */
export function NotificationsPanel() {
  const org = useOrg()
  const access = useAccess()
  const [open, setOpen] = useState(false)
  const query = useQuery({ queryKey: ['notifications'], queryFn: listNotifications })

  const now = demoNow()
  const items: ExceptionItem[] = (query.data ?? []).flatMap((entry) => {
    const href = notificationHref(entry, access)
    if (!href) return []
    return [
      {
        id: entry.id,
        severity: entry.severity,
        sentence: entry.sentence,
        location: org.byId.get(entry.unitId)?.name ?? 'Unknown unit',
        age: formatAge(entry.at, now),
        href,
        onOpen: () => setOpen(false),
      },
    ]
  })
  const count = items.length

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <Button
          variant="ghost"
          size="icon-lg"
          data-slot="notifications-trigger"
          aria-label={count > 0 ? `Notifications, ${count} open` : 'Notifications'}
          className="relative max-md:size-11"
        >
          <Bell aria-hidden />
          {count > 0 ? (
            <span
              aria-hidden
              className="absolute top-1 right-1 flex h-4 min-w-4 items-center justify-center rounded-full bg-primary px-1 text-[10px] leading-none font-semibold text-primary-foreground max-md:top-2 max-md:right-2"
            >
              {count}
            </span>
          ) : null}
        </Button>
      </PopoverTrigger>
      <PopoverContent align="end" className="w-96 max-w-[calc(100vw-1rem)] gap-0 p-0">
        <div className="flex items-baseline justify-between border-b border-border px-3 py-2.5">
          <h2 className="text-base font-semibold text-foreground">Notifications</h2>
          <p className="text-xs text-muted-foreground">Sample data</p>
        </div>
        <div className="max-h-[min(60vh,28rem)] overflow-y-auto">
          <ExceptionList
            label="Notifications"
            items={items}
            status={query.isPending ? 'loading' : query.isError ? 'error' : undefined}
            error={{ onRetry: () => void query.refetch() }}
            empty={{ title: 'You are all caught up', description: 'Nothing needs your attention right now.' }}
          />
        </div>
      </PopoverContent>
    </Popover>
  )
}
