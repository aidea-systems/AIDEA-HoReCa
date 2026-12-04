import { changeWorld, delay, getWorld, storeNow } from '../store'
import type { DemoWorld } from '../types/world'

/**
 * Every repository function goes through one of these two. Both wait the
 * artificial delay first, so loading states are real (spec 7.1).
 */

export interface Moment {
  /** The moment the sample data describes. "Today", "overdue" and "tonight" are judged against it. */
  asOf: Date
  /** The demo clock right now: the time a demo action is stamped with. */
  now: Date
}

const momentOf = (world: DemoWorld): Moment => {
  const now = storeNow()
  return { asOf: world.anchor, now: now < world.anchor ? world.anchor : now }
}

/**
 * A read of the seed itself: the organization and the personas. It does not
 * need the generated world, so the shell can draw before that has been built.
 */
export async function readSeed<T>(query: () => T): Promise<T> {
  await delay()
  return query()
}

/** A read: answers from the world as it is now. */
export async function read<T>(query: (world: DemoWorld, moment: Moment) => T): Promise<T> {
  await delay()
  const world = getWorld()
  return query(world, momentOf(world))
}

/** A demo action: changes the world, and every screen reads again. */
export async function write<T>(action: (world: DemoWorld, moment: Moment) => T): Promise<T> {
  await delay()
  return changeWorld((world) => action(world, momentOf(world)))
}

/** Thrown when a screen asks for a record that does not exist. The screen shows its error state. */
export class NotFoundError extends Error {
  constructor(what: string) {
    super(`${what} was not found in the sample data.`)
    this.name = 'NotFoundError'
  }
}

/** Thrown when a demo action cannot be carried out as asked. The message is written for the user. */
export class ActionError extends Error {
  constructor(message: string) {
    super(message)
    this.name = 'ActionError'
  }
}

export function found<T>(value: T | undefined | null, what: string): T {
  if (value === undefined || value === null) throw new NotFoundError(what)
  return value
}

export const unitOf = (world: DemoWorld, unitId: string) => found(world.units.find((unit) => unit.id === unitId), 'The unit')

export const sumOf = <T>(list: readonly T[], value: (entry: T) => number) => list.reduce((total, entry) => total + value(entry), 0)

export const sameDay = (a: Date, b: Date) => a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth() && a.getDate() === b.getDate()

export const round2 = (value: number) => Math.round(value * 100) / 100
