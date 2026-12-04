import { createStore } from 'zustand'

import { demoNow } from '@/core/format/clock'

import { buildWorld } from '../generators/world'
import type { DemoWorld } from '../types/world'

/**
 * The demo store (spec 7.1): everything the demo knows, in memory. It is built
 * from the seed the first time something reads it, changed by demo actions, and
 * built again by "Reset demo data". Nothing is saved: reloading the page starts over.
 *
 * Only the repositories touch this file.
 */
interface DemoState {
  /** Built on first use: generating it takes a moment, and the shell should not wait for it. */
  world: DemoWorld | null
  /** Modules switched off, per unit (Administration, Modules). */
  disabledModules: Record<string, string[]>
  /** Goes up with every change, so the application knows to read again. */
  version: number
}

const store = createStore<DemoState>(() => ({ world: null, disabledModules: {}, version: 0 }))

let clock: () => Date = demoNow
let latency: [min: number, max: number] = [150, 400]

/** For tests: a fixed clock and no waiting. */
export function configureDemoStore(options: { clock?: () => Date; latency?: [min: number, max: number] }): void {
  if (options.clock) clock = options.clock
  if (options.latency) latency = options.latency
}

/** The demo clock, as the store sees it. */
export const storeNow = () => clock()

/** The world, built on first use for the moment the demo clock shows. */
export function getWorld(): DemoWorld {
  const current = store.getState().world
  if (current) return current
  const world = buildWorld(clock())
  // The first build is not a change: the version stays.
  store.setState({ world })
  return world
}

/**
 * Applies a demo action. The records are changed in place and the version goes
 * up; screens never hold on to records, they read views through the repositories.
 */
export function changeWorld<T>(action: (world: DemoWorld) => T): T {
  const world = getWorld()
  const result = action(world)
  store.setState({ world, version: store.getState().version + 1 })
  return result
}

/** Modules switched off, per unit. */
export const getDisabledModuleMap = (): Record<string, string[]> => store.getState().disabledModules

export function changeDisabledModules(update: (current: Record<string, string[]>) => Record<string, string[]>): void {
  store.setState({ disabledModules: update(store.getState().disabledModules), version: store.getState().version + 1 })
}

/**
 * "Reset demo data": throws every change away. The seed is built again, for the
 * current moment, the next time something reads it.
 */
export function resetWorld(): void {
  store.setState({ world: null, disabledModules: {}, version: store.getState().version + 1 })
}

/** Calls back after every demo action and after a reset. */
export function subscribeToWorld(listener: () => void): () => void {
  return store.subscribe((state, previous) => {
    if (state.version !== previous.version) listener()
  })
}

/** An id for a record a demo action creates. */
export function nextId(world: DemoWorld, prefix: string): string {
  world.sequence += 1
  return `${prefix}-new-${world.sequence}`
}

/** Artificial latency, so loading states are real (spec 7.1): 150 to 400 ms. */
export function delay(): Promise<void> {
  const [min, max] = latency
  if (max <= 0) return Promise.resolve()
  const ms = min + Math.floor(Math.random() * (max - min))
  return new Promise((resolve) => setTimeout(resolve, ms))
}
