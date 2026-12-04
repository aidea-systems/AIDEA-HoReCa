import { describe, expect, it } from 'vitest'

import { catalogueFor, ROOM_STANDARD_ITEMS } from './catalogue'
import { SEED_UNITS } from './organization'

describe('catalogue', () => {
  for (const unit of SEED_UNITS) {
    const catalogue = catalogueFor(unit.industry, { barMenu: unit.barMenu, services: unit.restaurant?.services.map((service) => service.id) })
    const keys = new Set(catalogue.stock.map((item) => item.key))
    const subs = new Set(catalogue.subRecipes.map((recipe) => recipe.key))

    it(`${unit.name}: 120 to 200 stock items with unique keys`, () => {
      expect(keys.size).toBe(catalogue.stock.length)
      expect(catalogue.stock.length).toBeGreaterThanOrEqual(120)
      expect(catalogue.stock.length).toBeLessThanOrEqual(200)
      for (const item of catalogue.stock) expect(item.cost, item.name).toBeGreaterThan(0)
    })

    it(`${unit.name}: every recipe line names a stocked item`, () => {
      const missing: string[] = []
      for (const product of catalogue.products) {
        if (product.resale && !keys.has(product.resale)) missing.push(`${product.name}: ${product.resale}`)
        for (const line of product.lines) if (!keys.has(line.key) || !(line.qty > 0)) missing.push(`${product.name}: ${line.key}`)
        for (const component of product.components) if (!subs.has(component.key)) missing.push(`${product.name}: @${component.key}`)
        if (!product.resale && product.lines.length === 0 && product.components.length === 0) missing.push(`${product.name}: no recipe`)
        if (!(product.price > 0)) missing.push(`${product.name}: no price`)
      }
      for (const recipe of catalogue.subRecipes) for (const line of recipe.lines) if (!keys.has(line.key)) missing.push(`${recipe.name}: ${line.key}`)
      expect(missing).toEqual([])
    })

    if (unit.industry !== 'hotel') {
      it(`${unit.name}: 40 to 80 products with unique names`, () => {
        expect(new Set(catalogue.products.map((product) => product.name)).size).toBe(catalogue.products.length)
        expect(catalogue.products.length).toBeGreaterThanOrEqual(40)
        expect(catalogue.products.length).toBeLessThanOrEqual(80)
      })
    }
  }

  it('room standards name stocked hotel amenities', () => {
    const keys = new Set(catalogueFor('hotel').stock.map((item) => item.key))
    for (const key of ROOM_STANDARD_ITEMS) expect(keys.has(key), key).toBe(true)
  })
})
