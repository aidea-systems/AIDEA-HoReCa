import type { RouteObject } from 'react-router'

import { Floor } from './screens/Floor'
import { FoodSafety } from './screens/FoodSafety'
import { Kitchen } from './screens/Kitchen'
import { Menu } from './screens/Menu'
import { Reservations } from './screens/Reservations'
import { Today } from './screens/Today'

/** The industry-only screens of AIDEA Restaurant (spec 8.6), mounted under /unit/:unitId. The shared modules are mounted from the pack's configuration. */
export function restaurantRoutes(): RouteObject[] {
  return [
    { index: true, element: <Today /> },
    { path: 'reservations', element: <Reservations /> },
    { path: 'floor', element: <Floor /> },
    { path: 'menu', element: <Menu /> },
    { path: 'kitchen', element: <Kitchen /> },
    { path: 'food-safety', element: <FoodSafety /> },
  ]
}
