import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import type { ReactNode } from 'react'

import { PackProvider } from '@/core/packs'
import { onDemoDataChanged } from '@/data/repositories'
import { Toaster } from '@/design/ui/sonner'
import { TooltipProvider } from '@/design/ui/tooltip'

import { PACKS } from './packs'

/**
 * TanStack Query sits over the mock repositories. No retries: a failing
 * repository in this demo is deliberate, and the error state should show at once.
 */
const queryClient = new QueryClient({
  defaultOptions: {
    queries: { retry: false, refetchOnWindowFocus: false, staleTime: 30_000 },
  },
})

/**
 * Every demo action changes the sample data in memory. Reading everything on
 * screen again is what makes "every screen that shows the same record" follow (spec 7.5).
 */
onDemoDataChanged(() => void queryClient.invalidateQueries())

export function Providers({ children }: { children: ReactNode }) {
  return (
    <QueryClientProvider client={queryClient}>
      <PackProvider packs={PACKS}>
        <TooltipProvider delayDuration={300}>
          {children}
          <Toaster position="bottom-right" />
        </TooltipProvider>
      </PackProvider>
    </QueryClientProvider>
  )
}
