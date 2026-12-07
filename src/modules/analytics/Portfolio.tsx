import { useQuery } from '@tanstack/react-query'
import { useState } from 'react'
import { Link } from 'react-router'

import type { QuadrantConfig } from '@/core/packs'
import { formatDate, formatMoney, formatNumber, formatPercent } from '@/core/format'
import { QuadrantChart, StatusChip, SummaryFacts, median, quadrantOf, type QuadrantPoint } from '@/design/patterns'
import { listProducts } from '@/data/repositories'

import { ImportFreshness, loadError, percentOrDash, statusOf, useUnit } from '../shared'

const DAYS = 28

/**
 * Volume against margin on the shared QuadrantChart: the product portfolio of
 * one application, menu engineering of another. The names of the four corners
 * and what to do with each come from the pack.
 */
export function Portfolio({ config }: { config: QuadrantConfig }) {
  const { unitId, linkTo, t } = useUnit()
  const [selectedId, setSelected] = useState<string | null>(null)
  const products = useQuery({ queryKey: ['unit', unitId, 'products', DAYS], queryFn: () => listProducts(unitId, DAYS) })
  const view = products.data
  // Only what was sold and has a known cost can be placed.
  const plotted = (view?.products ?? []).filter((product) => product.costed && product.qty > 0)
  const left = (view?.products ?? []).length - plotted.length
  const points: QuadrantPoint[] = plotted.map((product) => ({ id: product.id, label: product.name, x: product.qty, y: product.unitMargin }))
  const xSplit = median(points.map((point) => point.x))
  const ySplit = median(points.map((point) => point.y))
  const selected = plotted.find((product) => product.id === selectedId)
  const corner = selected ? quadrantOf({ id: selected.id, label: selected.name, x: selected.qty, y: selected.unitMargin }, xSplit, ySplit) : null
  const recipes = selected?.recipe ? linkTo('recipes', { record: selected.recipe.id }) : null
  const items = t('item', { plural: true, lower: true })

  return (
    <div data-slot="portfolio" className="space-y-3">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-muted-foreground">
        <p>
          {view ? `${formatDate(view.period.from)} to ${formatDate(view.period.to)} · ` : ''}
          {config.volumeLabel} against {config.marginLabel.toLowerCase()}, divided at the median of each
        </p>
        <ImportFreshness source={view?.import} />
      </div>
      <div className="grid gap-4 xl:grid-cols-3">
        <QuadrantChart
          label={config.title}
          points={points}
          xLabel={config.volumeLabel}
          yLabel={config.marginLabel}
          quadrants={config.quadrants}
          xSplit={xSplit}
          ySplit={ySplit}
          formatX={(value) => formatNumber(value)}
          formatY={(value) => formatMoney(value)}
          estimate
          selectedId={selectedId ?? undefined}
          onPointSelect={(point) => setSelected(point.id === selectedId ? null : point.id)}
          status={statusOf(products)}
          error={loadError(config.title, products)}
          empty={{ title: 'Not enough data to plot', description: `${t('item', { plural: true })} appear here once they have sales in the period and a recipe or a purchase cost.` }}
          className="xl:col-span-2"
        />
        <aside aria-label="What the corners mean" className="space-y-3">
          {selected && corner ? (
            <section data-slot="portfolio-selection" className="space-y-3 rounded-lg border border-border bg-surface p-4">
              <div className="flex flex-wrap items-center gap-2">
                <h3 className="text-base font-semibold text-foreground">{selected.name}</h3>
                <StatusChip tone="accent" label={config.quadrants[corner]} />
              </div>
              <SummaryFacts
                facts={[
                  { label: config.volumeLabel, value: formatNumber(selected.qty) },
                  { label: config.marginLabel, value: formatMoney(selected.unitMargin) },
                  { label: 'Price', value: formatMoney(selected.price) },
                  { label: 'Margin share', value: percentOrDash(selected.marginShare, 1) },
                  { label: 'Margin earned', value: formatMoney(selected.contribution) },
                  { label: 'Sold before', value: formatNumber(selected.previousQty) },
                ]}
              />
              <p className="text-sm text-muted-foreground">{config.advice[corner]}</p>
              {recipes ? (
                <Link to={recipes} className="inline-block text-sm font-medium text-primary hover:underline">
                  Open the recipe
                </Link>
              ) : null}
            </section>
          ) : null}
          <dl className="divide-y divide-border rounded-lg border border-border bg-surface">
            {(['topRight', 'bottomRight', 'topLeft', 'bottomLeft'] as const).map((key) => (
              <div key={key} className="space-y-0.5 px-4 py-3">
                <dt className="text-sm font-medium text-foreground">{config.quadrants[key]}</dt>
                <dd className="text-sm text-muted-foreground">{config.advice[key]}</dd>
              </div>
            ))}
          </dl>
          <p data-slot="portfolio-assumptions" className="text-sm text-muted-foreground">
            {config.assumptions}
            {view && left > 0
              ? ` ${formatNumber(left)} of the ${formatNumber(view.products.length)} ${items} are not placed: nothing sold in the period, or no cost on record.${plotted.length > 0 ? ` ${formatPercent(plotted.length / view.products.length)} of the catalogue is shown.` : ''}`
              : ''}
          </p>
        </aside>
      </div>
    </div>
  )
}
