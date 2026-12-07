import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'

import { getDisabledModules, setModuleEnabled } from '@/data/repositories'

/** Enabled: in navigation. Available: can be switched on. Planned: listed only (spec 8.8). */
export type ModuleState = 'enabled' | 'available' | 'planned'

/** The home screen of a unit is not a module and cannot be switched off. */
export const HOME_MODULE = 'home'

const NONE: Record<string, string[]> = {}
const ENTITLEMENTS_KEY = ['entitlements']

/**
 * Which modules are switched off for which unit (spec 5.3, filter 2). Mutable
 * demo data: Administration > Modules changes it and "Reset demo data" clears it.
 * Everything a pack offers is on until it has been switched off.
 */
export function useDisabledModules(): Record<string, string[]> {
  return useEntitlementsQuery().data ?? NONE
}

/** The same read with its loading and error state, for the screen that edits it. */
export function useEntitlementsQuery() {
  return useQuery({ queryKey: ENTITLEMENTS_KEY, queryFn: getDisabledModules, staleTime: Infinity })
}

/** Switches a module on or off for one unit. The navigation follows at once. */
export function useSetModuleEnabled() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: ({ unitId, module, enabled }: { unitId: string; module: string; enabled: boolean }) =>
      module === HOME_MODULE ? getDisabledModules() : setModuleEnabled(unitId, module, enabled),
    onSuccess: (disabled) => queryClient.setQueryData(ENTITLEMENTS_KEY, disabled),
  })
}

export function isModuleEnabled(disabled: Record<string, string[]>, unitId: string, module: string): boolean {
  return module === HOME_MODULE || !(disabled[unitId] ?? []).includes(module)
}
