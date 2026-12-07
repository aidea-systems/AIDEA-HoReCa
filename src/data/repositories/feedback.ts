import { addDays } from 'date-fns'

import { weekStart } from '@/core/format/dates'

import type { FeedbackEntry } from '../types/shared'
import { found, read, unitOf, write } from './runtime'

const DAY = 86_400_000

/* ---------- Views ---------- */

export interface FeedbackEntryView {
  id: string
  at: Date
  rating: 1 | 2 | 3 | 4 | 5
  source: 'survey' | 'review site' | 'direct' | 'email'
  category: string
  /** Service period, event or department, depending on the industry. */
  dimension: string
  text: string
  status: 'open' | 'replied' | 'closed'
  /** Who wrote it. Present only for a reader who may see personal guest data. */
  personName?: string
}

export interface FeedbackOverviewView {
  days: number
  /** 1 to 5. null when nobody rated the unit in the period. */
  average: number | null
  count: number
  previousAverage: number | null
  /** Oldest first. A week without ratings has a null average. */
  weeks: { weekStart: Date; average: number | null; count: number }[]
  /** How many ratings of each value, 5 first. */
  distribution: { rating: number; count: number }[]
  /** Ratings of 3 or lower by what they are about, most frequent first. */
  complaints: { category: string; count: number; share: number }[]
  dimensions: { dimension: string; average: number; count: number }[]
  /** Low ratings nobody has answered yet. */
  open: number
  calculatedAt: Date
}

/* ---------- Reads ---------- */

const averageOf = (entries: FeedbackEntry[]) => (entries.length > 0 ? entries.reduce((total, entry) => total + entry.rating, 0) / entries.length : null)

/** Ratings of the last `days` days: the trend by week, what complaints are about, and how each dimension scores. */
export function getFeedbackOverview(unitId: string, days = 90): Promise<FeedbackOverviewView> {
  return read((world, { asOf }) => {
    unitOf(world, unitId)
    const all = world.feedback.filter((entry) => entry.unitId === unitId && entry.at <= asOf)
    const since = asOf.getTime() - days * DAY
    const current = all.filter((entry) => entry.at.getTime() >= since)
    const previous = all.filter((entry) => entry.at.getTime() < since && entry.at.getTime() >= since - days * DAY)

    const weeks: FeedbackOverviewView['weeks'] = []
    for (let monday = weekStart(new Date(since)); monday <= asOf; monday = addDays(monday, 7)) {
      const end = addDays(monday, 7)
      const inWeek = current.filter((entry) => entry.at >= monday && entry.at < end)
      weeks.push({ weekStart: monday, average: averageOf(inWeek), count: inWeek.length })
    }

    const low = current.filter((entry) => entry.rating <= 3)
    const byCategory = new Map<string, number>()
    for (const entry of low) byCategory.set(entry.category, (byCategory.get(entry.category) ?? 0) + 1)
    const byDimension = new Map<string, FeedbackEntry[]>()
    for (const entry of current) byDimension.set(entry.dimension, [...(byDimension.get(entry.dimension) ?? []), entry])

    return {
      days,
      average: averageOf(current),
      count: current.length,
      previousAverage: averageOf(previous),
      weeks,
      distribution: [5, 4, 3, 2, 1].map((rating) => ({ rating, count: current.filter((entry) => entry.rating === rating).length })),
      complaints: [...byCategory].map(([category, count]) => ({ category, count, share: low.length > 0 ? count / low.length : 0 })).sort((a, b) => b.count - a.count),
      dimensions: [...byDimension].map(([dimension, entries]) => ({ dimension, average: averageOf(entries) ?? 0, count: entries.length })).sort((a, b) => a.average - b.average),
      open: all.filter((entry) => entry.status === 'open').length,
      calculatedAt: asOf,
    }
  })
}

/** Feedback entries of a unit, newest first. Names are left out unless the reader may see personal guest data. */
export function listFeedback(unitId: string, options: { includePersonal: boolean }): Promise<FeedbackEntryView[]> {
  return read((world) => {
    unitOf(world, unitId)
    const names = options.includePersonal ? new Map(world.people.filter((person) => person.unitId === unitId).map((person) => [person.id, person.name])) : new Map<string, string>()
    return world.feedback
      .filter((entry) => entry.unitId === unitId)
      .sort((a, b) => b.at.getTime() - a.at.getTime())
      .map((entry) => ({
        id: entry.id,
        at: entry.at,
        rating: entry.rating,
        source: entry.source,
        category: entry.category,
        dimension: entry.dimension,
        text: entry.text,
        status: entry.status,
        personName: entry.personId ? names.get(entry.personId) : undefined,
      }))
  })
}

/* ---------- Demo actions ---------- */

/** Marks a feedback entry as answered, or closes it. */
export function setFeedbackStatus(entryId: string, status: 'replied' | 'closed'): Promise<void> {
  return write((world) => {
    found(world.feedback.find((entry) => entry.id === entryId), 'The feedback entry').status = status
  })
}
