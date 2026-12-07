import { useQuery } from '@tanstack/react-query'

import { PageHeader } from '@/design/patterns'
import { listProducts } from '@/data/repositories'
import { CATALOGUE_DAYS, Catalogue, CatalogueKpis, ProductDrawer } from '@/modules/analytics/Catalogue'
import { Portfolio } from '@/modules/analytics/Portfolio'
import { ImportFreshness, ModuleTabs, useRecordParam, useUnit } from '@/modules/shared'

import { BAR_PORTFOLIO } from '../config'

/**
 * Bar menu (spec 5.2, Nightclub PRD 13.5): the drinks of the bars with their
 * imported price and the pour recipe behind each, and bar product performance
 * on the shared quadrant. The catalogue is the shared one, as the other
 * applications show it.
 */
export function BarMenu() {
  const { unitId, unitName, labelOf } = useUnit()
  const [recordId, setRecord] = useRecordParam()
  const products = useQuery({ queryKey: ['unit', unitId, 'products', CATALOGUE_DAYS], queryFn: () => listProducts(unitId, CATALOGUE_DAYS) })

  return (
    <div data-slot="nightclub-bar-menu" className="space-y-6">
      <PageHeader title={labelOf('menu', 'Bar menu')} context={unitName} meta={<ImportFreshness source={products.data?.import} />} />
      <CatalogueKpis products={products} />
      <ModuleTabs
        label="Bar menu views"
        tabs={[
          { id: 'catalogue', label: 'Drinks', content: <Catalogue products={products} onOpen={setRecord} selected={recordId} /> },
          { id: 'portfolio', label: BAR_PORTFOLIO.title, content: <Portfolio config={BAR_PORTFOLIO} /> },
        ]}
      />
      <ProductDrawer products={products} recordId={recordId} onClose={() => setRecord(null)} />
    </div>
  )
}
