import { createBrowserRouter, Outlet } from 'react-router'

import { Crash } from './dev/Crash'
import { LazyPatternGallery } from './dev/LazyPatternGallery'
import { NoAccess } from './pages/NoAccess'
import { NotBuiltYet } from './pages/NotBuiltYet'
import { NotFound } from './pages/NotFound'
import { RouteError } from './pages/RouteError'
import { AdminIndex, CompanyRoute, RequireAdmin, RequireGroup, RootRedirect } from './routes/guards'
import { LoginPending } from './routes/LoginPending'
import { UnitApp } from './routes/UnitApp'
import { AppShell } from './shell/AppShell'

const GROUP_CONTEXT = 'Navela Group · Group layer'
const ADMIN_CONTEXT = 'Navela Group · Administration'

/**
 * Routes per spec 5.4. Deep links work on reload because the context is read
 * from the URL. Screens that later phases build render NotBuiltYet for now.
 */
export const router = createBrowserRouter([
  { path: '/login', element: <LoginPending />, errorElement: <RouteError standalone /> },
  {
    // Internal gallery of the shared patterns. Removed from the production build in Phase 7.
    path: '/dev/patterns',
    errorElement: <RouteError standalone />,
    element: <LazyPatternGallery />,
  },
  {
    element: <AppShell />,
    errorElement: <RouteError standalone />,
    children: [
      {
        // A screen that throws is caught here, inside the shell, so navigation stays usable.
        element: <Outlet />,
        errorElement: <RouteError />,
        children: [
          { path: '/', element: <RootRedirect /> },

          { path: '/group', element: <RequireGroup screen="portfolio"><NotBuiltYet title="Portfolio" context={GROUP_CONTEXT} phase={2} /></RequireGroup> },
          { path: '/group/compare', element: <RequireGroup screen="compare"><NotBuiltYet title="Compare" context={GROUP_CONTEXT} phase={2} /></RequireGroup> },
          { path: '/group/exceptions', element: <RequireGroup screen="exceptions"><NotBuiltYet title="Exceptions" context={GROUP_CONTEXT} phase={2} /></RequireGroup> },
          { path: '/group/companies/:companyId', element: <CompanyRoute /> },

          { path: '/unit/:unitId/*', element: <UnitApp /> },

          { path: '/admin', element: <AdminIndex /> },
          { path: '/admin/organization', element: <RequireAdmin screen="organization"><NotBuiltYet title="Organization" context={ADMIN_CONTEXT} phase={2} /></RequireAdmin> },
          { path: '/admin/users', element: <RequireAdmin screen="users"><NotBuiltYet title="Users and roles" context={ADMIN_CONTEXT} phase={2} /></RequireAdmin> },
          { path: '/admin/modules', element: <RequireAdmin screen="modules"><NotBuiltYet title="Modules" context={ADMIN_CONTEXT} phase={2} /></RequireAdmin> },
          { path: '/admin/integrations', element: <RequireAdmin screen="integrations"><NotBuiltYet title="Integrations" context={ADMIN_CONTEXT} phase={2} /></RequireAdmin> },

          { path: '/no-access', element: <NoAccess /> },
          { path: '/dev/crash', element: <Crash /> },
          { path: '*', element: <NotFound /> },
        ],
      },
    ],
  },
])
