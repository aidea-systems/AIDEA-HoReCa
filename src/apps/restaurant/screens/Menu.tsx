import { useQuery } from '@tanstack/react-query'

import { formatNumber } from '@/core/format'
import { DataTable, PageHeader, type DataTableColumn } from '@/design/patterns'
import { getMenuStructure, listProducts, type MenuSectionView, type ProductView } from '@/data/repositories'
import { CATALOGUE_DAYS, Catalogue, CatalogueKpis, ProductDrawer, type CatalogueConfig } from '@/modules/analytics/Catalogue'
import { Portfolio } from '@/modules/analytics/Portfolio'
import { ImportFreshness, ModuleTabs, NO_VALUE, loadError, statusOf, useRecordParam, useUnit } from '@/modules/shared'

import { MENU_ENGINEERING } from '../config'

/**
 * Menu (spec 8.6, Restaurant PRD 11): the dishes with the section, the course
 * and the service periods they are on, the detail of one dish with its
 * allergens and recipe, the sections of the menu, and menu engineering on the
 * shared quadrant. The catalogue is the shared one, with what a menu adds.
 */
export function Menu() {
  const { unitId, unitName, labelOf } = useUnit()
  const [recordId, setRecord] = useRecordParam()
  const products = useQuery({ queryKey: ['unit', unitId, 'products', CATALOGUE_DAYS], queryFn: () => listProducts(unitId, CATALOGUE_DAYS) })
  const structure = useQuery({ queryKey: ['unit', unitId, 'menu-structure'], queryFn: () => getMenuStructure(unitId) })

  const services = structure.data?.services ?? []
  const serviceName = new Map(services.map((service) => [service.id, service.name]))
  const placeOf = (product: ProductView) => structure.data?.items[product.id]
  const servedAt = (serviceIds: string[] | undefined) => (serviceIds && serviceIds.length > 0 ? (serviceIds.length === services.length && services.length > 1 ? 'Every service' : serviceIds.map((id) => serviceName.get(id) ?? id).join(', ')) : NO_VALUE)

  const config: CatalogueConfig = {
    label: 'Dishes of the menu',
    group: { label: 'Section', one: 'section', many: 'sections' },
    columns: [
      {
        id: 'course',
        header: 'Course and service',
        hideOnPhone: true,
        sortValue: (product) => placeOf(product)?.course ?? 'zz',
        cell: (product) => (placeOf(product) ? `${placeOf(product)?.course} · ${servedAt(placeOf(product)?.serviceIds)}` : NO_VALUE),
      },
    ],
    filter: { id: 'service', label: 'Served at', options: services.map((service) => ({ value: service.id, label: service.name })), matches: (product, value) => placeOf(product)?.serviceIds.includes(value) ?? false },
    searchText: (product) => placeOf(product)?.course ?? '',
    facts: (product) => [
      { label: 'Course', value: placeOf(product)?.course ?? NO_VALUE },
      { label: 'Served at', value: servedAt(placeOf(product)?.serviceIds) },
    ],
  }

  const sectionColumns: DataTableColumn<MenuSectionView>[] = [
    { id: 'section', header: 'Section', cell: (section) => <span className="font-medium text-foreground">{section.name}</span> },
    { id: 'course', header: 'Course', sortValue: (section) => section.course, cell: (section) => section.course },
    { id: 'dishes', header: 'Dishes', align: 'right', sortValue: (section) => section.items, cell: (section) => formatNumber(section.items) },
    { id: 'services', header: 'Served at', hideOnPhone: true, cell: (section) => servedAt(section.serviceIds) },
  ]

  return (
    <div data-slot="restaurant-menu" className="space-y-6">
      <PageHeader title={labelOf('menu', 'Menu')} context={unitName} meta={<ImportFreshness source={products.data?.import} />} />
      <CatalogueKpis products={products} config={config} />
      <ModuleTabs
        label="Menu views"
        tabs={[
          { id: 'dishes', label: 'Dishes', content: <Catalogue products={products} config={config} onOpen={setRecord} selected={recordId} /> },
          {
            id: 'structure',
            label: 'Structure',
            content: (
              <DataTable
                label="Sections of the menu"
                rows={structure.data?.sections ?? []}
                columns={sectionColumns}
                getRowId={(section) => section.name}
                pageSize={20}
                status={statusOf(structure)}
                error={loadError('The menu structure', structure)}
                empty={{ title: 'The menu has no sections yet', description: 'Sections appear once the POS import has delivered the menu.' }}
              />
            ),
          },
          { id: 'engineering', label: MENU_ENGINEERING.title, content: <Portfolio config={MENU_ENGINEERING} /> },
        ]}
      />
      <ProductDrawer products={products} config={config} recordId={recordId} onClose={() => setRecord(null)} />
    </div>
  )
}
