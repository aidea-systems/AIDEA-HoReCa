import type { ReactNode } from 'react'
import { Link } from 'react-router'

import { formatDate, formatMoney, formatNumber, formatPercent } from '@/core/format'
import { DataTable, KpiCard, RecordDrawer, StatusChip, SummaryFacts, type DataTableColumn, type DataTableFilter } from '@/design/patterns'
import type { ProductListView, ProductView } from '@/data/repositories'

import { NO_VALUE, countOf, define, loadError, percentOrDash, statusOf, useUnit, wordsOf } from '../shared'

/** How many completed days "sold" looks back, here and on the quadrant beside it. */
export const CATALOGUE_DAYS = 28
const RECIPE_SOURCE = 'Recipes and supplier prices entered here; prices imported'

/**
 * The imported catalogue as a Menu screen shows it: what is sold, at what
 * price, with which allergens and from which recipe. An application adds what
 * its menu knows on top: the course and the service periods of a dish.
 */
export interface CatalogueConfig {
  /** Accessible name of the table: "Product catalogue". */
  label?: string
  /** What a group of the catalogue is called. A category by default; a section of a menu. */
  group?: { label: string; one: string; many: string }
  /** Extra columns, placed after the group. Keep the table at seven columns or fewer. */
  columns?: DataTableColumn<ProductView>[]
  /** A third filter in place of the one on recipes. */
  filter?: DataTableFilter<ProductView>
  /** More words to search by. */
  searchText?: (product: ProductView) => string
  /** Extra facts in the drawer of one item. */
  facts?: (product: ProductView) => { label: string; value: ReactNode }[]
}

type ProductsQuery = { data?: ProductListView; isPending: boolean; isError: boolean; refetch: () => unknown }

const CATEGORY = { label: 'Category', one: 'category', many: 'categories' }
const periodOf = (view: ProductListView | undefined) => (view ? `${formatDate(view.period.from)} to ${formatDate(view.period.to)}` : `The last ${CATALOGUE_DAYS} completed days`)

/** Four figures about the catalogue: its size, how much of it is costed, declares allergens, and did not sell. */
export function CatalogueKpis({ products, config = {} }: { products: ProductsQuery; config?: CatalogueConfig }) {
  const { t } = useUnit()
  const view = products.data
  const rows = view?.products ?? []
  const source = view?.import?.source ?? 'POS import'
  const group = config.group ?? CATEGORY
  const items = t('item', { plural: true })
  const groups = new Set(rows.map((product) => product.category)).size
  const costed = rows.filter((product) => product.costed)
  const declared = rows.filter((product) => product.allergens.length > 0)
  const unsold = rows.filter((product) => product.qty === 0)
  const kpi = { status: statusOf(products), empty: { title: `No ${items.toLowerCase()} are imported yet` }, error: loadError('The catalogue', products) }
  const some = view !== undefined && rows.length > 0

  return (
    <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
      <KpiCard
        label={items}
        value={some ? formatNumber(rows.length) : undefined}
        {...kpi}
        definition={define(`${items} in the catalogue of this ${t('location', { lower: true })}, as imported from the POS.`, source, view?.calculatedAt, `Every ${t('item', { lower: true })} the import has delivered and mapped.`)}
        footer={some ? <p className="text-sm text-muted-foreground">In {countOf(groups, group.one, group.many)}</p> : undefined}
      />
      <KpiCard
        label="With a known cost"
        value={some ? `${formatNumber(costed.length)} of ${formatNumber(rows.length)}` : undefined}
        {...kpi}
        definition={define(`${items} tied to a recipe, or sold as bought with a purchase price. Only these have an estimated margin.`, RECIPE_SOURCE, view?.calculatedAt, `All ${items.toLowerCase()} of the catalogue.`)}
        footer={some && rows.length > costed.length ? <StatusChip size="sm" tone="warn" label={`${rows.length - costed.length} without a recipe`} /> : undefined}
      />
      <KpiCard
        label="Declaring allergens"
        value={some ? `${formatNumber(declared.length)} of ${formatNumber(rows.length)}` : undefined}
        {...kpi}
        definition={define(`${items} with at least one allergen on record.`, 'Allergens entered here against the imported catalogue', view?.calculatedAt, 'One with none on record shows "None declared": that is not a statement that it is free of allergens.')}
      />
      <KpiCard
        label={`Not sold in ${CATALOGUE_DAYS} days`}
        value={some ? formatNumber(unsold.length) : undefined}
        {...kpi}
        definition={define(`${items} of the catalogue with no sales in the last ${CATALOGUE_DAYS} completed days.`, source, view?.calculatedAt, `${periodOf(view)}. The day that is still trading is left out.`)}
      />
    </div>
  )
}

function RecipeCell({ product, recipes }: { product: ProductView; recipes: string | null }) {
  if (product.recipe) {
    return recipes ? (
      <Link to={`${recipes}?record=${encodeURIComponent(product.recipe.id)}`} onClick={(event) => event.stopPropagation()} className="font-medium text-primary hover:underline">
        {product.recipe.name}
      </Link>
    ) : (
      product.recipe.name
    )
  }
  if (product.resaleItem) return <span className="text-muted-foreground">Sold as bought</span>
  return <StatusChip tone="warn" label="No recipe" />
}

/** The catalogue as a table. A row opens the drawer of its item. */
export function Catalogue({ products, config = {}, onOpen, selected }: { products: ProductsQuery; config?: CatalogueConfig; onOpen: (id: string) => void; selected: string | null }) {
  const { t, linkTo } = useUnit()
  const view = products.data
  const rows = view?.products ?? []
  const source = view?.import?.source ?? 'POS import'
  const group = config.group ?? CATEGORY
  const item = t('item')
  const items = t('item', { plural: true, lower: true })
  const recipes = linkTo('recipes')
  const groups = [...new Set(rows.map((product) => product.category))]
  const allergens = [...new Set(rows.flatMap((product) => product.allergens))].sort()

  const columns: DataTableColumn<ProductView>[] = [
    { id: 'product', header: item, sortValue: (product) => product.name, cell: (product) => <span className="font-medium text-foreground">{product.name}</span> },
    { id: 'category', header: group.label, hideOnPhone: true, sortValue: (product) => product.category, cell: (product) => product.category },
    ...(config.columns ?? []),
    {
      id: 'price',
      header: 'Price',
      align: 'right',
      sortValue: (product) => product.price,
      cell: (product) => formatMoney(product.price),
      definition: define('The selling price net of VAT, as imported. It is set in the POS and cannot be changed here.', source, view?.calculatedAt, 'The price of the latest import.'),
    },
    {
      id: 'allergens',
      header: 'Allergens',
      hideOnPhone: true,
      sortValue: (product) => product.allergens.length,
      cell: (product) => (product.allergens.length > 0 ? product.allergens.map(wordsOf).join(', ') : <span className="text-muted-foreground">None declared</span>),
    },
    { id: 'recipe', header: 'Recipe', hideOnPhone: true, sortValue: (product) => product.recipe?.name ?? (product.resaleItem ? 'zz' : 'zzz'), cell: (product) => <RecipeCell product={product} recipes={recipes} /> },
    {
      id: 'sold',
      header: `Sold, ${CATALOGUE_DAYS} days`,
      align: 'right',
      hideOnPhone: true,
      sortValue: (product) => product.qty,
      cell: (product) => formatNumber(product.qty),
      definition: define('Units sold in the period, from the imported sales.', source, view?.calculatedAt, `${periodOf(view)}. The day that is still trading is left out.`),
    },
  ]

  const recipeFilter: DataTableFilter<ProductView> = {
    id: 'recipe',
    label: 'Recipe',
    options: [
      { value: 'recipe', label: 'Has a recipe' },
      { value: 'resale', label: 'Sold as bought' },
      { value: 'none', label: 'No recipe' },
    ],
    matches: (product, value) => (value === 'recipe' ? product.recipe !== undefined : value === 'resale' ? product.resaleItem !== undefined : !product.costed),
  }

  return (
    <DataTable
      label={config.label ?? `${item} catalogue`}
      rows={rows}
      columns={columns}
      getRowId={(product) => product.id}
      searchText={(product) => `${product.name} ${product.category} ${product.allergens.join(' ')} ${config.searchText?.(product) ?? ''}`}
      searchPlaceholder={`Search ${items}`}
      filters={[
        { id: 'category', label: group.label, options: groups.map((name) => ({ value: name, label: name })), matches: (product, value) => product.category === value },
        { id: 'allergen', label: 'Contains', options: allergens.map((allergen) => ({ value: allergen, label: wordsOf(allergen) })), matches: (product, value) => product.allergens.includes(value) },
        config.filter ?? recipeFilter,
      ]}
      pageSize={12}
      onRowClick={(product) => onOpen(product.id)}
      selectedRowId={selected ?? undefined}
      status={statusOf(products)}
      error={loadError('The catalogue', products)}
      empty={{ title: `No ${items} yet`, description: 'The catalogue appears here once the POS import has delivered it.' }}
    />
  )
}

/** One item of the catalogue: price, estimated cost and margin, allergens and what it is made from. */
export function ProductDrawer({ products, config = {}, recordId, onClose }: { products: ProductsQuery; config?: CatalogueConfig; recordId: string | null; onClose: () => void }) {
  const { linkTo, t } = useUnit()
  const product = (products.data?.products ?? []).find((entry) => entry.id === recordId)
  const period = periodOf(products.data)
  const recipe = product?.recipe ? linkTo('recipes', { record: product.recipe.id }) : null
  const stock = product?.resaleItem ? linkTo('inventory', { record: product.resaleItem.id }) : null
  const item = t('item', { lower: true })
  return (
    <RecordDrawer
      open={recordId !== null}
      onOpenChange={(next) => (next ? undefined : onClose())}
      title={product?.name ?? t('item')}
      subtitle={product?.category}
      chip={product && !product.costed ? <StatusChip tone="warn" label="No recipe" /> : undefined}
      status={products.isPending ? 'loading' : product ? 'ready' : 'empty'}
      empty={{ title: `This ${item} is not in the catalogue`, description: 'It may have been removed from the POS since the link was made.' }}
      summary={
        product ? (
          <div className="space-y-4">
            <SummaryFacts
              facts={[
                { label: 'Price, imported', value: formatMoney(product.price) },
                { label: 'Estimated cost', value: product.costed ? formatMoney(product.unitCost) : NO_VALUE },
                { label: 'Estimated margin', value: product.costed ? `${formatMoney(product.unitMargin)} · ${percentOrDash(product.marginShare, 1)}` : NO_VALUE },
                { label: `Sold, ${CATALOGUE_DAYS} days`, value: formatNumber(product.qty) },
                { label: `Sales, ${CATALOGUE_DAYS} days`, value: formatMoney(product.revenue) },
                { label: `Sold, ${CATALOGUE_DAYS} days before`, value: formatNumber(product.previousQty) },
                ...(config.facts?.(product) ?? []),
              ]}
            />
            <div className="space-y-1">
              <h3 className="text-xs text-muted-foreground">Allergens</h3>
              {product.allergens.length > 0 ? (
                <ul className="flex flex-wrap gap-1.5">
                  {product.allergens.map((allergen) => (
                    <li key={allergen}>
                      <StatusChip label={wordsOf(allergen)} />
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="text-base text-foreground">None declared</p>
              )}
            </div>
            <div className="space-y-1">
              <h3 className="text-xs text-muted-foreground">What it is made from</h3>
              {product.recipe ? (
                recipe ? (
                  <Link to={recipe} className="text-base font-medium text-primary hover:underline">
                    Recipe: {product.recipe.name}
                  </Link>
                ) : (
                  <p className="text-base text-foreground">Recipe: {product.recipe.name}</p>
                )
              ) : product.resaleItem ? (
                stock ? (
                  <Link to={stock} className="text-base font-medium text-primary hover:underline">
                    Sold as bought: {product.resaleItem.name}
                  </Link>
                ) : (
                  <p className="text-base text-foreground">Sold as bought: {product.resaleItem.name}</p>
                )
              ) : (
                <p className="text-base text-foreground">No recipe is tied to this {item}, so its cost and margin are not known.</p>
              )}
            </div>
            <p className="text-sm text-muted-foreground">
              {period}. Cost and margin are estimates from the recipe and current supplier prices{product.marginShare !== null ? `; the margin is ${formatPercent(product.marginShare, 1)} of the price` : ''}.
            </p>
          </div>
        ) : undefined
      }
    />
  )
}
