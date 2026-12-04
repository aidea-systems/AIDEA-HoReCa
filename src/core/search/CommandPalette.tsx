import { keepPreviousData, useQuery } from '@tanstack/react-query'
import { Search } from 'lucide-react'
import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router'

import { useAccess } from '@/core/access/useAccess'
import { CONTEXT_ICONS } from '@/core/context/icons'
import { useOrg } from '@/core/context/OrgProvider'
import { isUnitNode } from '@/core/context/organization'
import { usePacks } from '@/core/packs'
import { ErrorState, Skeleton } from '@/design/patterns'
import { Button } from '@/design/ui/button'
import { Command, CommandDialog, CommandEmpty, CommandGroup, CommandInput, CommandItem, CommandList } from '@/design/ui/command'
import { searchEntities, type SearchResultType } from '@/data/repositories'

const TYPE_LABELS: Record<SearchResultType, string> = {
  guest: 'Guests and customers',
  reservation: 'Reservations',
  item: 'Items',
  supplier: 'Suppliers',
  employee: 'Employees',
  event: 'Events',
  'work-order': 'Work orders',
}
const TYPE_ORDER = Object.keys(TYPE_LABELS) as SearchResultType[]
/** Results shown per type. */
const PER_TYPE = 6

function useDebounced<T>(value: T, ms: number): T {
  const [debounced, setDebounced] = useState(value)
  useEffect(() => {
    const timer = setTimeout(() => setDebounced(value), ms)
    return () => clearTimeout(timer)
  }, [value, ms])
  return debounced
}

/**
 * Command palette over sample entities the persona may see (spec 5.5), grouped
 * by type. Opens with Ctrl/Cmd K or the search control in the top bar.
 */
export function CommandPalette() {
  const org = useOrg()
  const packs = usePacks()
  const access = useAccess()
  const navigate = useNavigate()
  const [open, setOpen] = useState(false)
  const [text, setText] = useState('')
  const term = useDebounced(text, 150)

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key.toLowerCase() === 'k' && (event.metaKey || event.ctrlKey)) {
        event.preventDefault()
        setOpen((current) => !current)
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [])

  // Only the units this persona may open are searched.
  const unitIds = org.nodes.filter((node) => isUnitNode(node) && access.canOpenUnit(node.id)).map((node) => node.id)
  const query = useQuery({
    queryKey: ['search', term, access.persona.id, unitIds],
    queryFn: () => searchEntities(term, { unitIds }),
    enabled: open,
    placeholderData: keepPreviousData,
  })

  const needle = text.trim().toLowerCase()
  const units = org.nodes.flatMap((node) => {
    if (!isUnitNode(node)) return []
    const href = access.unitLanding(node.id)
    const pack = packs[node.industry]
    if (!href || (needle && !`${node.name} ${node.city ?? ''} ${pack.label}`.toLowerCase().includes(needle))) return []
    return [{ node, href, pack }]
  })

  const records = (query.data ?? []).flatMap((entry) => {
    const href = access.hrefFor(entry.target, entry.unitId)
    if (!href || !access.canSee(entry.category, entry.unitId)) return []
    return [{ ...entry, href }]
  })

  const go = (href: string) => {
    setOpen(false)
    setText('')
    void navigate(href)
  }

  const nothing = !query.isPending && !query.isError && units.length === 0 && records.length === 0

  return (
    <>
      <Button
        variant="outline"
        data-slot="search-trigger"
        onClick={() => setOpen(true)}
        className="h-9 w-56 justify-start gap-2 px-2.5 font-normal text-muted-foreground max-lg:hidden"
      >
        <Search aria-hidden />
        <span className="flex-1 text-left">Search</span>
        <kbd className="rounded-sm border border-border bg-surface-muted px-1.5 text-xs text-muted-foreground">Ctrl K</kbd>
      </Button>
      <Button
        variant="ghost"
        size="icon-lg"
        aria-label="Search"
        onClick={() => setOpen(true)}
        className="max-md:size-11 lg:hidden"
      >
        <Search aria-hidden />
      </Button>

      <CommandDialog
        open={open}
        onOpenChange={setOpen}
        title="Search"
        description="Search units, guests, reservations, items, suppliers, employees, events and work orders."
        className="sm:max-w-xl"
      >
        <Command shouldFilter={false}>
          <CommandInput value={text} onValueChange={setText} placeholder="Search the sample data" />
          <CommandList className="max-h-[min(60vh,26rem)]">
            {query.isError ? (
              <ErrorState size="sm" title="Search is unavailable" onRetry={() => void query.refetch()} />
            ) : (
              <>
                {nothing ? <CommandEmpty>No results{needle ? ` for "${text.trim()}"` : ''}.</CommandEmpty> : null}
                {units.length > 0 ? (
                  <CommandGroup heading="Units">
                    {units.map(({ node, href, pack }) => {
                      const Icon = CONTEXT_ICONS[pack.accent]
                      return (
                        <CommandItem key={node.id} value={`unit-${node.id}`} onSelect={() => go(href)}>
                          <span data-accent={pack.accent} className="flex size-5 items-center justify-center rounded-sm bg-primary text-primary-foreground">
                            <Icon className="size-3 text-primary-foreground" aria-hidden />
                          </span>
                          <span className="flex-1 truncate">{node.name}</span>
                          <span className="text-xs text-muted-foreground">
                            {pack.label}
                            {node.city ? ` · ${node.city}` : ''}
                          </span>
                        </CommandItem>
                      )
                    })}
                  </CommandGroup>
                ) : null}
                {query.isPending ? (
                  <div role="status" aria-busy="true" className="space-y-2 p-3">
                    <span className="sr-only">Searching</span>
                    <Skeleton className="h-3 w-24" />
                    <Skeleton className="h-7 w-full" />
                    <Skeleton className="h-7 w-full" />
                    <Skeleton className="h-7 w-4/5" />
                  </div>
                ) : (
                  TYPE_ORDER.map((type) => {
                    const group = records.filter((entry) => entry.type === type).slice(0, PER_TYPE)
                    if (group.length === 0) return null
                    return (
                      <CommandGroup key={type} heading={TYPE_LABELS[type]}>
                        {group.map((entry) => (
                          <CommandItem key={entry.id} value={entry.id} onSelect={() => go(entry.href)}>
                            <span className="flex-1 truncate">{entry.title}</span>
                            <span className="truncate text-xs text-muted-foreground">
                              {entry.subtitle}
                              {unitIds.length > 1 ? ` · ${org.byId.get(entry.unitId)?.name ?? ''}` : ''}
                            </span>
                          </CommandItem>
                        ))}
                      </CommandGroup>
                    )
                  })
                )}
              </>
            )}
          </CommandList>
        </Command>
      </CommandDialog>
    </>
  )
}
