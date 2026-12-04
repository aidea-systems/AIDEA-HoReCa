import { lazy, Suspense } from 'react'

import { LoadingRegion, Skeleton } from '@/design/patterns'

const PatternGallery = lazy(() => import('./PatternGallery'))

/** Loads the gallery on demand, so it stays out of the main bundle. */
export function LazyPatternGallery() {
  return (
    <Suspense
      fallback={
        <LoadingRegion label="Loading the pattern gallery" className="space-y-4 p-6">
          <Skeleton className="h-8 w-64" />
          <Skeleton className="h-64 w-full" />
        </LoadingRegion>
      }
    >
      <PatternGallery />
    </Suspense>
  )
}
