# src/modules

Shared business modules, one folder each (spec 8.3). Built in Phase 3, proven by AIDEA Cafe.

Rules (spec 3.1, enforced by lint and by `src/app/cafe.test.ts`):
- A module imports from `core`, `design` and `data/repositories`. Never from `apps`.
- No module contains the words hotel, cafe, restaurant or nightclub. Differences arrive
  through the pack's `ModuleConfig` (`src/core/packs/modules.ts`). A module reads its own
  entry and nothing else about the application: words come from `useTerms()`, the label of
  a screen from the pack's navigation, the metric catalogue from `pack.metrics`.
- A module is mounted by `routes.tsx` when the pack configures it. A pack that leaves a
  module out does not have it.

## The modules

| Folder | Routes under `/unit/:unitId` | Configured by |
|---|---|---|
| `analytics` | `analytics` | metric list, extra breakdowns, quadrant on or off, sales without products |
| `inventory` | `inventory`, `inventory/count` | location kinds, extra column, basis of expected use, event allocation, variance threshold |
| `recipes` | `recipes` | cost label, sub-recipes, pour sizes, target cost share |
| `procurement` | `procurement`, `procurement/suppliers` | quote comparison, approval limits, temperature at receiving |
| `team` | `team`, `team/schedule` | departments and stations, event shifts |
| `maintenance` | `maintenance` | equipment categories, room link, code labels |
| `guests` | `guests` | timeline event types, profile fields, word for a visit, sensitivity labels |
| `marketing` | `marketing` | campaign types, conversion measure |
| `tasks` | `tasks` | checklist kinds, incident categories and which are restricted, handover shifts |
| `finance` | `finance` | cost categories, event profitability, departmental view |
| `reports` | `reports`, `reports/:reportId` | the report catalogue |
| `feedback` | `feedback` | the dimension feedback is broken down by |

`analytics/Portfolio.tsx` is the volume-against-margin view on the shared `QuadrantChart`.
Analytics shows it as a tab when the pack switches the quadrant on; an application that
puts it on a screen of its own (a Menu screen) renders the same component.

`analytics/Catalogue.tsx` is the catalogue of what a unit sells: `CatalogueKpis`, the
`Catalogue` table and the `ProductDrawer`. Every Menu screen composes these three with
`Portfolio`. What an application adds (its word for a group, one more column, one more
filter, more facts in the drawer) arrives through `CatalogueConfig`.

`tasks/Checklists.tsx` takes a `module` prop: the module whose permission lets a reader fill
a checklist in. An application that runs some checklist kinds on a screen of its own passes
that screen's module, so its readers need not have Tasks.

What the hotel (Phase 5) switched on, each by configuration:
- Analytics `withoutProducts`: a unit that sells no products through a till (a property sells
  room nights) gets no product list and no sales by hour; the category breakdown is worded with
  `categoryLabel` (Department).
- Inventory `locationKinds` (central warehouse and department stores) and the `linen-state`
  extra column ("In circulation").
- Procurement `quoteComparison`: a Quotes tab in the order drawer, needed from `requiredFrom`.
  `approvalLimits` are shown in the drawer as the approval level of the order, not enforced.
- Maintenance `roomLink`: the fault report asks for the room, and the work-order list shows it.
  `qrLabel`: a Code label tab on each piece of equipment; the code holds `?report=<equipment>`.
  A link of the form `maintenance?report=new&room=<room>` opens the report for a room.

What the nightclub (Phase 6) switched on, each by configuration:
- Inventory `eventAllocation`: an allocation tab listing the stock handed to each outlet for an
  event, counted back or not, and a drawer per event (`?allocation=<event>`) with one tab per
  outlet. A stock alert names the address parameter of its record (`record` or `allocation`).
- Analytics dimension `{ kind: 'event' }`: sales by the event of each business date, with the
  days that had none on one line.
- Finance `eventProfitability`: revenue, event costs, beverage cost, commissions and the
  contribution of each finished event, with revenue and cost per attendee and break-even
  attendance. `eventPath` links each row to the application's event page.
- Team `eventShifts`: the schedule names the event a shift is worked for.
- Tasks `incidents: false`: incidents are kept on a screen of the application's own, which
  renders `tasks/Incidents.tsx` and its `IncidentDialog` with `zones`. Where incidents carry a
  zone the list filters by it, in place of severity (three filters at most).
- Guests timeline kind `attendance`: a night the guest came through the door; a guest-list name
  or table that was not used is a `reservation`.
- The assistant: a suggested question may carry `requires` (an action on a module). It is offered
  only to a reader who may take that action, so figures about every promoter never reach one.

Fixed in shared code on the way: the schedule offers a station once when two departments work
it (security and floor staff on the main floor); `SelectField` stays a controlled select when
empty; the event profitability list shows the date under the event name (seven columns at most).

## `shared/`: what every module screen is built from

Look here before writing a helper inside a module.

- `useUnit()`: the unit, its pack, the words, `linkTo`, `may(action, module)`, `sees(category)`.
- `useUnitAttention()`: what needs attention in the unit (findings, incidents, faults), each with
  the screen it leads to for this reader. The home screen of every application lists it.
- `statusOf`, `loadError`, `define`: the state and the definition popover of a figure.
- `Panel`, `ModuleTabs` (`?tab=`), `useRecordParam` (`?record=`), `FormDialog`, `Field`, `SelectField`.
- `useParamsUpdate`: several address parameters in one navigation. Use it whenever one event
  changes two of them (close one drawer and open another): React Router does not queue updates,
  so of two `useRecordParam` setters called in one event only the second survives.
- `wholeNumber`, `decimalNumber`, `toNumber`: the numbers typed into short forms.
- `ColumnChart`, `BarList`, `Heatmap`: one accent series and one neutral comparison, each with its figures as a table.
  `BarList` takes `max` when the bars are shares of a fixed whole (prep done, out of 100%).
- `ImportChip`, `ImportFreshness`: the freshness chip of the sales import behind a figure.
- `quantity`, `wholeMoney`, `signedMoney`, `countOf`, `percentOrDash`, `wordsOf`.

## Conventions

- A screen is `export function X({ config }: { config: XConfig })`, with loading, empty and error
  states on every block, a definition on every KPI and a freshness chip where a figure is imported.
- A record opens in a `RecordDrawer` and lives in the address, so notifications, reports and the
  assistant can link to it.
- An action the reader may not take is absent, not greyed: gate it with `may()`.
- A variation the sample data cannot show yet is typed in `ModuleConfig` and marked
  "extension point"; the pack that switches it on brings the data.
