import type { HotelData, NightclubData, RestaurantData } from './industry'
import type { SeedCompany, SeedGroup, SeedUnit, SeedUser } from './organization'
import type {
  Campaign,
  ChecklistRunRecord,
  ChecklistTemplate,
  Employee,
  Equipment,
  FeedbackEntry,
  FinanceMonth,
  HandoverNote,
  Incident,
  Integration,
  Person,
  Product,
  PurchaseOrder,
  PurchaseRequest,
  Recipe,
  SalesCube,
  Segment,
  Shift,
  StockCount,
  StockItem,
  StockLocation,
  StockMovement,
  StockTransfer,
  Supplier,
  SupplierPrice,
  Task,
  WorkOrder,
} from './shared'

/**
 * Provisional. Everything the demo knows, built by the generators from one seed
 * and one moment (the demo clock). Demo actions change it in memory; "Reset
 * demo data" builds it again.
 */
export interface DemoWorld {
  /** The moment the world was generated for. */
  anchor: Date
  /** Midnight of the anchor's calendar day. */
  today: Date

  group: SeedGroup
  companies: SeedCompany[]
  units: SeedUnit[]
  users: SeedUser[]

  products: Product[]
  recipes: Recipe[]
  stockLocations: StockLocation[]
  stockItems: StockItem[]
  stockMovements: StockMovement[]
  stockCounts: StockCount[]
  stockTransfers: StockTransfer[]
  suppliers: Supplier[]
  supplierPrices: SupplierPrice[]
  purchaseOrders: PurchaseOrder[]
  purchaseRequests: PurchaseRequest[]
  employees: Employee[]
  shifts: Shift[]
  equipment: Equipment[]
  workOrders: WorkOrder[]
  people: Person[]
  segments: Segment[]
  campaigns: Campaign[]
  tasks: Task[]
  checklistTemplates: ChecklistTemplate[]
  checklistRuns: ChecklistRunRecord[]
  incidents: Incident[]
  handovers: HandoverNote[]
  feedback: FeedbackEntry[]
  integrations: Integration[]
  finance: FinanceMonth[]
  /** Monthly revenue target per unit, EUR. */
  monthlyTargets: Record<string, number>

  /** Imported sales by unit. The hotel itself has none: it sells room nights. */
  sales: Record<string, SalesCube>
  hotels: Record<string, HotelData>
  restaurants: Record<string, RestaurantData>
  nightclubs: Record<string, NightclubData>

  /** Counter for records created by demo actions. */
  sequence: number
}
