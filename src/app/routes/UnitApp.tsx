import { useMemo } from 'react'
import { Navigate, useParams, useRoutes } from 'react-router'

import { rolesAt, useAccess } from '@/core/access'
import { isUnitNode, scopeOf, unitDisplayName, useOrg, type OrgNodeView } from '@/core/context'
import { usePacks, type IndustryPack, type NavItem } from '@/core/packs'
import { useTerms } from '@/core/terminology'
import { moduleRoutes } from '@/modules/routes'

import { NoAccess } from '../pages/NoAccess'
import { NotBuiltYet } from '../pages/NotBuiltYet'
import { NotFound } from '../pages/NotFound'

/** Shared module slugs (spec 5.4). They exist since Phase 3 and open once the unit's pack configures them; the rest follow their industry. */
const SHARED_MODULES = new Set([
  'inventory', 'procurement', 'recipes', 'team', 'maintenance', 'guests',
  'marketing', 'tasks', 'finance', 'analytics', 'reports', 'feedback',
])
const INDUSTRY_PHASE: Record<IndustryPack['id'], number> = { cafe: 3, restaurant: 4, hotel: 5, nightclub: 6 }

function PendingScreen({ unit, pack, item }: { unit: OrgNodeView; pack: IndustryPack; item: NavItem }) {
  const org = useOrg()
  const access = useAccess()
  const t = useTerms()
  const scope = scopeOf(org, unit.id)
  const roles = scope ? rolesAt(access.persona, scope).map((role) => role.label) : []
  const facts = [
    { label: 'Application', value: pack.label },
    { label: t('location'), value: unitDisplayName(org, unit) },
    { label: 'Your role here', value: roles.join(', ') || 'None' },
    { label: 'Module', value: item.module },
    { label: 'Data category', value: item.category },
    { label: 'Words in this application', value: `${t('person')}, ${t('item')}, ${t('utilization')}` },
  ]
  return (
    <NotBuiltYet
      title={item.label}
      context={`${unitDisplayName(org, unit)} · ${pack.label}`}
      phase={SHARED_MODULES.has(item.module) ? 3 : INDUSTRY_PHASE[pack.id]}
    >
      <dl data-slot="context-check" className="grid gap-x-6 gap-y-3 rounded-lg border border-border bg-surface p-4 sm:grid-cols-2 lg:grid-cols-3">
        {facts.map((fact) => (
          <div key={fact.label}>
            <dt className="text-xs text-muted-foreground">{fact.label}</dt>
            <dd className="text-base text-foreground">{fact.value}</dd>
          </div>
        ))}
      </dl>
    </NotBuiltYet>
  )
}

function UnitRoutes({ unit, pack, item }: { unit: OrgNodeView; pack: IndustryPack; item: NavItem }) {
  // Industry-only screens come from the pack; the shared modules are mounted with the
  // pack's configuration. A screen of an application that is not built yet says so.
  const routes = useMemo(() => [...pack.routes, ...moduleRoutes(pack.modules)], [pack])
  return useRoutes([...routes, { path: '*', element: <PendingScreen unit={unit} pack={pack} item={item} /> }])
}

/**
 * /unit/:unitId/* — opens the unit's industry application. The unit decides the
 * pack; the pack, the unit's modules, the persona's role and their permissions
 * decide whether the path may be opened (spec 5.3).
 */
export function UnitApp() {
  const { unitId = '', '*': subpath = '' } = useParams()
  const org = useOrg()
  const packs = usePacks()
  const access = useAccess()

  const unit = org.byId.get(unitId)
  if (!isUnitNode(unit)) return <NotFound />

  const landing = access.unitLanding(unit.id)
  if (!landing) return <NoAccess />

  const pack = packs[unit.industry]
  const item = access.navItemAt(unit.id, subpath)
  if (!item) return <NotFound />

  if (!access.canOpenUnitPath(unit.id, subpath)) {
    // The unit's own address is how a unit is opened. A role without the home
    // screen (Receptionist, Housekeeper, Host) is taken to where it lands.
    if (subpath === '') return <Navigate to={landing} replace />
    return <NoAccess />
  }

  return <UnitRoutes key={unit.id} unit={unit} pack={pack} item={item} />
}
