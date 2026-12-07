import type { RouteObject } from 'react-router'

import { FrontDesk } from './screens/FrontDesk'
import { GuestBill } from './screens/GuestBill'
import { Housekeeping } from './screens/Housekeeping'
import { Linen } from './screens/Linen'
import { Reservations } from './screens/Reservations'
import { Revenue } from './screens/Revenue'
import { RoomStandards } from './screens/RoomStandards'
import { Rooms } from './screens/Rooms'
import { Today } from './screens/Today'

/**
 * The industry-only screens of AIDEA Hotel (spec 8.4), mounted under
 * /unit/:unitId. The shared modules are mounted from the pack's configuration.
 * The hotel has no food-and-beverage screens of its own: its outlets open the
 * Restaurant and Cafe applications.
 */
export function hotelRoutes(): RouteObject[] {
  return [
    { index: true, element: <Today /> },
    { path: 'front-desk', element: <FrontDesk /> },
    { path: 'reservations', element: <Reservations /> },
    { path: 'reservations/:reservationId/bill', element: <GuestBill /> },
    { path: 'rooms', element: <Rooms /> },
    { path: 'housekeeping', element: <Housekeeping /> },
    { path: 'room-standards', element: <RoomStandards /> },
    { path: 'linen', element: <Linen /> },
    { path: 'revenue', element: <Revenue /> },
  ]
}
