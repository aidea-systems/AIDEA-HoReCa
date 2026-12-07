/** Provisional. See README.md in this folder. Records every industry shares. */

export type DataCategory =
  | 'financial'
  | 'hr'
  | 'guest-personal'
  | 'guest-sensitive'
  | 'security-incident'
  | 'supplier-terms'
  | 'operational'

export type Allergen =
  | 'gluten'
  | 'milk'
  | 'eggs'
  | 'nuts'
  | 'peanuts'
  | 'soy'
  | 'fish'
  | 'shellfish'
  | 'molluscs'
  | 'celery'
  | 'mustard'
  | 'sesame'
  | 'sulphites'

/* ---------- Products, recipes ---------- */

export interface Product {
  id: string
  unitId: string
  name: string
  category: string
  /** EUR, net of VAT. Imported from the POS. */
  price: number
  allergens: Allergen[]
  recipeId?: string
  /** A product sold as bought (a bottle of water): the stock item it draws down. */
  resaleItemId?: string
  /** Service periods it is sold in (restaurant). Empty means all day. */
  services: string[]
  /** Relative popularity, used by the sales generator. */
  weight: number
}

export interface RecipeLine {
  itemId: string
  /** In the stock item's unit. */
  qty: number
}

export interface Recipe {
  id: string
  unitId: string
  name: string
  kind: 'product' | 'sub-recipe'
  productId?: string
  /** Portions one batch gives. */
  yield: number
  /** Share lost in preparation, 0 to 1 (restaurant yields). */
  lossPct: number
  lines: RecipeLine[]
  /** Sub-recipes used, in portions of the sub-recipe. */
  components: { recipeId: string; portions: number }[]
  version: number
  updatedAt: Date
  approvedBy: string
}

/* ---------- Inventory ---------- */

export type StockLocationKind = 'warehouse' | 'department-store' | 'stockroom' | 'kitchen-storage' | 'cellar' | 'bar'

export interface StockLocation {
  id: string
  unitId: string
  name: string
  kind: StockLocationKind
}

export interface StockItem {
  id: string
  unitId: string
  /** Catalogue key: the same item has the same key in every unit. */
  key: string
  name: string
  category: string
  unit: string
  /** Current cost per unit, EUR. */
  cost: number
  perishable: boolean
  supplierId?: string
  par: number
  reorderPoint: number
  /** Theoretical or typical use per trading day. */
  dailyUsage: number
  /** Quantity on hand by stock location. */
  balances: Record<string, number>
  /** Pack-specific extras: wine vintage, linen in circulation. */
  vintage?: number
}

export type StockMovementType = 'receipt' | 'usage' | 'waste' | 'transfer-in' | 'transfer-out' | 'count-adjustment' | 'issue'

export interface StockMovement {
  id: string
  unitId: string
  itemId: string
  locationId: string
  at: Date
  type: StockMovementType
  /** Signed: receipts are positive, usage and waste negative. */
  qty: number
  reference?: string
  note?: string
  by?: string
}

export interface StockCountLine {
  itemId: string
  /** What the system expected before counting. */
  expected: number
  counted: number
  /** Theoretical use since the previous count, from sales and recipes. 0 when the item is in no recipe. */
  usage: number
}

export interface StockCount {
  id: string
  unitId: string
  locationId: string
  countedAt: Date
  /** The count this one closes the period from. */
  periodStart: Date
  by: string
  lines: StockCountLine[]
}

export interface StockTransfer {
  id: string
  unitId: string
  fromLocationId: string
  toLocationId: string
  at: Date
  status: 'requested' | 'in-transit' | 'received'
  by: string
  lines: { itemId: string; qty: number }[]
  eventId?: string
}

/* ---------- Procurement ---------- */

export interface Supplier {
  id: string
  companyId: string
  name: string
  category: string
  city: string
  contactName: string
  email: string
  phone: string
  paymentTermsDays: number
  leadTimeDays: number
  /** Share of deliveries on time, 0 to 1. */
  onTime: number
  rating: number
}

export interface SupplierPrice {
  supplierId: string
  /** Stock item catalogue key. */
  itemKey: string
  price: number
  from: Date
}

export type PurchaseOrderStatus =
  | 'draft'
  | 'awaiting-approval'
  | 'changes-requested'
  | 'approved'
  | 'sent'
  | 'received'
  | 'rejected'

export interface PurchaseOrderLine {
  itemId: string
  name: string
  qty: number
  unit: string
  price: number
}

export interface PurchaseOrder {
  id: string
  number: string
  unitId: string
  companyId: string
  supplierId: string
  status: PurchaseOrderStatus
  createdAt: Date
  createdBy: string
  expectedAt: Date
  lines: PurchaseOrderLine[]
  total: number
  note?: string
  decision?: { outcome: 'approved' | 'rejected' | 'changes-requested'; by: string; at: Date; comment?: string }
  receipt?: { at: Date; by: string; temperatureC?: number; complete: boolean }
}

export interface PurchaseRequest {
  id: string
  unitId: string
  requestedBy: string
  requestedAt: Date
  status: 'open' | 'converted' | 'declined'
  reason: string
  lines: { itemId: string; name: string; qty: number; unit: string }[]
  orderId?: string
}

/* ---------- Team ---------- */

export interface Employee {
  id: string
  unitId: string
  name: string
  department: string
  jobTitle: string
  employment: 'full-time' | 'part-time' | 'seasonal' | 'external'
  /** EUR per hour, loaded cost. */
  hourlyCost: number
  startedAt: Date
  email: string
  phone: string
  /** The demo persona this employee is, if any. */
  userId?: string
}

export interface Shift {
  id: string
  unitId: string
  employeeId: string
  department: string
  start: Date
  end: Date
  station?: string
  eventId?: string
  status: 'planned' | 'confirmed' | 'worked' | 'absent'
}

/* ---------- Maintenance ---------- */

export interface Equipment {
  id: string
  unitId: string
  name: string
  category: string
  /** Where it is, in words: "Room 304", "Kitchen". */
  location: string
  roomId?: string
  serial: string
  installedAt: Date
  status: 'in-service' | 'faulty' | 'out-of-service'
  nextServiceAt: Date
  /** Set for cold storage that food safety watches. */
  monitored?: { minC: number; maxC: number; checkEveryHours: number }
}

export interface WorkOrder {
  id: string
  number: string
  unitId: string
  equipmentId?: string
  roomId?: string
  title: string
  description: string
  kind: 'fault' | 'preventive'
  priority: 'low' | 'normal' | 'high' | 'urgent'
  status: 'open' | 'in-progress' | 'waiting-parts' | 'done'
  reportedAt: Date
  reportedBy: string
  dueAt: Date
  assigneeId?: string
  completedAt?: Date
  cost?: number
}

/* ---------- People (guests, customers) ---------- */

export interface Person {
  id: string
  /** People are kept per company; nothing links them across companies (spec 12). */
  companyId: string
  /** The unit that knows them best. */
  unitId: string
  name: string
  email: string
  phone: string
  city: string
  country: string
  since: Date
  visits: number
  lastVisitAt: Date
  totalSpend: number
  vip: boolean
  birthMonth: number
  consent: { email: boolean; sms: boolean }
  tags: string[]
  /** Dietary and similar notes. Sensitive: shown only to roles with guest-sensitive. */
  sensitiveNote?: string
}

export interface Segment {
  id: string
  unitId: string
  name: string
  rule: string
  /** Decides membership from a person's own figures. */
  test: 'regular' | 'new' | 'lapsed' | 'high-spend' | 'birthday' | 'vip' | 'consented'
}

/* ---------- Tasks, checklists, incidents, feedback, marketing ---------- */

export interface Task {
  id: string
  unitId: string
  title: string
  detail?: string
  department: string
  assigneeId?: string
  createdAt: Date
  dueAt: Date
  status: 'open' | 'in-progress' | 'done'
  priority: 'low' | 'normal' | 'high'
  source: 'manual' | 'checklist' | 'incident' | 'handover' | 'maintenance'
  completedAt?: Date
}

export interface ChecklistTemplateItem {
  id: string
  label: string
  section?: string
  kind: 'check' | 'number'
  unit?: string
  min?: number
  max?: number
  required: boolean
  hint?: string
}

export interface ChecklistTemplate {
  id: string
  unitId: string
  name: string
  kind: 'opening' | 'closing' | 'housekeeping' | 'food-safety' | 'venue-safety' | 'service'
  /** Hotel housekeeping checklists differ by room type. */
  roomTypeId?: string
  items: ChecklistTemplateItem[]
}

export interface ChecklistAnswerRecord {
  done?: boolean
  value?: number | null
}

export interface ChecklistRunRecord {
  id: string
  unitId: string
  templateId: string
  date: Date
  status: 'pending' | 'in-progress' | 'completed'
  assigneeId?: string
  completedAt?: Date
  /** Who completed it, when that was recorded by name. */
  completedBy?: string
  answers: Record<string, ChecklistAnswerRecord>
}

export interface Incident {
  id: string
  unitId: string
  category: string
  /** Security incidents are restricted to roles with the security-incident category. */
  restricted: boolean
  severity: 'low' | 'medium' | 'high'
  zone?: string
  title: string
  description: string
  reportedAt: Date
  reportedBy: string
  status: 'open' | 'under-review' | 'closed'
  eventId?: string
  followUps: { at: Date; by: string; note: string }[]
}

export interface HandoverNote {
  id: string
  unitId: string
  at: Date
  by: string
  shift: string
  text: string
  acknowledgedBy?: string
}

export interface FeedbackEntry {
  id: string
  unitId: string
  personId?: string
  at: Date
  rating: 1 | 2 | 3 | 4 | 5
  source: 'survey' | 'review site' | 'direct' | 'email'
  category: string
  /** Service period, event or department, depending on the industry. */
  dimension: string
  text: string
  status: 'open' | 'replied' | 'closed'
}

export interface Campaign {
  id: string
  unitId: string
  name: string
  type: string
  channel: 'email' | 'sms'
  status: 'draft' | 'scheduled' | 'sent'
  segmentId: string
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
  revenue: number
}

/* ---------- Imported sales ---------- */

/**
 * Imported sales of one unit: quantity sold by business date, hour and product,
 * kept in flat arrays. Index = (day * 24 + hour) * products + product.
 * Hours are clock hours; for a business day that runs past midnight, hours
 * 0 to endHour belong to the business date they are stored under.
 */
export interface SalesCube {
  unitId: string
  /** Business date of day index 0. */
  firstDay: Date
  days: number
  productIds: string[]
  prices: number[]
  qty: Uint16Array
  /** Transactions by day and hour. Index = day * 24 + hour. */
  transactions: Uint16Array
  /** Covers by day and hour (restaurants). */
  covers: Uint16Array
  source: 'POS import'
  /** Sales exist up to this moment. */
  importedThrough: Date
}

/* ---------- Integrations ---------- */

export interface IntegrationRun {
  at: Date
  status: 'ok' | 'failed'
  records: number
  rejected: number
  message?: string
}

export interface Integration {
  id: string
  kind: 'pos' | 'pms' | 'ticketing' | 'access-control' | 'accounting' | 'messaging'
  name: string
  /** The connector's product name is invented. */
  provider: string
  unitId?: string
  companyId?: string
  status: 'connected' | 'failed' | 'attention'
  lastSuccessAt: Date
  recordsImported: number
  recordsRejected: number
  /** Share of external products, rooms or accounts mapped, 0 to 1. */
  mapping: number
  runs: IntegrationRun[]
}

/* ---------- Finance (management reporting) ---------- */

export const COST_CATEGORIES = ['Cost of goods', 'Labour', 'Rent and premises', 'Utilities', 'Marketing', 'Maintenance', 'Other'] as const
export type CostCategory = (typeof COST_CATEGORIES)[number]

export interface FinanceMonth {
  unitId: string
  /** First day of the month. */
  month: Date
  revenue: number
  budgetRevenue: number
  costs: Record<CostCategory, number>
  budgetCosts: Record<CostCategory, number>
  /** The current month is still open. */
  closed: boolean
}
