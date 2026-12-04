import { startOfDay } from 'date-fns'

import { SEED_COMPANIES, SEED_GROUP, SEED_UNITS } from '../seed/organization'
import { SEED_USERS } from '../seed/users'
import type { DemoWorld } from '../types/world'
import { generateFinance, generateIntegrations } from './business'
import { generateCatalogue, generateSupplierPrices, generateSuppliers } from './catalogue'
import { createGen } from './gen'
import { generateHotels } from './hotel'
import { generateStockHistory, generateStockLevels } from './inventory'
import { generateMaintenance } from './maintenance'
import { generateNightclubs, planEvents } from './nightclub'
import { generateCampaigns, generateChecklists, generateFeedback, generateIncidents, generateTasks } from './operations'
import { generateEmployees, generatePeople, generateSegments, generateShifts } from './people'
import { generateProcurement } from './procurement'
import { generateRestaurants } from './restaurant'
import { DEMO_SEED } from './rng'
import { generateSales } from './sales'

function emptyWorld(anchor: Date): DemoWorld {
  return {
    anchor,
    today: startOfDay(anchor),
    group: { ...SEED_GROUP },
    companies: SEED_COMPANIES.map((company) => ({ ...company })),
    units: SEED_UNITS,
    users: SEED_USERS,
    products: [],
    recipes: [],
    stockLocations: [],
    stockItems: [],
    stockMovements: [],
    stockCounts: [],
    stockTransfers: [],
    suppliers: [],
    supplierPrices: [],
    purchaseOrders: [],
    purchaseRequests: [],
    employees: [],
    shifts: [],
    equipment: [],
    workOrders: [],
    people: [],
    segments: [],
    campaigns: [],
    tasks: [],
    checklistTemplates: [],
    checklistRuns: [],
    incidents: [],
    handovers: [],
    feedback: [],
    integrations: [],
    finance: [],
    monthlyTargets: {},
    sales: {},
    hotels: {},
    restaurants: {},
    nightclubs: {},
    sequence: 0,
  }
}

/**
 * Builds everything the demo knows, for one moment. The same moment and seed
 * always give the same world (spec 7.1). Each step reads what earlier steps
 * made, so the order matters:
 *
 *   people and staff, then what each unit stocks and sells, then the event
 *   calendar (sales and shifts follow it), sales, the three industries, stock
 *   levels (from what was sold), orders, stock history, and the rest.
 */
export function buildWorld(anchor: Date, seed: string = DEMO_SEED): DemoWorld {
  const world = emptyWorld(new Date(anchor))
  const gen = createGen(world.anchor, seed, world)

  generatePeople(gen)
  generateSegments(gen)
  generateEmployees(gen)
  generateSuppliers(gen)
  generateCatalogue(gen)
  generateSupplierPrices(gen)
  planEvents(gen)
  generateShifts(gen)
  generateSales(gen)
  generateHotels(gen)
  generateMaintenance(gen)
  generateRestaurants(gen)
  generateNightclubs(gen)
  generateStockLevels(gen)
  generateProcurement(gen)
  generateStockHistory(gen)
  generateTasks(gen)
  generateChecklists(gen)
  generateIncidents(gen)
  generateFeedback(gen)
  generateCampaigns(gen)
  generateIntegrations(gen)
  generateFinance(gen)

  return world
}
