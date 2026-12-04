import type { Person, Segment } from '../types/shared'
import type { DemoWorld } from '../types/world'

const DAY = 86_400_000

/** Spend that puts a person in the top tenth of their unit. */
export function highSpendThreshold(people: Person[]): number {
  if (people.length === 0) return Infinity
  const sorted = people.map((person) => person.totalSpend).sort((a, b) => b - a)
  return sorted[Math.floor(sorted.length / 10)] ?? Infinity
}

export function inSegment(person: Person, test: Segment['test'], now: Date, threshold: number): boolean {
  const sinceLast = (now.getTime() - person.lastVisitAt.getTime()) / DAY
  switch (test) {
    case 'regular':
      return person.visits >= 5 && sinceLast <= 30
    case 'new':
      return (now.getTime() - person.since.getTime()) / DAY <= 30
    case 'lapsed':
      return person.visits >= 2 && sinceLast > 60
    case 'high-spend':
      return person.totalSpend >= threshold
    case 'birthday':
      return person.birthMonth === now.getMonth() + 1
    case 'vip':
      return person.vip
    case 'consented':
      return person.consent.email
  }
}

/** The people of a unit that a segment's rule selects right now. */
export function segmentMembers(world: DemoWorld, segment: Segment, now: Date): Person[] {
  const people = world.people.filter((person) => person.unitId === segment.unitId)
  const threshold = highSpendThreshold(people)
  return people.filter((person) => inSegment(person, segment.test, now, threshold))
}
