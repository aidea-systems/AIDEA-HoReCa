/**
 * The only door into src/data (spec 3.1 rule 5). Screens, the shell and core
 * import from here and nowhere else in this folder.
 */
export * from './links'
export * from './organization'
export * from './users'
export * from './entitlements'
export * from './demo'
export { listExceptions, type ExceptionView } from './exceptions'
export * from './notifications'
export * from './search'
export { getGroupPerformance, type ConsolidatedView, type GroupPerformanceView, type PeriodFiguresView, type UnitImportView, type UnitPerformanceView, type UtilizationKindView } from './group'
export * from './integrations'
export * from './assistant'
export * from './hotel'
export * from './hotel-insights'
export * from './restaurant'
export * from './restaurant-kitchen'
export * from './nightclub'
export * from './procurement'
export * from './inventory'
export * from './operations'
export {
  getSalesBreakdown,
  getSalesHeatmap,
  getSalesImport,
  getSalesOverview,
  getTradingDay,
  listProducts,
  type ProductListView,
  type ProductView,
  type SalesBreakdownBy,
  type SalesBreakdownRowView,
  type SalesDayView,
  type SalesFiguresView,
  type SalesHeatmapView,
  type SalesImportView,
  type SalesOverviewView,
  type TradingDayView,
  type TradingHourView,
} from './sales'
export * from './recipes'
export * from './team'
export {
  getPerson,
  listCampaigns,
  listPeople,
  listSegments,
  type CampaignView,
  type PersonProfileView,
  type PersonTimelineEntryView,
  type PersonView,
  type SegmentView,
} from './people'
export * from './tasks'
export * from './finance'
export * from './feedback'
export * from './reports'
export { ActionError, NotFoundError } from './runtime'
