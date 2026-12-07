import { useQuery } from '@tanstack/react-query'
import { useMemo } from 'react'

import { useAccess } from '@/core/access'
import { useOrg } from '@/core/context'
import { usePacks } from '@/core/packs'
import type { AsyncStatus } from '@/design/patterns'
import { getGroupPerformance, listExceptions } from '@/data/repositories'

import { resolveException, type OpenException } from './exceptions'

/** The common measures of every unit, with the companies and the group consolidated. */
export function useGroupPerformance() {
  return useQuery({ queryKey: ['group', 'performance'], queryFn: getGroupPerformance })
}

export interface OpenExceptions {
  status: AsyncStatus
  /** What this persona may see, most severe first. */
  entries: OpenException[]
  retry: () => void
}

/**
 * The exceptions feed, filtered to what the persona may see and resolved to
 * links. Pass `enabled: false` for a persona who sees no operational data, so
 * nothing is read on their behalf.
 */
export function useOpenExceptions(enabled = true): OpenExceptions {
  const access = useAccess()
  const org = useOrg()
  const packs = usePacks()
  const query = useQuery({ queryKey: ['exceptions'], queryFn: () => listExceptions(), enabled })
  const entries = useMemo(
    () => (query.data ?? []).flatMap((entry) => resolveException(entry, access, org, packs) ?? []),
    [query.data, access, org, packs],
  )
  return {
    status: !enabled ? 'empty' : query.isPending ? 'loading' : query.isError ? 'error' : 'ready',
    entries,
    retry: () => void query.refetch(),
  }
}
