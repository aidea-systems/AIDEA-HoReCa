import type { RouteObject } from 'react-router'

import { Menu } from './screens/Menu'
import { Today } from './screens/Today'

/** The screens only AIDEA Cafe has (spec 8.5), under /unit/:unitId. Everything else is a shared module. */
export function cafeRoutes(): RouteObject[] {
  return [
    { index: true, element: <Today /> },
    { path: 'menu', element: <Menu /> },
  ]
}
