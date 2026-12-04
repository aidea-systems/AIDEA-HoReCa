import type { SeedUnit } from '../types/organization'
import type { Product, Recipe, StockItem, SupplierPrice } from '../types/shared'
import type { DemoWorld } from '../types/world'
import { dayProductQty, productQtyBetween } from './sales'

/**
 * Recipe cost and theoretical usage. Pure functions over the world. Lookups are
 * cached against the arrays they are built from, so a demo action that replaces
 * an array drops its cache.
 */

function cached<K extends object, V>(build: (key: K) => V): (key: K) => V {
  const cache = new WeakMap<K, V>()
  return (key) => {
    let value = cache.get(key)
    if (value === undefined) {
      value = build(key)
      cache.set(key, value)
    }
    return value
  }
}

const byId = <T extends { id: string }>(list: T[]) => new Map(list.map((entry) => [entry.id, entry]))

export const itemIndex = cached((items: StockItem[]) => byId(items))
export const recipeIndex = cached((recipes: Recipe[]) => byId(recipes))
export const productIndex = cached((products: Product[]) => byId(products))

const priceIndex = cached((prices: SupplierPrice[]) => {
  const index = new Map<string, SupplierPrice[]>()
  for (const price of prices) {
    const key = `${price.supplierId}|${price.itemKey}`
    const list = index.get(key)
    if (list) list.push(price)
    else index.set(key, [price])
  }
  for (const list of index.values()) list.sort((a, b) => a.from.getTime() - b.from.getTime())
  return index
})

/** Price history of an item at its supplier, oldest first. */
export function priceHistory(world: DemoWorld, item: StockItem): SupplierPrice[] {
  return item.supplierId ? (priceIndex(world.supplierPrices).get(`${item.supplierId}|${item.key}`) ?? []) : []
}

/** What a unit of the item cost on a date. Without a date: what it costs now. */
export function itemCostAt(world: DemoWorld, item: StockItem, date?: Date): number {
  if (!date) return item.cost
  let cost: number | undefined
  for (const price of priceHistory(world, item)) {
    if (price.from <= date) cost = price.price
  }
  return cost ?? item.cost
}

/** The usable share of a batch: portions it gives, less the share lost in preparation. */
const netYield = (recipe: Recipe) => recipe.yield * (1 - recipe.lossPct)

/** Cost of one portion, from ingredient costs, sub-recipes and yield (spec 7.3). */
export function recipePortionCost(world: DemoWorld, recipe: Recipe, date?: Date): number {
  const items = itemIndex(world.stockItems)
  const recipes = recipeIndex(world.recipes)
  let batch = 0
  for (const line of recipe.lines) {
    const item = items.get(line.itemId)
    if (item) batch += line.qty * itemCostAt(world, item, date)
  }
  for (const component of recipe.components) {
    const sub = recipes.get(component.recipeId)
    if (sub) batch += component.portions * recipePortionCost(world, sub, date)
  }
  return batch / netYield(recipe)
}

/** Cost of selling one of a product: its recipe, or the item it is resold as. 0 when neither is known. */
export function productCost(world: DemoWorld, product: Product, date?: Date): number {
  if (product.recipeId) {
    const recipe = recipeIndex(world.recipes).get(product.recipeId)
    return recipe ? recipePortionCost(world, recipe, date) : 0
  }
  if (product.resaleItemId) {
    const item = itemIndex(world.stockItems).get(product.resaleItemId)
    return item ? itemCostAt(world, item, date) : 0
  }
  return 0
}

function addUsage(world: DemoWorld, recipe: Recipe, portions: number, into: Map<string, number>): void {
  const scale = portions / netYield(recipe)
  for (const line of recipe.lines) into.set(line.itemId, (into.get(line.itemId) ?? 0) + line.qty * scale)
  for (const component of recipe.components) {
    const sub = recipeIndex(world.recipes).get(component.recipeId)
    if (sub) addUsage(world, sub, component.portions * scale, into)
  }
}

const usageCache = new WeakMap<Recipe[], Map<string, [itemId: string, qty: number][]>>()

/** Stock one sale of a product draws down, sub-recipes resolved to their ingredients. */
export function usagePerSale(world: DemoWorld, productId: string): [itemId: string, qty: number][] {
  let cache = usageCache.get(world.recipes)
  if (!cache) {
    cache = new Map()
    usageCache.set(world.recipes, cache)
  }
  let lines = cache.get(productId)
  if (!lines) {
    const product = productIndex(world.products).get(productId)
    const usage = new Map<string, number>()
    if (product?.recipeId) {
      const recipe = recipeIndex(world.recipes).get(product.recipeId)
      if (recipe) addUsage(world, recipe, 1, usage)
    } else if (product?.resaleItemId) {
      usage.set(product.resaleItemId, 1)
    }
    lines = [...usage.entries()]
    cache.set(productId, lines)
  }
  return lines
}

function usageOf(world: DemoWorld, productIds: string[], qty: number[]): Map<string, number> {
  const usage = new Map<string, number>()
  productIds.forEach((productId, index) => {
    if (qty[index] === 0) return
    for (const [itemId, perSale] of usagePerSale(world, productId)) {
      usage.set(itemId, (usage.get(itemId) ?? 0) + perSale * qty[index])
    }
  })
  return usage
}

/** What the recipes say was used on one business date (by day index of the unit's sales). */
export function theoreticalUsageOnDay(world: DemoWorld, unitId: string, day: number): Map<string, number> {
  const cube = world.sales[unitId]
  return cube ? usageOf(world, cube.productIds, dayProductQty(cube, day)) : new Map()
}

/** What the recipes say was used between two moments. */
export function theoreticalUsageBetween(world: DemoWorld, unit: SeedUnit, from: Date, to: Date): Map<string, number> {
  const cube = world.sales[unit.id]
  return cube ? usageOf(world, cube.productIds, productQtyBetween(cube, unit, from, to)) : new Map()
}

/** Theoretical cost of goods sold on one business date, at the prices in effect that day. */
export function costOfGoodsOnDay(world: DemoWorld, unitId: string, day: number, date: Date): number {
  const cube = world.sales[unitId]
  if (!cube) return 0
  const products = productIndex(world.products)
  const qty = dayProductQty(cube, day)
  let cost = 0
  cube.productIds.forEach((productId, index) => {
    if (qty[index] === 0) return
    const product = products.get(productId)
    if (product) cost += qty[index] * productCost(world, product, date)
  })
  return cost
}
