import type { ReactNode } from 'react'
import { Navigate, useParams } from 'react-router'

import { useAccess, type AdminScreen, type GroupScreen } from '@/core/access'
import { useOrg } from '@/core/context'

import { NoAccess } from '../pages/NoAccess'
import { NotBuiltYet } from '../pages/NotBuiltYet'
import { NotFound } from '../pages/NotFound'

/** "/" sends each persona to where the spec says they land (section 6). */
export function RootRedirect() {
  const access = useAccess()
  return <Navigate to={access.home()} replace />
}

export function RequireGroup({ screen, children }: { screen: Exclude<GroupScreen, 'company'>; children: ReactNode }) {
  const access = useAccess()
  return access.canOpenGroup(screen) ? children : <NoAccess />
}

export function CompanyRoute() {
  const { companyId = '' } = useParams()
  const org = useOrg()
  const access = useAccess()
  const company = org.byId.get(companyId)
  if (company?.kind !== 'company') return <NotFound />
  if (!access.canOpenGroup('company', company.id)) return <NoAccess />
  return <NotBuiltYet title={company.name} context={`${org.root.name} · Company`} phase={2} />
}

export function RequireAdmin({ screen, children }: { screen: AdminScreen; children: ReactNode }) {
  const access = useAccess()
  return access.canOpenAdmin(screen) ? children : <NoAccess />
}

const ADMIN_SCREENS: AdminScreen[] = ['organization', 'users', 'modules', 'integrations']

/** /admin opens the first administration screen the persona may see. */
export function AdminIndex() {
  const access = useAccess()
  const first = ADMIN_SCREENS.find((screen) => access.canOpenAdmin(screen))
  return first ? <Navigate to={`/admin/${first}`} replace /> : <NoAccess />
}
