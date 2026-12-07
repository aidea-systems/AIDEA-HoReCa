import { latestCountLines } from '../domain/analysis'
import { itemCostAt, itemIndex, productIndex, recipeIndex, recipePortionCost } from '../domain/costing'
import { dayProductQty } from '../domain/sales'
import type { Recipe } from '../types/shared'
import type { DemoWorld } from '../types/world'
import { found, read, round2, unitOf } from './runtime'
import { salesImportOf, type SalesImportView } from './sales'

const DAY = 86_400_000
/** How far back a recipe's cost is compared, and how long "sold" looks back. */
const LOOKBACK_DAYS = 28

/* ---------- Views ---------- */

export interface RecipeView {
  id: string
  name: string
  kind: 'product' | 'sub-recipe'
  /** The product it makes, with its imported price. Absent for a sub-recipe. */
  product?: { id: string; name: string; category: string; price: number }
  /** Estimated cost of one portion, from ingredient costs and yield. */
  portionCost: number
  /** Cost as a share of the price, 0 to 1. null without a price. */
  costShare: number | null
  /** Price less cost. null without a price. */
  margin: number | null
  ingredients: number
  /** Portions one batch gives, and the share lost in preparation. */
  yield: number
  lossPct: number
  version: number
  updatedAt: Date
  approvedBy: string
  /** Change of the portion cost over the last 28 days, as a ratio. */
  costChange: number
  /** Portions sold in the last 28 completed days. */
  sold: number
}

export interface RecipeLineView {
  itemId: string
  name: string
  unit: string
  /** Per batch, in the item's unit. */
  qty: number
  unitCost: number
  cost: number
  /** Share of the batch cost, 0 to 1. */
  share: number
  /** Change of the item's price over the last 28 days, as a ratio. */
  costChange: number
  supplierName?: string
}

export interface RecipeDetailView extends RecipeView {
  lines: RecipeLineView[]
  /** Sub-recipes it uses. */
  components: { recipeId: string; name: string; portions: number; portionCost: number; cost: number; share: number }[]
  batchCost: number
  /** Recipes that use this one. */
  usedIn: { id: string; name: string }[]
}

export interface ConsumptionRowView {
  itemId: string
  name: string
  category: string
  unit: string
  /** What recipes and imported sales say was used. */
  expected: number
  /** What the stock counts say was used. */
  actual: number
  /** Actual less expected: positive when more was used than sold. */
  variance: number
  /** Variance as a share of expected use. */
  varianceShare: number
  /** The variance at cost, EUR. */
  varianceValue: number
}

export interface ConsumptionView {
  /** The period between the last two counts. */
  from: Date
  to: Date
  locations: string[]
  rows: ConsumptionRowView[]
  expectedValue: number
  actualValue: number
  import?: SalesImportView
  calculatedAt: Date
}

/* ---------- Helpers ---------- */

/** Portions of each product sold over the last 28 completed days. */
function soldByProduct(world: DemoWorld, unitId: string): Map<string, number> {
  const cube = world.sales[unitId]
  const sold = new Map<string, number>()
  if (!cube) return sold
  for (let day = Math.max(0, cube.days - 1 - LOOKBACK_DAYS); day < cube.days - 1; day++) {
    dayProductQty(cube, day).forEach((qty, index) => sold.set(cube.productIds[index], (sold.get(cube.productIds[index]) ?? 0) + qty))
  }
  return sold
}

function toRecipeView(world: DemoWorld, recipe: Recipe, sold: Map<string, number>, asOf: Date): RecipeView {
  const product = recipe.productId ? productIndex(world.products).get(recipe.productId) : undefined
  const portionCost = recipePortionCost(world, recipe)
  const before = recipePortionCost(world, recipe, new Date(asOf.getTime() - LOOKBACK_DAYS * DAY))
  return {
    id: recipe.id,
    name: recipe.name,
    kind: recipe.kind,
    product: product ? { id: product.id, name: product.name, category: product.category, price: product.price } : undefined,
    portionCost: round2(portionCost),
    costShare: product && product.price > 0 ? portionCost / product.price : null,
    margin: product ? round2(product.price - portionCost) : null,
    ingredients: recipe.lines.length + recipe.components.length,
    yield: recipe.yield,
    lossPct: recipe.lossPct,
    version: recipe.version,
    updatedAt: recipe.updatedAt,
    approvedBy: recipe.approvedBy,
    costChange: before > 0 ? (portionCost - before) / before : 0,
    sold: product ? (sold.get(product.id) ?? 0) : 0,
  }
}

/* ---------- Reads ---------- */

/** The recipes of a unit with their estimated cost and margin. */
export function listRecipes(unitId: string): Promise<RecipeView[]> {
  return read((world, { asOf }) => {
    unitOf(world, unitId)
    const sold = soldByProduct(world, unitId)
    return world.recipes
      .filter((recipe) => recipe.unitId === unitId)
      .map((recipe) => toRecipeView(world, recipe, sold, asOf))
      .sort((a, b) => a.name.localeCompare(b.name))
  })
}

/** One recipe with its cost roll-up: every ingredient, what it costs and how much of the batch that is. */
export function getRecipe(recipeId: string): Promise<RecipeDetailView> {
  return read((world, { asOf }) => {
    const recipe = found(recipeIndex(world.recipes).get(recipeId), 'The recipe')
    const items = itemIndex(world.stockItems)
    const recipes = recipeIndex(world.recipes)
    const suppliers = new Map(world.suppliers.map((supplier) => [supplier.id, supplier.name]))
    const before = new Date(asOf.getTime() - LOOKBACK_DAYS * DAY)

    const lines = recipe.lines.flatMap((line): RecipeLineView[] => {
      const item = items.get(line.itemId)
      if (!item) return []
      const earlier = itemCostAt(world, item, before)
      return [{
        itemId: item.id,
        name: item.name,
        unit: item.unit,
        qty: line.qty,
        unitCost: item.cost,
        cost: line.qty * item.cost,
        share: 0,
        costChange: earlier > 0 ? (item.cost - earlier) / earlier : 0,
        supplierName: item.supplierId ? suppliers.get(item.supplierId) : undefined,
      }]
    })
    const components = recipe.components.flatMap((component) => {
      const sub = recipes.get(component.recipeId)
      if (!sub) return []
      const portionCost = recipePortionCost(world, sub)
      return [{ recipeId: sub.id, name: sub.name, portions: component.portions, portionCost: round2(portionCost), cost: component.portions * portionCost, share: 0 }]
    })
    const batchCost = lines.reduce((total, line) => total + line.cost, 0) + components.reduce((total, component) => total + component.cost, 0)
    for (const entry of [...lines, ...components]) {
      entry.share = batchCost > 0 ? entry.cost / batchCost : 0
      entry.cost = Math.round(entry.cost * 1000) / 1000
    }

    return {
      ...toRecipeView(world, recipe, soldByProduct(world, recipe.unitId), asOf),
      lines: lines.sort((a, b) => b.share - a.share),
      components,
      batchCost: round2(batchCost),
      usedIn: world.recipes.filter((other) => other.components.some((component) => component.recipeId === recipe.id)).map((other) => ({ id: other.id, name: other.name })),
    }
  })
}

/**
 * Expected against actual consumption (spec 8.3): what recipes and sales say was
 * used between the last two stock counts, against what the counts found. Only
 * items a recipe draws on have an expected use. null before the first count.
 */
export function getConsumption(unitId: string): Promise<ConsumptionView | null> {
  return read((world, { asOf }) => {
    const unit = unitOf(world, unitId)
    const counted = latestCountLines(world, unit.id)
    if (counted.length === 0) return null
    const counts = [...new Set(counted.map((entry) => entry.count))]
    const items = itemIndex(world.stockItems)
    const locations = new Map(world.stockLocations.map((location) => [location.id, location.name]))
    const rows = new Map<string, ConsumptionRowView>()
    for (const { line } of counted) {
      const item = items.get(line.itemId)
      if (!item || line.usage <= 0) continue
      const row = rows.get(item.id) ?? { itemId: item.id, name: item.name, category: item.category, unit: item.unit, expected: 0, actual: 0, variance: 0, varianceShare: 0, varianceValue: 0 }
      row.expected += line.usage
      row.actual += line.usage + (line.expected - line.counted)
      rows.set(item.id, row)
    }
    let expectedValue = 0
    let actualValue = 0
    const list = [...rows.values()].map((row) => {
      const cost = items.get(row.itemId)?.cost ?? 0
      const variance = round2(row.actual - row.expected)
      expectedValue += row.expected * cost
      actualValue += row.actual * cost
      return { ...row, expected: round2(row.expected), actual: round2(row.actual), variance, varianceShare: row.expected > 0 ? variance / row.expected : 0, varianceValue: round2(variance * cost) }
    })
    return {
      from: new Date(Math.min(...counts.map((count) => count.periodStart.getTime()))),
      to: new Date(Math.max(...counts.map((count) => count.countedAt.getTime()))),
      locations: [...new Set(counts.map((count) => locations.get(count.locationId) ?? 'Stock location'))],
      rows: list.sort((a, b) => b.varianceValue - a.varianceValue),
      expectedValue: round2(expectedValue),
      actualValue: round2(actualValue),
      import: salesImportOf(world, unit),
      calculatedAt: asOf,
    }
  })
}
