import { catalogueFor, slug, STOCK_LOCATIONS } from '../seed/catalogue'
import { BEEF_ITEM_KEYS, BEEF_SUPPLIER, SUPPLIER_POOL } from '../seed/reference'
import type { SeedUnit } from '../types/organization'
import type { Recipe, StockItem, Supplier } from '../types/shared'
import { dayAt, emailOf, personName, phoneOf, round, type Gen } from './gen'
import { signerOf } from './people'

/** Fifteen suppliers per company (spec 7.3), picked from the pool by what the company buys. */
const COMPANY_SUPPLIERS: Record<string, string[]> = {
  'navela-hotels': [
    'Hotelska Oprema Mar', 'Kozmetika Lavanda', 'Tekstil Dalma', 'Higijena Pro', 'Tehno Servis Split', 'Ured Plus', 'Led i Sokovi Jadran',
    'Zeleni Vrt', 'Mesna Industrija Ravnica', 'Ribarnica Val', 'Mljekara Sava', 'Suha Roba Mlinar', 'Pekara Zrno', 'Podrum Lovor', 'Kava Uvoz Adria',
  ],
  'mlin-coffee': [
    'Kava Uvoz Adria', 'Mljekara Sava', 'Pekara Zrno', 'Voćar Dolac', 'Pića Centar', 'Papir Pak', 'Ambalaža Nova', 'Čistoća Plus',
    'Suha Roba Mlinar', 'Začini i Namirnice Istra', 'Elektro Kvar', 'Ured Plus', 'Vinoteka Kamen', 'Žestoka Pića Trgovina', 'Zeleni Vrt',
  ],
  'sol-i-dim': [
    'Mesnica Brdo', 'Mesna Industrija Ravnica', 'Ribarnica Val', 'Plava Riba Kvarner', 'Mljekara Sava', 'Voćar Dolac', 'Zeleni Vrt',
    'Suha Roba Mlinar', 'Začini i Namirnice Istra', 'Pekara Zrno', 'Vinoteka Kamen', 'Podrum Lovor', 'Destilerija Bura', 'Pića Centar', 'Čistoća Plus',
  ],
  'orbita-events': [
    'Žestoka Pića Trgovina', 'Destilerija Bura', 'Pića Centar', 'Led i Sokovi Jadran', 'Vinoteka Kamen', 'Podrum Lovor', 'Voćar Dolac',
    'Suha Roba Mlinar', 'Ambalaža Nova', 'Papir Pak', 'Čistoća Plus', 'Scenska Oprema Zvuk', 'Elektro Kvar', 'Ured Plus', 'Higijena Pro',
  ],
}

/** When a company has no supplier of a kind, the next best kind delivers it. */
const FALLBACK: Record<string, string[]> = {
  spirits: ['drinks', 'wine'],
  wine: ['drinks', 'spirits'],
  drinks: ['dry'],
  coffee: ['dry'],
  packaging: ['dry', 'cleaning'],
  technical: ['office', 'cleaning'],
  amenities: ['cleaning'],
  linen: ['amenities'],
  fish: ['fresh'],
  butcher: ['fresh'],
  bakery: ['dry'],
  dairy: ['fresh', 'dry'],
  fresh: ['dry'],
  office: ['packaging', 'dry'],
  cleaning: ['dry'],
  dry: ['fresh'],
}

/** Dim buys its meat elsewhere, so the beef price story belongs to Sol alone (spec 7.4). */
const UNIT_SUPPLIER: Record<string, Record<string, string>> = {
  dim: { butcher: 'Mesna Industrija Ravnica' },
}

const supplierId = (companyId: string, name: string) => `sup-${companyId}-${slug(name)}`

export function generateSuppliers(gen: Gen): void {
  for (const company of gen.world.companies) {
    const rng = gen.rng.fork(`suppliers/${company.id}`)
    for (const name of COMPANY_SUPPLIERS[company.id] ?? []) {
      const entry = SUPPLIER_POOL.find(([poolName]) => poolName === name)
      if (!entry) throw new Error(`Supplier not in the pool: ${name}`)
      const contact = personName(rng)
      const supplier: Supplier = {
        id: supplierId(company.id, name),
        companyId: company.id,
        name,
        category: entry[1],
        city: entry[2],
        contactName: contact,
        email: emailOf(contact, `${slug(name)}.example`),
        phone: phoneOf(rng),
        paymentTermsDays: rng.pick([15, 30, 30, 45, 60]),
        leadTimeDays: ['fresh', 'dairy', 'bakery', 'fish', 'butcher'].includes(entry[1]) ? 1 : rng.int(2, 6),
        onTime: round(rng.float(0.86, 0.99), 2),
        rating: round(rng.float(3.6, 4.9), 1),
      }
      gen.world.suppliers.push(supplier)
    }
  }
}

function supplierFor(gen: Gen, unit: SeedUnit, kind: string): Supplier | undefined {
  const own = gen.world.suppliers.filter((supplier) => supplier.companyId === unit.companyId)
  const forced = UNIT_SUPPLIER[unit.id]?.[kind]
  if (forced) return own.find((supplier) => supplier.name === forced)
  for (const category of [kind, ...(FALLBACK[kind] ?? [])]) {
    const match = own.find((supplier) => supplier.category === category)
    if (match) return match
  }
  return own[0]
}

/** Stock locations, stock items, products and recipes of every unit (spec 7.3). */
export function generateCatalogue(gen: Gen): void {
  for (const unit of gen.world.units) {
    const rng = gen.rng.fork(`catalogue/${unit.id}`)
    const catalogue = catalogueFor(unit.industry, { barMenu: unit.barMenu, services: unit.restaurant?.services.map((service) => service.id) })
    const locationId = (id: string) => `loc-${unit.code}-${id}`

    for (const location of STOCK_LOCATIONS[unit.industry]) {
      gen.world.stockLocations.push({ id: locationId(location.id), unitId: unit.id, name: location.name, kind: location.kind })
    }

    const itemIds = new Map<string, string>()
    for (const entry of catalogue.stock) {
      const item: StockItem = {
        id: `item-${unit.code}-${entry.key}`,
        unitId: unit.id,
        key: entry.key,
        name: entry.name,
        category: entry.category,
        unit: entry.unit,
        cost: entry.cost,
        perishable: entry.perishable,
        supplierId: supplierFor(gen, unit, entry.supplier)?.id,
        par: 0,
        reorderPoint: 0,
        dailyUsage: 0,
        balances: {},
        vintage: entry.category === 'Wine' && !entry.name.startsWith('House') ? gen.today.getFullYear() - rng.int(1, 6) : undefined,
      }
      itemIds.set(entry.key, item.id)
      gen.world.stockItems.push(item)
    }
    const itemId = (key: string): string => {
      const id = itemIds.get(key)
      if (!id) throw new Error(`${unit.name}: recipe uses an unknown item "${key}"`)
      return id
    }

    const approver = signerOf(gen, rng, unit.id, unit.industry === 'restaurant' ? 'Kitchen' : 'Management')
    const recipeMeta = (): Pick<Recipe, 'version' | 'updatedAt' | 'approvedBy'> => ({
      version: rng.int(1, 6),
      updatedAt: dayAt(gen.today, -rng.int(9, 320)),
      approvedBy: approver,
    })

    const subRecipeId = (key: string) => `rec-${unit.code}-sub-${key}`
    for (const sub of catalogue.subRecipes) {
      gen.world.recipes.push({
        id: subRecipeId(sub.key),
        unitId: unit.id,
        name: sub.name,
        kind: 'sub-recipe',
        yield: sub.yield,
        lossPct: sub.lossPct,
        lines: sub.lines.map((line) => ({ itemId: itemId(line.key), qty: line.qty })),
        components: [],
        ...recipeMeta(),
      })
    }

    for (const entry of catalogue.products) {
      const productId = `prod-${unit.code}-${slug(entry.name)}`
      const hasRecipe = entry.lines.length > 0 || entry.components.length > 0
      const recipeId = hasRecipe ? `rec-${unit.code}-${slug(entry.name)}` : undefined
      gen.world.products.push({
        id: productId,
        unitId: unit.id,
        name: entry.name,
        category: entry.category,
        price: entry.price,
        allergens: entry.allergens,
        recipeId,
        resaleItemId: entry.resale ? itemId(entry.resale) : undefined,
        services: entry.services,
        weight: entry.weight,
      })
      if (!recipeId) continue
      gen.world.recipes.push({
        id: recipeId,
        unitId: unit.id,
        name: entry.name,
        kind: 'product',
        productId,
        yield: 1,
        // Trimming and cooking loss on the plate: more for fish than for meat (restaurant PRD, yields).
        lossPct: unit.industry === 'restaurant' ? (entry.category === 'Fish' ? 0.1 : entry.category === 'Meat' ? 0.06 : 0) : 0,
        lines: entry.lines.map((line) => ({ itemId: itemId(line.key), qty: line.qty })),
        components: entry.components.map((component) => ({ recipeId: subRecipeId(component.key), portions: component.portions })),
        ...recipeMeta(),
      })
    }
  }
}

/** How long ago the beef supplier raised its prices, and by how much (spec 7.4). */
export const BEEF_RISE = { daysAgo: 6, pct: 12 }

/**
 * Price history per supplier and item, and the current cost on each stock item.
 * Sol's beef supplier raised its prices 12% six days ago.
 */
export function generateSupplierPrices(gen: Gen): void {
  const seen = new Set<string>()
  const current = new Map<string, number>()
  for (const item of gen.world.stockItems) {
    if (!item.supplierId) continue
    const key = `${item.supplierId}|${item.key}`
    if (!seen.has(key)) {
      seen.add(key)
      const rng = gen.rng.fork(`prices/${key}`)
      const base = item.cost
      const digits = base < 1 ? 3 : 2
      gen.world.supplierPrices.push(
        { supplierId: item.supplierId, itemKey: item.key, price: round(base * rng.float(0.9, 0.96), digits), from: dayAt(gen.today, -rng.int(280, 330)) },
        { supplierId: item.supplierId, itemKey: item.key, price: round(base * rng.float(0.95, 0.99), digits), from: dayAt(gen.today, -rng.int(150, 200)) },
        { supplierId: item.supplierId, itemKey: item.key, price: base, from: dayAt(gen.today, -rng.int(50, 100)) },
      )
      let price = base
      const supplier = gen.world.suppliers.find((entry) => entry.id === item.supplierId)
      if (supplier?.name === BEEF_SUPPLIER && supplier.companyId === 'sol-i-dim' && BEEF_ITEM_KEYS.includes(item.key)) {
        price = round(base * (1 + BEEF_RISE.pct / 100), 2)
        gen.world.supplierPrices.push({ supplierId: item.supplierId, itemKey: item.key, price, from: dayAt(gen.today, -BEEF_RISE.daysAgo) })
      }
      current.set(key, price)
    }
    item.cost = current.get(key) ?? item.cost
  }
}
