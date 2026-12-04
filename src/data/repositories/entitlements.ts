import { SEED_UNITS } from '../seed/organization'
import { changeDisabledModules, delay, getDisabledModuleMap } from '../store'
import { found } from './runtime'

const copy = (map: Record<string, string[]>) => Object.fromEntries(Object.entries(map).map(([unitId, modules]) => [unitId, [...modules]]))

/** Modules switched off, per unit. Everything a pack offers is on until someone switches it off. */
export async function getDisabledModules(): Promise<Record<string, string[]>> {
  await delay()
  return copy(getDisabledModuleMap())
}

/** Administration, Modules: switches a module on or off for one unit (spec 7.5). */
export async function setModuleEnabled(unitId: string, module: string, enabled: boolean): Promise<Record<string, string[]>> {
  await delay()
  found(SEED_UNITS.find((unit) => unit.id === unitId), 'The unit')
  changeDisabledModules((current) => {
    const modules = current[unitId] ?? []
    return { ...current, [unitId]: enabled ? modules.filter((entry) => entry !== module) : [...new Set([...modules, module])] }
  })
  return copy(getDisabledModuleMap())
}
