import type { RouteObject } from 'react-router'

import type { ModuleConfig } from '@/core/packs'

import { Analytics } from './analytics/Analytics'
import { Feedback } from './feedback/Feedback'
import { Finance } from './finance/Finance'
import { Guests } from './guests/Guests'
import { Inventory } from './inventory/Inventory'
import { StockCountFlow } from './inventory/StockCountFlow'
import { Maintenance } from './maintenance/Maintenance'
import { Marketing } from './marketing/Marketing'
import { Procurement } from './procurement/Procurement'
import { Suppliers } from './procurement/Suppliers'
import { Recipes } from './recipes/Recipes'
import { Reports } from './reports/Reports'
import { ReportView } from './reports/ReportView'
import { Tasks } from './tasks/Tasks'
import { Employees } from './team/Employees'
import { Schedule } from './team/Schedule'

/**
 * The routes of the shared modules for one application, under /unit/:unitId.
 * A module is mounted when the pack configures it, and it receives that
 * configuration and nothing else: the paths are the same in every industry
 * (spec 5.4).
 */
export function moduleRoutes(config: ModuleConfig): RouteObject[] {
  const routes: RouteObject[] = []
  if (config.analytics) routes.push({ path: 'analytics', element: <Analytics config={config.analytics} /> })
  if (config.inventory) {
    routes.push({ path: 'inventory', element: <Inventory config={config.inventory} /> }, { path: 'inventory/count', element: <StockCountFlow config={config.inventory} /> })
  }
  if (config.recipes) routes.push({ path: 'recipes', element: <Recipes config={config.recipes} /> })
  if (config.procurement) {
    routes.push({ path: 'procurement', element: <Procurement config={config.procurement} /> }, { path: 'procurement/suppliers', element: <Suppliers /> })
  }
  if (config.team) {
    routes.push({ path: 'team', element: <Employees config={config.team} /> }, { path: 'team/schedule', element: <Schedule config={config.team} /> })
  }
  if (config.maintenance) routes.push({ path: 'maintenance', element: <Maintenance config={config.maintenance} /> })
  if (config.guests) routes.push({ path: 'guests', element: <Guests config={config.guests} /> })
  if (config.marketing) routes.push({ path: 'marketing', element: <Marketing config={config.marketing} /> })
  if (config.tasks) routes.push({ path: 'tasks', element: <Tasks config={config.tasks} /> })
  if (config.finance) routes.push({ path: 'finance', element: <Finance config={config.finance} /> })
  if (config.reports) {
    routes.push({ path: 'reports', element: <Reports config={config.reports} /> }, { path: 'reports/:reportId', element: <ReportView config={config.reports} /> })
  }
  if (config.feedback) routes.push({ path: 'feedback', element: <Feedback config={config.feedback} /> })
  return routes
}
