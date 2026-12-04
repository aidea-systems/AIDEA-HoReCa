import { addDays, differenceInCalendarDays, format, startOfDay } from 'date-fns'

import { businessDateOf } from '@/core/format/business-day'

import { slug } from '../seed/catalogue'
import { FIRST_NAMES, SURNAMES } from '../seed/reference'
import type { SeedUnit } from '../types/organization'
import type { DemoWorld } from '../types/world'
import { Rng } from './rng'

/** What every generator is handed: the moment, the random source, the world being filled. */
export interface Gen {
  anchor: Date
  today: Date
  rng: Rng
  world: DemoWorld
  /** The next id for a prefix: id('wo', 'HN') gives "wo-HN-0001". */
  id: (prefix: string, code: string) => string
}

export function createGen(anchor: Date, seed: string, world: DemoWorld): Gen {
  const counters = new Map<string, number>()
  return {
    anchor,
    today: startOfDay(anchor),
    rng: new Rng(seed),
    world,
    id: (prefix, code) => {
      const key = `${prefix}-${code}`
      const next = (counters.get(key) ?? 0) + 1
      counters.set(key, next)
      return `${key}-${String(next).padStart(4, '0')}`
    },
  }
}

/* ---------- Time ---------- */

export const dayAt = (today: Date, offset: number): Date => addDays(today, offset)

/** A moment on a day. Hours may be fractional (18.5 is 18:30) and may pass 24 (26 is 02:00 the next day). */
export function atHour(day: Date, hours: number): Date {
  const moment = new Date(day)
  moment.setHours(0, Math.round(hours * 60), 0, 0)
  return moment
}

export const dayKey = (date: Date) => format(date, 'yyyy-MM-dd')
export const offsetOf = (today: Date, date: Date) => differenceInCalendarDays(date, today)
export const minutesBefore = (moment: Date, minutes: number) => new Date(moment.getTime() - minutes * 60_000)
export const hoursBefore = (moment: Date, hours: number) => minutesBefore(moment, hours * 60)
export const hoursBetween = (from: Date, to: Date) => (to.getTime() - from.getTime()) / 3_600_000

/** The business date a unit is in at a moment: Klub Orbita is still in Saturday at 02:00 on Sunday. */
export const businessToday = (unit: SeedUnit, moment: Date) => businessDateOf(moment, unit.businessDay)

/* ---------- Small helpers ---------- */

export const round = (value: number, decimals = 2) => {
  const factor = 10 ** decimals
  return Math.round(value * factor) / factor
}

export const clamp = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value))

export const sum = (values: readonly number[]) => values.reduce((total, value) => total + value, 0)

export function personName(rng: Rng): string {
  return `${rng.pick(FIRST_NAMES)} ${rng.pick(SURNAMES)}`
}

export const emailOf = (name: string, domain: string, suffix = '') => `${slug(name).replace(/-/g, '.')}${suffix}@${domain}`

/** An obviously fictional phone number. */
export const phoneOf = (rng: Rng) => `+385 9${rng.int(1, 9)} 555 ${String(rng.int(0, 9999)).padStart(4, '0')}`

export function unitById(world: DemoWorld, unitId: string): SeedUnit {
  const unit = world.units.find((entry) => entry.id === unitId)
  if (!unit) throw new Error(`Unknown unit: ${unitId}`)
  return unit
}

export const unitsOfCompany = (world: DemoWorld, companyId: string) => world.units.filter((unit) => unit.companyId === companyId)

/** Summer is stronger on the coast. Index is the month, 0 for January. */
export const SEASON = [0.42, 0.42, 0.5, 0.7, 0.95, 1.3, 1.6, 1.65, 1.25, 0.8, 0.5, 0.45]
export const seasonOf = (unit: SeedUnit, date: Date) => (unit.seasonal ? SEASON[date.getMonth()] : 1)
