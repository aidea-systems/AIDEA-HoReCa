import { useQuery } from '@tanstack/react-query'

import { PageHeader } from '@/design/patterns'
import { listProducts } from '@/data/repositories'
import { CATALOGUE_DAYS, Catalogue, CatalogueKpis, ProductDrawer } from '@/modules/analytics/Catalogue'
import { Portfolio } from '@/modules/analytics/Portfolio'
import { ImportFreshness, ModuleTabs, useRecordParam, useUnit } from '@/modules/shared'

import { PRODUCT_PORTFOLIO } from '../config'

/**
 * Menu (spec 8.5, Cafe PRD 9.1): the product catalogue with category, imported
 * price, allergens and the recipe behind each product, and the product
 * portfolio on the shared quadrant. The catalogue itself is shared: a cafe
 * shows it as it is.
 */
export function Menu() {
  const { unitId, unitName, labelOf } = useUnit()
  const [recordId, setRecord] = useRecordParam()
  const products = useQuery({ queryKey: ['unit', unitId, 'products', CATALOGUE_DAYS], queryFn: () => listProducts(unitId, CATALOGUE_DAYS) })

  return (
    <div data-slot="cafe-menu" className="space-y-6">
      <PageHeader title={labelOf('menu', 'Menu')} context={unitName} meta={<ImportFreshness source={products.data?.import} />} />
      <CatalogueKpis products={products} />
      <ModuleTabs
        label="Menu views"
        tabs={[
          { id: 'catalogue', label: 'Catalogue', content: <Catalogue products={products} onOpen={setRecord} selected={recordId} /> },
          { id: 'portfolio', label: PRODUCT_PORTFOLIO.title, content: <Portfolio config={PRODUCT_PORTFOLIO} /> },
        ]}
      />
      <ProductDrawer products={products} recordId={recordId} onClose={() => setRecord(null)} />
    </div>
  )
}
