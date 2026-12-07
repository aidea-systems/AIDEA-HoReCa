import { createBrowserRouter, Outlet } from 'react-router'

import { Integrations, Modules, Organization, Users } from '@/apps/admin'
import { Compare, Exceptions, Portfolio } from '@/apps/group'

import { Crash } from './dev/Crash'
import { LazyPatternGallery } from './dev/LazyPatternGallery'
import { NoAccess } from './pages/NoAccess'
import { NotFound } from './pages/NotFound'
import { RouteError } from './pages/RouteError'
import { SignIn } from './pages/SignIn'
import { AdminIndex, CompanyRoute, RequireAdmin, RequireGroup, RootRedirect } from './routes/guards'
import { UnitApp } from './routes/UnitApp'
import { AppShell } from './shell/AppShell'

/**
 * Routes per spec 5.4. Deep links work on reload because the context is read
 * from the URL. The group layer and Administration are built; the screens of a
 * unit arrive with the later phases and render NotBuiltYet until then.
 */
export const router = createBrowserRouter([
  { path: '/login', element: <SignIn />, errorElement: <RouteError standalone /> },
  {
    // Internal gallery of the shared patterns. Removed from the production build in Phase 7.
    path: '/dev/patterns',
    errorElement: <RouteError standalone />,
    element: <LazyPatternGallery />,
  },
  {
    // Everything below needs someone to be signed in: the shell sends the rest to /login.
    element: <AppShell />,
    errorElement: <RouteError standalone />,
    children: [
      {
        // A screen that throws is caught here, inside the shell, so navigation stays usable.
        element: <Outlet />,
        errorElement: <RouteError />,
        children: [
          { path: '/', element: <RootRedirect /> },

          { path: '/group', element: <RequireGroup screen="portfolio"><Portfolio /></RequireGroup> },
          { path: '/group/compare', element: <RequireGroup screen="compare"><Compare /></RequireGroup> },
          { path: '/group/exceptions', element: <RequireGroup screen="exceptions"><Exceptions /></RequireGroup> },
          { path: '/group/companies/:companyId', element: <CompanyRoute /> },

          { path: '/unit/:unitId/*', element: <UnitApp /> },

          { path: '/admin', element: <AdminIndex /> },
          { path: '/admin/organization', element: <RequireAdmin screen="organization"><Organization /></RequireAdmin> },
          { path: '/admin/users', element: <RequireAdmin screen="users"><Users /></RequireAdmin> },
          { path: '/admin/modules', element: <RequireAdmin screen="modules"><Modules /></RequireAdmin> },
          { path: '/admin/integrations', element: <RequireAdmin screen="integrations"><Integrations /></RequireAdmin> },

          { path: '/no-access', element: <NoAccess /> },
          { path: '/dev/crash', element: <Crash /> },
          { path: '*', element: <NotFound /> },
        ],
      },
    ],
  },
])
