import { formatDayMonth, formatTime } from '@/core/format/dates'

import { highSpendThreshold, inSegment } from '../domain/segments'
import type { Campaign, Person, Segment } from '../types/shared'
import type { DemoWorld } from '../types/world'
import { found, read, round2, unitOf } from './runtime'

const DAY = 86_400_000

/* ---------- Views ---------- */

export interface PersonView {
  id: string
  name: string
  email: string
  phone: string
  city: string
  country: string
  since: Date
  visits: number
  lastVisitAt: Date
  totalSpend: number
  /** Total spend divided by visits. */
  averageSpend: number
  vip: boolean
  /** 1 to 12. */
  birthMonth: number
  consent: { email: boolean; sms: boolean }
  tags: string[]
  /** Names of the segments the person is in now. */
  segments: string[]
  /** Dietary and similar notes. Present only for a reader who may see sensitive guest data. */
  sensitiveNote?: string
}

export interface PersonTimelineEntryView {
  id: string
  kind: 'visit' | 'stay' | 'attendance' | 'feedback' | 'campaign' | 'note' | 'reservation'
  at: Date
  title: string
  detail?: string
  /** A short figure: an amount, a rating. */
  meta?: string
  sensitive?: boolean
}

export interface PersonProfileView extends PersonView {
  /** Newest first. */
  timeline: PersonTimelineEntryView[]
  /** How many of the person's visits the timeline shows. */
  visitsShown: number
}

export interface SegmentView {
  id: string
  name: string
  rule: string
  members: number
  /** Share of the unit's people, 0 to 1. */
  share: number
  averageSpend: number
  reachableByEmail: number
  reachableBySms: number
}

export interface CampaignView {
  id: string
  name: string
  type: string
  channel: 'email' | 'sms'
  status: 'draft' | 'scheduled' | 'sent'
  segment: { id: string; name: string; rule: string }
  /** People in the segment who agreed to the channel. */
  audience: number
  createdAt: Date
  sentAt?: Date
  scheduledAt?: Date
  subject: string
  message: string
  delivered: number
  opened: number
  clicked: number
  converted: number
  /** Revenue attributed to the campaign. An estimate. */
  revenue: number
  /** Converted as a share of delivered, 0 to 1. null before sending. */
  conversionRate: number | null
}

/* ---------- Helpers ---------- */

const peopleOf = (world: DemoWorld, unitId: string) => world.people.filter((person) => person.unitId === unitId)
const segmentsOf = (world: DemoWorld, unitId: string) => world.segments.filter((segment) => segment.unitId === unitId)

function personViewer(world: DemoWorld, unitId: string, now: Date, includeSensitive: boolean): (person: Person) => PersonView {
  const segments = segmentsOf(world, unitId)
  const threshold = highSpendThreshold(peopleOf(world, unitId))
  return (person) => ({
    id: person.id,
    name: person.name,
    email: person.email,
    phone: person.phone,
    city: person.city,
    country: person.country,
    since: person.since,
    visits: person.visits,
    lastVisitAt: person.lastVisitAt,
    totalSpend: person.totalSpend,
    averageSpend: person.visits > 0 ? round2(person.totalSpend / person.visits) : 0,
    vip: person.vip,
    birthMonth: person.birthMonth,
    consent: { ...person.consent },
    // The tag that says a sensitive note exists is itself sensitive.
    tags: includeSensitive ? [...person.tags] : person.tags.filter((tag) => tag !== 'Dietary note'),
    segments: segments.filter((segment) => inSegment(person, segment.test, now, threshold)).map((segment) => segment.name),
    sensitiveNote: includeSensitive ? person.sensitiveNote : undefined,
  })
}

/**
 * The visits behind a person's totals. The sample data keeps a count, a first
 * and a last visit and a total: the most recent visits are spread between those
 * dates at the average spend, so the timeline agrees with the profile.
 */
function visitsOf(person: Person, limit: number): PersonTimelineEntryView[] {
  const count = Math.min(person.visits, limit)
  if (count === 0) return []
  const span = Math.max(0, person.lastVisitAt.getTime() - person.since.getTime())
  const gap = person.visits > 1 ? span / (person.visits - 1) : 0
  const average = person.totalSpend / person.visits
  return Array.from({ length: count }, (_, index) => {
    // The same person always shows the same visits: the wobble comes from the index, not from chance.
    const wobble = 0.82 + (((index * 37 + person.name.length * 11) % 37) / 100)
    return {
      id: `${person.id}:visit:${index}`,
      kind: 'visit' as const,
      at: new Date(person.lastVisitAt.getTime() - index * gap),
      title: 'Visit',
      meta: `${round2(average * wobble).toFixed(2)} EUR`,
    }
  })
}

function toCampaignView(world: DemoWorld, campaign: Campaign): CampaignView {
  const segment = world.segments.find((entry) => entry.id === campaign.segmentId)
  return {
    id: campaign.id,
    name: campaign.name,
    type: campaign.type,
    channel: campaign.channel,
    status: campaign.status,
    segment: { id: campaign.segmentId, name: segment?.name ?? 'Segment', rule: segment?.rule ?? '' },
    audience: campaign.audience,
    createdAt: campaign.createdAt,
    sentAt: campaign.sentAt,
    scheduledAt: campaign.scheduledAt,
    subject: campaign.subject,
    message: campaign.message,
    delivered: campaign.delivered,
    opened: campaign.opened,
    clicked: campaign.clicked,
    converted: campaign.converted,
    revenue: campaign.revenue,
    conversionRate: campaign.status === 'sent' && campaign.delivered > 0 ? campaign.converted / campaign.delivered : null,
  }
}

/* ---------- Reads ---------- */

/**
 * The people a unit knows: guests or customers, whatever the industry calls
 * them. Sensitive notes are left out unless the reader may see them: pass what
 * core/access says about the guest-sensitive category.
 */
export function listPeople(unitId: string, options: { includeSensitive: boolean }): Promise<PersonView[]> {
  return read((world, { asOf }) => {
    unitOf(world, unitId)
    return peopleOf(world, unitId)
      .map(personViewer(world, unitId, asOf, options.includeSensitive))
      .sort((a, b) => b.lastVisitAt.getTime() - a.lastVisitAt.getTime())
  })
}

/** One person with everything that happened with them, newest first. */
export function getPerson(personId: string, options: { includeSensitive: boolean }): Promise<PersonProfileView> {
  return read((world, { asOf }) => {
    const person = found(world.people.find((entry) => entry.id === personId), 'The person')
    const view = personViewer(world, person.unitId, asOf, options.includeSensitive)(person)
    // Where stays are on record they are shown as they were; only the visits before the records are spread out.
    const stays: PersonTimelineEntryView[] = []
    const rooms = world.hotels[person.unitId]
    for (const reservation of rooms?.reservations ?? []) {
      if (reservation.personId !== person.id) continue
      const nights = Math.round((reservation.departure.getTime() - reservation.arrival.getTime()) / 86_400_000)
      const room = rooms?.rooms.find((entry) => entry.id === reservation.roomId)
      const type = rooms?.roomTypes.find((entry) => entry.id === reservation.roomTypeId)?.name ?? 'Room'
      const stayed = reservation.status === 'in-house' || reservation.status === 'checked-out'
      const outcome = reservation.status === 'in-house' ? 'in the house now' : reservation.status === 'checked-out' ? 'stayed' : reservation.status === 'no-show' ? 'did not come' : reservation.status === 'cancelled' ? 'cancelled' : 'expected'
      stays.push({
        id: `stay:${reservation.id}`,
        kind: stayed ? 'stay' : 'reservation',
        at: reservation.arrival,
        title: `${stayed ? 'Stay' : 'Reservation'} ${reservation.code}`,
        detail: `${nights} ${nights === 1 ? 'night' : 'nights'}, ${type}${room && stayed ? `, room ${room.number}` : ''}: ${outcome}.${reservation.requests ? ` ${reservation.requests}.` : ''}`,
        meta: stayed ? `${round2(reservation.rate * nights).toFixed(2)} EUR` : reservation.status === 'no-show' ? 'No-show' : undefined,
      })
    }
    // Where a venue keeps guest lists and VIP tables, the nights on record: an arrival is a night attended.
    const club = world.nightclubs[person.unitId]
    if (club) {
      const events = new Map(club.events.map((event) => [event.id, event]))
      const lists = new Map(club.guestLists.map((list) => [list.id, list.name]))
      for (const entry of club.entries) {
        if (entry.personId !== person.id || entry.status === 'cancelled') continue
        const event = events.get(entry.eventId)
        const arrived = entry.status === 'checked-in'
        const outcome = arrived ? `arrived${entry.checkedInAt ? ` at ${formatTime(entry.checkedInAt)}` : ''}` : entry.status === 'no-show' ? 'did not come' : 'expected'
        stays.push({
          id: `entry:${entry.id}`,
          kind: arrived ? 'attendance' : 'reservation',
          at: event?.doorsAt ?? entry.addedAt,
          title: event ? `${event.name}, ${formatDayMonth(event.businessDate)}` : 'Event',
          detail: `On the list "${lists.get(entry.listId) ?? 'Guest list'}"${entry.plusOnes > 0 ? ` with ${entry.plusOnes} more` : ''}: ${outcome}.`,
          meta: entry.status === 'no-show' ? 'No-show' : undefined,
        })
      }
      for (const reservation of club.vipReservations) {
        if (reservation.personId !== person.id || reservation.status === 'cancelled') continue
        const event = events.get(reservation.eventId)
        const arrived = reservation.status === 'arrived' || reservation.status === 'completed'
        stays.push({
          id: `vip:${reservation.id}`,
          kind: arrived ? 'attendance' : 'reservation',
          at: event?.doorsAt ?? reservation.createdAt,
          title: `VIP table ${reservation.code}${event ? `, ${event.name}` : ''}`,
          detail: `Party of ${reservation.partySize}: ${arrived ? 'came' : reservation.status === 'no-show' ? 'did not come' : 'expected'}.`,
          meta: reservation.status === 'no-show' ? 'No-show' : undefined,
        })
      }
    }
    const attended = (entry: PersonTimelineEntryView) => entry.kind === 'stay' || entry.kind === 'attendance'
    const recorded = stays.filter(attended).length
    const visits = [...stays.filter(attended), ...visitsOf(person, 12).slice(recorded)]
    const timeline: PersonTimelineEntryView[] = [...visits, ...stays.filter((entry) => !attended(entry))]
    for (const entry of world.feedback) {
      if (entry.personId !== person.id) continue
      timeline.push({ id: `feedback:${entry.id}`, kind: 'feedback', at: entry.at, title: `Feedback: ${entry.category}`, detail: entry.text, meta: `${entry.rating} of 5` })
    }
    const threshold = highSpendThreshold(peopleOf(world, person.unitId))
    const segments = new Map(segmentsOf(world, person.unitId).map((segment): [string, Segment] => [segment.id, segment]))
    for (const campaign of world.campaigns) {
      const segment = segments.get(campaign.segmentId)
      if (campaign.unitId !== person.unitId || campaign.status !== 'sent' || !campaign.sentAt || !segment) continue
      if (!(campaign.channel === 'sms' ? person.consent.sms : person.consent.email)) continue
      if (campaign.sentAt < person.since || !inSegment(person, segment.test, asOf, threshold)) continue
      timeline.push({ id: `campaign:${campaign.id}`, kind: 'campaign', at: campaign.sentAt, title: `Campaign: ${campaign.name}`, detail: `Sent by ${campaign.channel === 'sms' ? 'SMS' : 'email'} to the segment "${segment.name}".` })
    }
    if (view.sensitiveNote) {
      timeline.push({ id: `${person.id}:note`, kind: 'note', at: person.since, title: view.sensitiveNote, detail: 'Recorded at the first visit.', sensitive: true })
    }
    // Where the unit keeps a reservation book, the bookings made in the person's name.
    for (const reservation of world.restaurants[person.unitId]?.reservations ?? []) {
      if (reservation.personId !== person.id) continue
      const outcome = reservation.status === 'no-show' ? 'did not come' : reservation.status === 'cancelled' ? 'cancelled' : reservation.status === 'completed' ? 'came' : reservation.status === 'seated' ? 'at the table now' : 'expected'
      timeline.push({ id: `reservation:${reservation.id}`, kind: 'reservation', at: reservation.at, title: `Reservation ${reservation.code}`, detail: `Party of ${reservation.partySize}, ${outcome}.${reservation.notes ? ` ${reservation.notes}.` : ''}`, meta: reservation.status === 'no-show' ? 'No-show' : undefined })
    }
    return { ...view, timeline: timeline.sort((a, b) => b.at.getTime() - a.at.getTime()), visitsShown: visits.length }
  })
}

/** The segments of a unit with who is in them right now. */
export function listSegments(unitId: string): Promise<SegmentView[]> {
  return read((world, { asOf }) => {
    unitOf(world, unitId)
    const people = peopleOf(world, unitId)
    const threshold = highSpendThreshold(people)
    return segmentsOf(world, unitId).map((segment) => {
      const members = people.filter((person) => inSegment(person, segment.test, asOf, threshold))
      const visits = members.reduce((total, person) => total + person.visits, 0)
      return {
        id: segment.id,
        name: segment.name,
        rule: segment.rule,
        members: members.length,
        share: people.length > 0 ? members.length / people.length : 0,
        averageSpend: visits > 0 ? round2(members.reduce((total, person) => total + person.totalSpend, 0) / visits) : 0,
        reachableByEmail: members.filter((person) => person.consent.email).length,
        reachableBySms: members.filter((person) => person.consent.sms).length,
      }
    })
  })
}

/** People with at least two visits and none for `days` days, the longest absent first. */
export function lapsedPeople(world: DemoWorld, unitId: string, asOf: Date, days = 60): Person[] {
  return peopleOf(world, unitId)
    .filter((person) => person.visits >= 2 && asOf.getTime() - person.lastVisitAt.getTime() > days * DAY)
    .sort((a, b) => a.lastVisitAt.getTime() - b.lastVisitAt.getTime())
}

/** Campaigns of a unit: drafts and scheduled ones first, then the sent ones, newest first. */
export function listCampaigns(unitId: string): Promise<CampaignView[]> {
  return read((world) => {
    unitOf(world, unitId)
    const moment = (campaign: Campaign) => (campaign.sentAt ?? campaign.scheduledAt ?? campaign.createdAt).getTime()
    return world.campaigns
      .filter((campaign) => campaign.unitId === unitId)
      .sort((a, b) => Number(a.status === 'sent') - Number(b.status === 'sent') || moment(b) - moment(a))
      .map((campaign) => toCampaignView(world, campaign))
  })
}
