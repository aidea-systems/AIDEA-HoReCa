import type { LucideIcon } from 'lucide-react'
import type { RouteObject } from 'react-router'

import type { DataCategory, RoleTemplate } from '@/core/access/types'
import type { AccentToken } from '@/design/tokens/accent'

export const INDUSTRY_IDS = ['hotel', 'cafe', 'restaurant', 'nightclub'] as const
export type IndustryId = (typeof INDUSTRY_IDS)[number]

/** One skeleton, four contents (spec 5.2): every application has the same six groups. */
export const NAV_GROUPS = [
  { id: 'home', label: 'Home' },
  { id: 'operations', label: 'Operations' },
  { id: 'guests', label: 'Guests' },
  { id: 'products', label: 'Products and stock' },
  { id: 'team', label: 'Team' },
  { id: 'performance', label: 'Performance' },
] as const
export type NavGroupId = (typeof NAV_GROUPS)[number]['id']

export interface NavItem {
  /** Unique inside a pack. Role templates name these as landing preferences. */
  id: string
  label: string
  /** Relative to /unit/:unitId. '' is the unit's home screen. */
  path: string
  /** Module slug: decides entitlement (filter 2) and role (filter 3). */
  module: string
  /** Data category the screen shows: decides permission (filter 4). */
  category: DataCategory
  icon: LucideIcon
}

export interface NavGroup {
  id: NavGroupId
  label: string
  items: NavItem[]
}

/** Words that differ per industry. */
export type TermKey = 'location' | 'person' | 'item' | 'utilization'

export interface Term {
  one: string
  many: string
}

export type TermMap = Record<TermKey, Term>

/* The shapes below are provisional (spec 3.2: "Adjust during the build; keep the idea"). */

export interface HomeConfig {
  /** Widget ids for the home screen. Filled in when the home screens are built. */
  widgets: string[]
}

export interface MetricDefinition {
  id: string
  label: string
  definition: string
  source: string
}

/** Per shared module: enabled, columns, labels, options. Designed in Phase 3. */
export type ModuleConfig = Record<string, { enabled: boolean; options?: Record<string, unknown> }>

export interface AssistantScript {
  id: string
  question: string
  answer: string
  /** Reporting period in words. */
  period: string
  sources: { label: string; value: string }[]
  completeness: string
  /** Relative to the current context: where "Open report" leads. */
  reportPath: string
}

/** Each industry application is a pack: one file that configures everything shared (spec 3.2). */
export interface IndustryPack {
  id: IndustryId
  /** "AIDEA Hotel" */
  label: string
  accent: AccentToken
  terms: TermMap
  /** The six groups (spec 5.2). */
  navigation: NavGroup[]
  home: HomeConfig
  metrics: MetricDefinition[]
  modules: ModuleConfig
  roles: RoleTemplate[]
  assistant: AssistantScript[]
  /** Industry-only screens, mounted under /unit/:unitId. */
  routes: RouteObject[]
}

export type PackRegistry = Record<IndustryId, IndustryPack>
