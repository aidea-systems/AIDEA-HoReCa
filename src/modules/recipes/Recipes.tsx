import { useQuery } from '@tanstack/react-query'
import { Link } from 'react-router'

import type { RecipesConfig } from '@/core/packs'
import { formatChange, formatDate, formatMoney, formatNumber, formatPercent } from '@/core/format'
import { DataTable, EmptyState, KpiCard, PageHeader, RecordDrawer, StatusChip, SummaryFacts, type DataTableColumn } from '@/design/patterns'
import { getConsumption, getRecipe, listRecipes, type ConsumptionRowView, type RecipeView } from '@/data/repositories'

import { ImportChip, ImportFreshness, ModuleTabs, NO_VALUE, countOf, define, loadError, percentOrDash, quantity, signedMoney, signedQuantity, statusOf, useRecordParam, useUnit } from '../shared'

const SOURCE = 'Recipes and supplier prices entered here; prices and quantities sold imported from the point of sale'
/** A count line is worth a look when this share of the expected use is unaccounted for. */
const CONSUMPTION_FLAG = 0.05

/** Liquids as pours where the pack asks for them: 0.03 L is "30 ml". */
function recipeQuantity(qty: number, unit: string, pour: RecipesConfig['pourSizes']): string {
  if (pour && unit === 'L') return quantity(qty * (pour.unit === 'ml' ? 1000 : 100), pour.unit)
  return quantity(qty, unit)
}

/**
 * Recipes (spec 8.3): the list with estimated cost and margin, the cost roll-up
 * of one recipe, and expected against actual consumption. What the cost is
 * called, sub-recipes and pour sizes come from the pack.
 */
export function Recipes({ config }: { config: RecipesConfig }) {
  const { unitId, unitName, labelOf, t } = useUnit()
  const [recordId, setRecord] = useRecordParam()
  const recipes = useQuery({ queryKey: ['unit', unitId, 'recipes'], queryFn: () => listRecipes(unitId) })
  const consumption = useQuery({ queryKey: ['unit', unitId, 'consumption'], queryFn: () => getConsumption(unitId) })

  const rows = recipes.data ?? []
  const priced = rows.filter((recipe) => recipe.costShare !== null)
  const soldCost = priced.reduce((total, recipe) => total + recipe.portionCost * recipe.sold, 0)
  const soldRevenue = priced.reduce((total, recipe) => total + (recipe.product?.price ?? 0) * recipe.sold, 0)
  const above = priced.filter((recipe) => (recipe.costShare ?? 0) > config.targetCostShare)
  const rising = rows.filter((recipe) => recipe.costChange >= 0.02)
  const unexplained = (consumption.data?.rows ?? []).filter((row) => row.variance > 0).reduce((total, row) => total + row.varianceValue, 0)
  const worst = consumption.data?.rows.find((row) => row.variance > 0 && row.varianceShare >= CONSUMPTION_FLAG)
  const target = formatPercent(config.targetCostShare)
  const item = t('item').toLowerCase()

  return (
    <div data-slot="recipes" className="space-y-6">
      <PageHeader title={labelOf('recipes', 'Recipes')} context={unitName} meta={<ImportChip unitId={unitId} />} />

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <KpiCard
          label={`${config.costLabel} share`}
          value={recipes.data ? percentOrDash(soldRevenue > 0 ? soldCost / soldRevenue : null, 1) : undefined}
          status={statusOf(recipes)}
          error={loadError('The cost share', recipes)}
          estimate
          target={soldRevenue > 0 ? { label: `Target ${target} or less`, progress: soldCost / soldRevenue / config.targetCostShare } : undefined}
          definition={define(
            `${config.costLabel} of everything sold in the last 28 days, divided by its sales value at list price: recipe cost per portion multiplied by portions sold.`,
            SOURCE,
            consumption.data?.calculatedAt,
            `${countOf(priced.length, `${item} with a recipe`, `${item}s with a recipe`)}. Discounts are not taken off.`,
          )}
        />
        <KpiCard
          label="Above target"
          value={recipes.data ? countOf(above.length, 'recipe') : undefined}
          status={statusOf(recipes)}
          error={loadError('The recipes', recipes)}
          estimate
          definition={define(`Recipes whose ${config.costLabel.toLowerCase()} is more than ${target} of the price of the ${item} they make.`, SOURCE, consumption.data?.calculatedAt, `${countOf(priced.length, 'recipe')} with a price.`)}
        />
        <KpiCard
          label="Cost rising"
          value={recipes.data ? countOf(rising.length, 'recipe') : undefined}
          status={statusOf(recipes)}
          error={loadError('The recipes', recipes)}
          definition={define('Recipes whose cost per portion rose by 2% or more in the last 28 days, because a supplier raised the price of an ingredient.', 'Supplier price lists entered here', consumption.data?.calculatedAt, `All ${rows.length} recipes.`)}
        />
        <KpiCard
          label="Used beyond what was sold"
          value={consumption.data ? formatMoney(unexplained) : undefined}
          status={statusOf(consumption)}
          error={loadError('The consumption', consumption)}
          empty={{ title: 'No stock count yet' }}
          estimate
          definition={define(
            'Ingredients the stock counts say were used, less what recipes and imported sales say should have been used, at cost. Only ingredients used beyond the expected quantity are added up.',
            SOURCE,
            consumption.data?.calculatedAt,
            consumption.data ? `Between the counts of ${formatDate(consumption.data.from)} and ${formatDate(consumption.data.to)}. Ingredients in no recipe are left out.` : 'Needs at least one stock count.',
          )}
          footer={worst ? <p className="truncate text-sm text-muted-foreground">Largest share: {worst.name}, {formatChange(worst.varianceShare)}</p> : undefined}
        />
      </div>

      <ModuleTabs
        label="Recipe views"
        tabs={[
          { id: 'recipes', label: 'Recipes', content: <RecipeList config={config} recipes={recipes} onOpen={setRecord} selected={recordId} itemWord={t('item')} /> },
          { id: 'consumption', label: 'Expected against actual', count: (consumption.data?.rows ?? []).filter((row) => row.variance > 0 && row.varianceShare >= CONSUMPTION_FLAG).length, content: <Consumption unitId={unitId} /> },
        ]}
      />

      <RecipeDrawer recipeId={recordId} config={config} onClose={() => setRecord(null)} onOpen={setRecord} />
    </div>
  )
}

function RecipeList({
  config,
  recipes,
  onOpen,
  selected,
  itemWord,
}: {
  config: RecipesConfig
  recipes: { data?: RecipeView[]; isPending: boolean; isError: boolean; refetch: () => unknown }
  onOpen: (id: string) => void
  selected: string | null
  itemWord: string
}) {
  const rows = recipes.data ?? []
  const categories = [...new Set(rows.flatMap((recipe) => (recipe.product ? [recipe.product.category] : [])))].sort()
  const columns: DataTableColumn<RecipeView>[] = [
    {
      id: 'recipe',
      header: 'Recipe',
      sortValue: (recipe) => recipe.name,
      cell: (recipe) => (
        <span className="block min-w-0">
          <span className="block truncate font-medium text-foreground">{recipe.name}</span>
          <span className="block truncate text-sm text-muted-foreground">{recipe.product?.category ?? 'Used in other recipes'}</span>
        </span>
      ),
    },
    { id: 'price', header: 'Price', align: 'right', hideOnPhone: true, sortValue: (recipe) => recipe.product?.price, cell: (recipe) => (recipe.product ? formatMoney(recipe.product.price) : NO_VALUE) },
    {
      id: 'cost',
      header: config.costLabel,
      align: 'right',
      sortValue: (recipe) => recipe.portionCost,
      cell: (recipe) => formatMoney(recipe.portionCost),
      definition: define('Estimated cost of one portion: the quantity of every ingredient at its current supplier price, divided by the portions a batch gives after preparation loss.', SOURCE, undefined, 'An estimate: it follows the recipe, not what was actually poured or plated.'),
    },
    {
      id: 'share',
      header: 'Cost share',
      align: 'right',
      sortValue: (recipe) => recipe.costShare,
      cell: (recipe) =>
        recipe.costShare === null ? NO_VALUE : recipe.costShare > config.targetCostShare ? <StatusChip tone="warn" label={formatPercent(recipe.costShare, 1)} /> : formatPercent(recipe.costShare, 1),
      definition: define(`${config.costLabel} of a portion divided by the price of the ${itemWord.toLowerCase()}. Flagged above ${formatPercent(config.targetCostShare)}.`, SOURCE, undefined, 'Recipes that make something with a price.'),
    },
    { id: 'margin', header: 'Margin', align: 'right', hideOnPhone: true, sortValue: (recipe) => recipe.margin, cell: (recipe) => (recipe.margin === null ? NO_VALUE : formatMoney(recipe.margin)) },
    {
      id: 'change',
      header: 'Cost, 28 days',
      align: 'right',
      hideOnPhone: true,
      sortValue: (recipe) => recipe.costChange,
      cell: (recipe) => (Math.abs(recipe.costChange) < 0.001 ? <span className="text-muted-foreground">No change</span> : formatChange(recipe.costChange)),
    },
    { id: 'sold', header: 'Sold, 28 days', align: 'right', hideOnPhone: true, sortValue: (recipe) => recipe.sold, cell: (recipe) => (recipe.product ? formatNumber(recipe.sold) : NO_VALUE) },
  ]
  return (
    <DataTable
      label="Recipes"
      rows={rows}
      columns={columns}
      getRowId={(recipe) => recipe.id}
      searchText={(recipe) => `${recipe.name} ${recipe.product?.category ?? ''}`}
      searchPlaceholder="Search recipes"
      filters={[
        { id: 'category', label: 'Category', options: categories.map((category) => ({ value: category, label: category })), matches: (recipe, value) => recipe.product?.category === value },
        {
          id: 'flag',
          label: 'Cost',
          options: [
            { value: 'above', label: 'Above target' },
            { value: 'rising', label: 'Rising' },
          ],
          matches: (recipe, value) => (value === 'above' ? (recipe.costShare ?? 0) > config.targetCostShare : recipe.costChange >= 0.02),
        },
        ...(config.subRecipes
          ? [
              {
                id: 'kind',
                label: 'Kind',
                options: [
                  { value: 'product', label: `Makes a ${itemWord.toLowerCase()}` },
                  { value: 'sub-recipe', label: 'Sub-recipe' },
                ],
                matches: (recipe: RecipeView, value: string) => recipe.kind === value,
              },
            ]
          : []),
      ]}
      pageSize={12}
      onRowClick={(recipe) => onOpen(recipe.id)}
      selectedRowId={selected ?? undefined}
      status={statusOf(recipes)}
      error={loadError('The recipes', recipes)}
      empty={{ title: 'No recipes yet', description: 'A recipe ties what is sold to the ingredients it uses, so cost and expected use can be worked out.' }}
    />
  )
}

function Consumption({ unitId }: { unitId: string }) {
  const { linkTo } = useUnit()
  const consumption = useQuery({ queryKey: ['unit', unitId, 'consumption'], queryFn: () => getConsumption(unitId) })
  const view = consumption.data
  const inventory = linkTo('inventory')
  const columns: DataTableColumn<ConsumptionRowView>[] = [
    {
      id: 'item',
      header: 'Ingredient',
      sortValue: (row) => row.name,
      cell: (row) => (
        <span className="block min-w-0">
          {inventory ? (
            <Link to={`${inventory}?record=${row.itemId}`} className="block truncate font-medium text-foreground hover:underline">
              {row.name}
            </Link>
          ) : (
            <span className="block truncate font-medium text-foreground">{row.name}</span>
          )}
          <span className="block truncate text-sm text-muted-foreground">{row.category}</span>
        </span>
      ),
    },
    { id: 'expected', header: 'Expected', align: 'right', hideOnPhone: true, sortValue: (row) => row.expected, cell: (row) => quantity(row.expected, row.unit), definition: define('What should have been used: portions sold, from the imported sales, multiplied by the quantity each recipe calls for.', SOURCE, view?.calculatedAt, 'Ingredients a recipe draws on.') },
    { id: 'actual', header: 'Actual', align: 'right', hideOnPhone: true, sortValue: (row) => row.actual, cell: (row) => quantity(row.actual, row.unit), definition: define('What was used according to the stock counts: opening stock plus receipts, less what the count found.', 'Stock counts and receipts recorded here', view?.calculatedAt, 'The latest count line of each ingredient.') },
    { id: 'variance', header: 'Variance', align: 'right', sortValue: (row) => row.variance, cell: (row) => signedQuantity(row.variance, row.unit) },
    {
      id: 'share',
      header: 'Of expected use',
      align: 'right',
      sortValue: (row) => row.varianceShare,
      cell: (row) => (row.variance > 0 && row.varianceShare >= CONSUMPTION_FLAG ? <StatusChip tone="warn" label={formatChange(row.varianceShare)} /> : Math.abs(row.varianceShare) < 0.0005 ? <span className="text-muted-foreground">As expected</span> : formatChange(row.varianceShare)),
    },
    { id: 'value', header: 'At cost', align: 'right', hideOnPhone: true, sortValue: (row) => row.varianceValue, cell: (row) => signedMoney(row.varianceValue) },
  ]
  return (
    <div className="space-y-3">
      {view ? (
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-muted-foreground">
          <p>
            Between the counts of {formatDate(view.from)} and {formatDate(view.to)} · {view.locations.join(', ')} · expected {formatMoney(view.expectedValue)}, actual {formatMoney(view.actualValue)}
          </p>
          <ImportFreshness source={view.import} />
        </div>
      ) : null}
      <DataTable
        label="Expected against actual consumption"
        rows={view?.rows ?? []}
        columns={columns}
        getRowId={(row) => row.itemId}
        searchText={(row) => `${row.name} ${row.category}`}
        searchPlaceholder="Search ingredients"
        filters={[{ id: 'flag', label: 'Variance', options: [{ value: 'over', label: `Used ${formatPercent(CONSUMPTION_FLAG)} or more beyond expected` }], matches: (row) => row.variance > 0 && row.varianceShare >= CONSUMPTION_FLAG }]}
        initialSort={{ columnId: 'share', direction: 'desc' }}
        pageSize={12}
        status={statusOf(consumption)}
        error={loadError('The consumption', consumption)}
        empty={{ title: 'No stock count yet', description: 'Expected and actual use can be compared once stock has been counted.' }}
      />
    </div>
  )
}

function RecipeDrawer({ recipeId, config, onClose, onOpen }: { recipeId: string | null; config: RecipesConfig; onClose: () => void; onOpen: (id: string) => void }) {
  const { linkTo } = useUnit()
  const query = useQuery({ queryKey: ['recipe', recipeId], queryFn: () => getRecipe(recipeId ?? ''), enabled: recipeId !== null, retry: false })
  const recipe = query.data
  const inventory = linkTo('inventory')
  const over = recipe && recipe.costShare !== null && recipe.costShare > config.targetCostShare

  return (
    <RecordDrawer
      open={recipeId !== null}
      onOpenChange={(open) => (open ? undefined : onClose())}
      title={recipe?.name ?? 'Recipe'}
      subtitle={recipe ? `${recipe.product?.category ?? 'Sub-recipe'} · version ${recipe.version}` : undefined}
      chip={over ? <StatusChip tone="warn" label="Above target" /> : undefined}
      status={recipeId === null ? 'ready' : (statusOf(query) ?? 'ready')}
      error={loadError('The recipe', query)}
      summary={
        recipe ? (
          <SummaryFacts
            facts={[
              { label: 'Price', value: recipe.product ? formatMoney(recipe.product.price) : NO_VALUE },
              { label: `${config.costLabel} per portion`, value: formatMoney(recipe.portionCost) },
              { label: 'Cost share', value: percentOrDash(recipe.costShare, 1) },
              { label: 'Estimated margin', value: recipe.margin === null ? NO_VALUE : formatMoney(recipe.margin) },
              { label: 'Cost, last 28 days', value: Math.abs(recipe.costChange) < 0.001 ? 'No change' : formatChange(recipe.costChange) },
              { label: 'Sold, last 28 days', value: recipe.product ? formatNumber(recipe.sold) : NO_VALUE },
              ...(config.subRecipes
                ? [
                    { label: 'Batch gives', value: countOf(recipe.yield, 'portion') },
                    { label: 'Preparation loss', value: formatPercent(recipe.lossPct / 100) },
                  ]
                : []),
              { label: 'Approved by', value: recipe.approvedBy },
              { label: 'Updated', value: formatDate(recipe.updatedAt) },
            ]}
          />
        ) : undefined
      }
      tabs={
        recipe
          ? [
              {
                id: 'cost',
                label: 'Cost roll-up',
                content: (
                  <div className="space-y-3">
                    <ul className="divide-y divide-border">
                      {recipe.lines.map((line) => (
                        <li key={line.itemId} className="flex items-start justify-between gap-3 py-2">
                          <span className="min-w-0">
                            {inventory ? (
                              <Link to={`${inventory}?record=${line.itemId}`} className="block truncate text-base font-medium text-foreground hover:underline">
                                {line.name}
                              </Link>
                            ) : (
                              <span className="block truncate text-base font-medium text-foreground">{line.name}</span>
                            )}
                            <span className="block truncate text-sm text-muted-foreground">
                              {recipeQuantity(line.qty, line.unit, config.pourSizes)} at {formatMoney(line.unitCost)} per {line.unit}
                              {line.costChange >= 0.005 ? ` · price ${formatChange(line.costChange)}` : ''}
                            </span>
                          </span>
                          <span className="shrink-0 text-right">
                            <span className="block text-base text-foreground">{formatMoney(line.cost)}</span>
                            <span className="block text-sm text-muted-foreground">{formatPercent(line.share)}</span>
                          </span>
                        </li>
                      ))}
                      {recipe.components.map((component) => (
                        <li key={component.recipeId} className="flex items-start justify-between gap-3 py-2">
                          <span className="min-w-0">
                            <button type="button" onClick={() => onOpen(component.recipeId)} className="block truncate text-base font-medium text-foreground hover:underline">
                              {component.name}
                            </button>
                            <span className="block text-sm text-muted-foreground">
                              Sub-recipe · {countOf(component.portions, 'portion')} at {formatMoney(component.portionCost)}
                            </span>
                          </span>
                          <span className="shrink-0 text-right">
                            <span className="block text-base text-foreground">{formatMoney(component.cost)}</span>
                            <span className="block text-sm text-muted-foreground">{formatPercent(component.share)}</span>
                          </span>
                        </li>
                      ))}
                    </ul>
                    <p className="flex justify-between border-t border-border pt-3 text-base font-medium text-foreground">
                      <span>{recipe.yield > 1 ? `Batch of ${recipe.yield} portions` : 'One portion'}</span>
                      <span>{formatMoney(recipe.batchCost)}</span>
                    </p>
                    <p className="text-sm text-muted-foreground">An estimate: ingredient quantities of the recipe at current supplier prices.</p>
                  </div>
                ),
              },
              ...(recipe.usedIn.length > 0
                ? [
                    {
                      id: 'used-in',
                      label: 'Used in',
                      content: (
                        <ul className="divide-y divide-border">
                          {recipe.usedIn.map((other) => (
                            <li key={other.id}>
                              <button type="button" onClick={() => onOpen(other.id)} className="w-full py-2 text-left text-base text-foreground hover:underline max-md:min-h-11">
                                {other.name}
                              </button>
                            </li>
                          ))}
                        </ul>
                      ),
                    },
                  ]
                : []),
            ]
          : []
      }
      empty={{ title: 'Recipe not found' }}
      history={recipe ? <EmptyState size="sm" title={`Version ${recipe.version}`} description={`Approved by ${recipe.approvedBy}, last changed ${formatDate(recipe.updatedAt)}. Earlier versions are not kept in the sample data.`} /> : undefined}
    />
  )
}
