import type { RouteObject } from 'react-router'

import { BarMenu } from './screens/BarMenu'
import { EventPage } from './screens/EventPage'
import { Events } from './screens/Events'
import { GuestLists } from './screens/GuestLists'
import { Promoters } from './screens/Promoters'
import { Security } from './screens/Security'
import { Ticketing } from './screens/Ticketing'
import { Tonight } from './screens/Tonight'
import { Vip } from './screens/Vip'

/**
 * The industry-only screens of AIDEA Nightclub (spec 8.7), mounted under
 * /unit/:unitId. The shared modules are mounted from the pack's configuration:
 * stock per bar with event allocation, event shifts, event profitability.
 */
export function nightclubRoutes(): RouteObject[] {
  return [
    { index: true, element: <Tonight /> },
    { path: 'events', element: <Events /> },
    { path: 'events/:eventId', element: <EventPage /> },
    { path: 'guest-lists', element: <GuestLists /> },
    { path: 'vip', element: <Vip /> },
    { path: 'promoters', element: <Promoters /> },
    { path: 'ticketing', element: <Ticketing /> },
    { path: 'security', element: <Security /> },
    { path: 'menu', element: <BarMenu /> },
  ]
}
