import { useMutation, useQuery } from '@tanstack/react-query'

import { getDisabledModules, setModuleEnabled } from '@/data/repositories'

/** Enabled: in navigation. Available: can be switched on. Planned: listed only (spec 8.8). */
export type ModuleState = 'enabled' | 'available' | 'planned'

/** The home screen of a unit is not a module and cannot be switched off. */
export const HOME_MODULE = 'home'

const NONE: Record<string, string[]> = {}

/**
 * Which modules are switched off for which unit (spec 5.3, filter 2). Mutable
 * demo data: Administration > Modules changes it and "Reset demo data" clears it.
 * Everything a pack offers is on until it has been switched off.
 */
export function useDisabledModules(): Record<string, string[]> {
  const query = useQuery({ queryKey: ['entitlements'], queryFn: getDisabledModules, staleTime: Infinity })
  return query.data ?? NONE
}

/** Switches a module on or off for one unit. The navigation follows. */
export function useSetModuleEnabled() {
  return useMutation({
    mutationFn: ({ unitId, module, enabled }: { unitId: string; module: string; enabled: boolean }) =>
      module === HOME_MODULE ? getDisabledModules() : setModuleEnabled(unitId, module, enabled),
  })
}

export function isModuleEnabled(disabled: Record<string, string[]>, unitId: string, module: string): boolean {
  return module === HOME_MODULE || !(disabled[unitId] ?? []).includes(module)
}
