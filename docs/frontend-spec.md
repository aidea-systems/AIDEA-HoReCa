# AIDEA HoReCa — Front-End Demo Specification

Version 0.1 · 4 December 2026 · Audience: the build team and Claude Code

This document specifies the front end of AIDEA HoReCa for the stakeholder meeting. It is a
working, clickable application on sample data. There is no backend. It is the source of truth
for the build prompts in `AIDEA_HoReCa_Claude_Code_Build_Prompts.md`.

Requirement references such as "Hotel §5" point to the four PRDs (Hotel, Cafe, Restaurant,
Nightclub). Put the PRDs in `docs/prd/` so Claude Code can read them when a screen needs detail.

---

## 1. Decisions this specification is built on

| # | Decision | Source |
|---|----------|--------|
| D1 | Front end only. No backend, no API, no database. All data is sample data inside the repository. | You, 4 Dec |
| D2 | The domain model is still being built elsewhere. Every type in this repo is provisional and isolated behind a data-access layer (§7). | You, 4 Dec |
| D3 | Nothing is built twice. A capability used by more than one industry exists once and is configured per industry (§3). | You, 4 Dec |
| D4 | No till (blagajna): no POS order entry, cash register, fiscal receipts or card payment anywhere. Sales appear as data imported from an existing till. Blagajna comes later. | You, 4 Dec |
| D5 | AIDEA Hotel is a full reception system in the interface: bookings, check-in, check-out, room assignment, guest bill and payment recording. | You, 4 Dec |
| D6 | A hotel's restaurant and bar are outlets inside the hotel. They open the Restaurant and Cafe applications; no separate hotel food-and-beverage screens exist. | You, 4 Dec |
| D7 | Scope is "everything, shallow": login, group view, context switching and all four applications with a home screen and key screens. | You, 4 Dec |
| D8 | Interface language: English. | You, 4 Dec |
| D9 | Stack: React, TypeScript, Vite, Tailwind CSS, shadcn/ui. | You, 4 Dec |
| D10 | The look is defined here: minimal, premium, neutral base, one accent per industry, light and dark themes (§4). | You, 4 Dec |
| D11 | The meeting is in two to three weeks. | You, 4 Dec |

**One tension to keep visible.** D5 puts payment recording on the hotel guest bill, while D4
postpones blagajna. In this demo the hotel bill records a payment as a plain entry on sample
data. It never talks to a card terminal, and the invoice preview carries the label
"Demo — not a fiscal document". Real payment and fiscalization arrive with blagajna.

---

## 2. Scope

### 2.1 In scope

- Sign-in screen and demo personas (§6).
- Application shell: context switcher, grouped navigation, search, notifications, AI assistant panel.
- Group layer: portfolio, comparison, exceptions, company page.
- Shared business module screens, built once (§8.3).
- Industry screens for Hotel, Cafe, Restaurant and Nightclub (§8.4–8.7).
- Administration: organization, users and roles, modules, integrations.
- Phone layouts for three frontline flows: housekeeping, door check-in, stock count.
- Sample data with planted stories, and in-memory actions that change it (§7).

### 2.2 Out of scope

- Any network call to a backend. Any real authentication.
- Till, order entry, fiscal receipts, card payments, ticket sales, deposit collection.
- Real integrations. The integrations screen shows sample connector status only.
- Real AI. The assistant returns scripted sample answers, labelled as such.
- Real permission enforcement. Role-based visibility is simulated in the browser to show the
  behaviour. Production enforcement belongs on the server.
- Native mobile applications, offline mode, multiple languages.
- Modules listed as "Planned" in §8.8.

### 2.3 Honesty rules for the demo

- A small "Sample data" badge sits in the top bar at all times.
- Every imported figure shows its source and freshness (for example "POS import · 12 min ago").
- Estimates are labelled "Estimate". The PRDs require this for margins, lifetime value and attribution.
- The AI panel header reads "Sample answers".

---

## 3. Front-end structure

The folder layout mirrors the platform's three layers, so reuse is enforced by structure.

```
src/
  app/          Router, providers, shell layout, error boundary
  core/         Context (group/company/unit), access, entitlements, terminology,
                notifications, search, AI panel, formatting (money, dates, business day)
  design/       Tokens, shadcn/ui primitives, shared patterns (§4.4)
  modules/      Shared business modules, one folder each (§8.3)
  apps/
    group/      Portfolio, comparison, exceptions, company page
    hotel/      pack.ts + hotel-only screens
    cafe/       pack.ts + cafe-only screens
    restaurant/ pack.ts + restaurant-only screens
    nightclub/  pack.ts + nightclub-only screens
    admin/      Organization, users, modules, integrations
  data/         Provisional types, seed organization, generators, repositories, demo store
```

### 3.1 Dependency rules (enforced by lint)

1. `apps/*` may import from `modules`, `core`, `design`, `data`.
2. `modules/*` may import from `core`, `design`, `data`. Never from `apps`.
3. `apps/hotel`, `apps/cafe`, `apps/restaurant` and `apps/nightclub` never import each other.
4. `core` and `design` import nothing from `modules` or `apps`.
5. Screens read and write data only through `data/repositories`. No screen imports a generator or seed file.

### 3.2 Industry pack

Each industry application is a pack: one `pack.ts` that configures everything shared.

```ts
// Provisional shape. Adjust during the build; keep the idea.
export interface IndustryPack {
  id: 'hotel' | 'cafe' | 'restaurant' | 'nightclub';
  label: string;                       // "AIDEA Hotel"
  accent: AccentToken;                 // §4.1
  terms: TermMap;                      // location -> "Property", person -> "Guest", item -> "Product"
  navigation: NavGroup[];              // six groups, §5.2
  home: HomeConfig;                    // widgets for the home screen
  metrics: MetricDefinition[];         // KPI catalogue with definition and source text
  modules: ModuleConfig;               // per shared module: enabled, columns, labels, options
  roles: RoleTemplate[];               // industry role templates
  assistant: AssistantScript[];        // suggested questions and sample answers
  routes: RouteObject[];               // industry-only screens
}
```

### 3.3 The reuse rule

Before writing a component or screen, search `design/` and `modules/`. If something similar
exists, extend it through props or pack configuration. Create an industry-only screen only when
the capability appears in §8.4–8.7. These shared pieces must exist exactly once:

| Shared piece | Used by |
|---|---|
| `SchedulerGrid` (time on one axis, resources on the other) | Hotel booking chart, Restaurant reservations, Nightclub event calendar, Team schedule |
| `FloorPlan` (areas, tables, status colours, select and assign) | Restaurant floor, Nightclub VIP tables, hotel restaurant outlet |
| `ReservationStatusFlow` (status chip, allowed next steps, history) | Hotel, Restaurant, Nightclub VIP, guest-list entries |
| `ChecklistRun` | Housekeeping, opening and closing, food safety, venue safety, stock count |
| `QuadrantChart` (volume against margin) | Cafe product portfolio, Restaurant menu engineering, Nightclub bar products |
| `PersonTimeline` | Hotel guest, Cafe customer, Restaurant guest, Nightclub guest |
| `KpiCard`, `ExceptionList`, `DataTable`, `RecordDrawer` | Everywhere |

---

## 4. Design system

Principle from the brief: simple on the surface, powerful underneath. Quiet screens, one clear
action per view, detail on demand.

### 4.1 Colour

Neutral base in a cool grey scale. One accent per context. The accent colours only primary
buttons, active navigation, links, focus rings and the context chip. Charts use the accent plus neutrals.

| Token | Light | Dark | Use |
|---|---|---|---|
| `--bg` | `#FAFAF9` | `#0E0F11` | Page background |
| `--surface` | `#FFFFFF` | `#16181C` | Cards, tables, drawers |
| `--border` | `#E7E5E4` | `#2A2D33` | Hairlines |
| `--text` | `#1C1917` | `#F5F5F4` | Primary text |
| `--text-muted` | `#6B6661` | `#A8A29E` | Secondary text |
| `--accent-group` | `#27272A` | `#E4E4E7` | Group layer and administration |
| `--accent-hotel` | `#2F5BEA` | `#7C9BFF` | AIDEA Hotel |
| `--accent-cafe` | `#B45309` | `#F0A04B` | AIDEA Cafe |
| `--accent-restaurant` | `#1F7A5A` | `#4CC29A` | AIDEA Restaurant |
| `--accent-nightclub` | `#7C3AED` | `#B197FC` | AIDEA Nightclub |
| `--good` / `--warn` / `--bad` | `#15803D` / `#B45309` / `#B91C1C` | lighter equivalents | Status only, never decoration |

Verify every text and accent pairing against WCAG AA and adjust values if one fails. Status is
never shown by colour alone; pair it with an icon or word.

### 4.2 Type, spacing, shape

- Typeface: Inter (variable), with tabular numerals for every number.
- Scale: 12, 13, 14 (body), 16, 20, 24, 32. Weights 400, 500, 600.
- Spacing on a 4 px grid. Page gutter 24 px on desktop, 16 px on phone.
- Radius 8 px for cards and inputs, 6 px for chips. Borders 1 px. No drop shadows except on overlays.
- Density: tables at 40 px rows on desktop. Touch targets at least 44 px on phone.

### 4.3 Layout

- Desktop: left sidebar 240 px (collapsible to 64 px), top bar 56 px, content max width 1440 px.
- Tablet: sidebar collapsed by default.
- Phone: no sidebar; bottom tab bar with at most four items for the role.
- Test widths: 1440, 1024, 390.

### 4.4 Shared patterns (in `design/patterns`)

| Pattern | Anatomy and behaviour |
|---|---|
| `PageHeader` | Title, one-line context ("Hotel Navela · Today"), one primary action, overflow menu for the rest |
| `KpiCard` | Label, value, change against comparison period, optional target bar. An info icon opens a popover with definition, source, calculated-at time and data completeness (PRD requirement) |
| `ExceptionList` | Severity icon, one sentence, where it is, age. Click opens the record or report behind it |
| `DataTable` | Search, up to three visible filters, column sort, pagination, row click opens `RecordDrawer` |
| `RecordDrawer` | Right-side drawer: summary first, tabs for detail, history last. Full page available by link |
| `StatusChip` | Icon, word and colour |
| `FreshnessChip` | Source, age, completeness; turns amber when stale |
| `ApprovalBar` | Approve, reject, request changes, with comment |
| `EmptyState`, `Skeleton`, `ErrorState` | Every screen has all three |
| `SchedulerGrid`, `FloorPlan`, `ChecklistRun`, `QuadrantChart`, `PersonTimeline`, `ReservationStatusFlow` | See §3.3 |

### 4.5 Progressive disclosure rules

1. A home screen shows at most six KPI cards and one exception list above the fold.
2. A list shows at most seven columns. More live in the drawer.
3. Advanced actions sit in the overflow menu of the record they affect.
4. Settings never appear in the six main navigation groups.

### 4.6 Accessibility

Keyboard reachable everywhere, visible focus ring, labelled controls, correct heading order,
`prefers-reduced-motion` respected. Motion is limited to 150 ms fades and drawer slides.

---

## 5. Navigation and context

### 5.1 Shell

- **Top bar:** context switcher · search (Ctrl/Cmd K) · "Sample data" badge · notifications · AI assistant · user menu (persona switcher, theme, reset demo data).
- **Sidebar:** the six groups of the current context, then Administration at the bottom for users who may see it.
- **Context switcher:** a tree popover. Group → Company → Business unit → outlets. It lists only what the persona may open. Selecting the group or a company opens the group layer. Selecting a unit opens its industry application and recolours the accent.

### 5.2 One skeleton, four contents

Every application has the same six groups. Items come from the pack.

| Group | Hotel | Cafe | Restaurant | Nightclub |
|---|---|---|---|---|
| Home | Today | Today | Today's service | Tonight |
| Operations | Front desk, Reservations, Rooms, Housekeeping, Maintenance, Tasks | Tasks and checklists, Maintenance | Reservations, Floor and tables, Kitchen, Food safety, Maintenance, Tasks | Events, Guest lists, VIP tables, Security and incidents, Maintenance, Tasks |
| Guests | Guests, Feedback | Customers, Marketing, Feedback | Guests, Marketing, Feedback | Guests, Promoters, Marketing, Feedback |
| Products and stock | Inventory, Room standards, Linen, Procurement, Suppliers | Menu, Recipes and costs, Inventory, Procurement, Suppliers | Menu, Recipes and food cost, Inventory, Procurement, Suppliers | Bar menu, Recipes and costing, Inventory, Procurement, Suppliers |
| Team | Employees, Schedule | Employees, Schedule | Employees, Schedule | Employees, Schedule |
| Performance | Revenue, Analytics, Finance, Reports | Analytics, Finance, Reports | Analytics, Finance, Reports | Analytics, Ticketing, Finance, Reports |

The hotel's sidebar also shows an **Outlets** list (Navela Terrace, Lobby Bar). Clicking one
switches context into that outlet's application.

### 5.3 What decides the screen

A navigation item appears only if it passes four filters in order:

1. **Industry** of the selected unit (the pack).
2. **Modules** enabled for that unit (Administration → Modules).
3. **Role** of the persona at that unit.
4. **Permission** for the data category and action.

An item that fails is absent, never greyed out. If a persona opens a URL they may not see, show
a calm "You do not have access to this area" page with a link home.

### 5.4 Routes

```
/login
/group                              Portfolio
/group/compare
/group/exceptions
/group/companies/:companyId
/unit/:unitId                       Home of that unit's application
/unit/:unitId/<module>/...          Shared and industry screens
/admin/organization | /admin/users | /admin/modules | /admin/integrations
```

Use one module slug per screen, identical across industries for shared modules
(`inventory`, `procurement`, `recipes`, `team`, `maintenance`, `guests`, `marketing`,
`tasks`, `finance`, `analytics`, `reports`, `feedback`). Deep links must work on reload.

### 5.5 Search, notifications, assistant

- **Search:** command palette over sample entities the persona may see: units, guests, reservations, items, suppliers, employees, events, work orders. Results are grouped by type.
- **Notifications:** a panel fed by the planted stories (§7.4). Each links to its record.
- **AI assistant:** a right-side panel. It offers four suggested questions from the current pack, taken from the PRD examples. A sample answer shows the answer, the reporting period, the source figures, a completeness note and an "Open report" link. Free text gets "This demo answers the suggested questions only".

---

## 6. Demo personas and simulated access

Sign-in accepts any input. Below the form, "Continue as" lists the personas. The user menu can
switch persona at any time, so the presenter can show the interface changing.

| Persona | Role and scope | Lands on | Must not see |
|---|---|---|---|
| Group Owner | Owner at the group | `/group` | Nothing hidden |
| Financial Controller | Finance at all four companies | `/group` | Operations screens, guest personal data, incidents |
| Hotel General Manager | General Manager at Hotel Navela and its outlets | Hotel Today | Other companies |
| Receptionist | Front office at Hotel Navela | Front desk | Finance, procurement, staff records |
| Housekeeper | Housekeeping at Hotel Navela (phone) | My rooms | Everything except assigned rooms and tasks |
| Cafe Manager | Manager at Mlin Centar | Cafe Today | Other cafes' staff records, other companies |
| Restaurant Manager | Manager at Sol, **Employee at Dim** | Sol Today's service | At Dim: only tasks and schedule |
| Head Chef | Kitchen at Sol | Kitchen | Guests' contact data, finance beyond food cost |
| Venue Manager | Manager at Klub Orbita | Tonight | Other companies |
| Host | Door at Klub Orbita (phone) | Check-in | CRM, finance, stock, other events |
| Promoter | External, assigned events only | My events | Other promoters' lists, full guest database |

The Restaurant Manager persona demonstrates one user with different roles in two units.

Implement access as one function, `can(persona, action, resource, scope)`, in `core/access`.
Navigation, routes, search, notifications and the assistant all call it. Data categories:
`financial`, `hr`, `guest-personal`, `guest-sensitive`, `security-incident`, `supplier-terms`,
`operational`.

---

## 7. Sample data

### 7.1 Principles

- Types in `data/types` are provisional. Mark the folder with a README saying the real domain model will replace them.
- Screens depend on repository functions that return view-ready data (`getHotelToday(unitId)`, `listStockItems(unitId, filters)`). Swapping in a real API later changes repositories only.
- Repositories are async and add a short artificial delay (150–400 ms), so loading states are real.
- Generators are deterministic (seeded) and anchored to `demoNow()`. It defaults to the current date, so the demo always looks current. `?now=2026-12-19T21:00` overrides it.
- Actions change an in-memory demo store. "Reset demo data" in the user menu restores the seed.
- Currency is EUR. Dates use day-month-year. Week starts on Monday.

### 7.2 Sample organization

All names are invented. They live in one file (`data/seed/organization.ts`) so they can be
renamed before the meeting.

| Company | Business unit | Application | Facts for the generators |
|---|---|---|---|
| Navela Hotels d.o.o. | Hotel Navela, Split | Hotel | 86 rooms on 4 floors; types: Standard Double 40, Superior Sea View 28, Family 10, Suite 8 |
| | ↳ Navela Terrace (outlet) | Restaurant | 60 seats, breakfast and dinner |
| | ↳ Lobby Bar (outlet) | Cafe | Open 07:00–23:00 |
| Mlin Coffee d.o.o. | Mlin Centar, Zagreb | Cafe | Busiest of the three |
| | Mlin Jarun, Zagreb | Cafe | Planted stock variance |
| | Mlin Maksimir, Zagreb | Cafe | Planted failed POS import |
| Sol i Dim d.o.o. | Sol, Zagreb | Restaurant | 70 seats, 22 tables, lunch and dinner |
| | Dim, Rovinj | Restaurant | 110 seats with terrace, seasonal |
| Orbita Events d.o.o. | Klub Orbita, Zagreb | Nightclub | Capacity 900; Main Floor and Terrace; 3 bars; 24 VIP tables; events Thursday to Saturday |

The group is "Navela Group".

### 7.3 Data sets

| Set | Volume | Notes |
|---|---|---|
| Imported sales | 90 days per food-and-beverage unit, by hour and product | Carries source "POS import" and a freshness time |
| Products, recipes, ingredients | 40–80 products per unit, recipes for most | Cost per portion and margin computed from ingredient costs |
| Stock items, movements, counts | 120–200 items per unit | Stock locations per pack: warehouse and department stores (hotel), stockroom (cafe), kitchen storage and cellar (restaurant), bars (nightclub) |
| Suppliers, purchase requests, purchase orders | 15 suppliers, 30 orders per company | Some awaiting approval |
| Employees, shifts | 8–60 per unit | Two weeks of schedule |
| Equipment, work orders | 20–80 per unit | Some overdue |
| People (guests, customers) | 300–800 per unit | Per company; no cross-company linking |
| Hotel | Reservations for −30 to +60 days at about 70% occupancy; folios; housekeeping tasks; room standards | Arrivals and departures exist for `demoNow` |
| Restaurant | Reservations −30 to +14 days; floor plans; waitlist; prep lists; temperature logs | A dinner service exists for `demoNow` |
| Nightclub | Events −8 to +4 weeks; guest lists; VIP reservations; promoters; ticket sales and scans; incidents | An event always exists on the business date of `demoNow`. The business day runs 18:00–06:00 |
| Tasks, checklists, feedback, campaigns | Enough to fill each list | |

### 7.4 Planted stories

These drive the group exceptions feed, each home screen and the notifications panel. The
generators must produce them on every run.

| Unit | Story | Where it shows |
|---|---|---|
| Hotel Navela | 6 maintenance work orders overdue; room 304 out of order | Portfolio, Hotel Today, Maintenance, Rooms |
| Hotel Navela | Shampoo consumption on floor 3 is 18% above standard | Room standards, Inventory alerts |
| Mlin Jarun | Unexplained milk variance of 7% this week | Portfolio, Inventory, Recipes variance |
| Mlin Maksimir | POS import failed 3 hours ago | Portfolio, Integrations, freshness chips turn amber |
| Sol | Beef supplier raised prices 12%; food cost is rising | Today's service, Procurement, Recipes |
| Sol | Friday no-show rate is 14% | Reservations analytics |
| Dim | Temperature check overdue on the walk-in fridge | Food safety, Portfolio |
| Klub Orbita | Last Saturday's event stock is not reconciled | Portfolio, Inventory, Event review |
| Klub Orbita | One promoter's guest-list no-show rate is 41% | Promoters |
| Klub Orbita | Vodka predicted to run out before Saturday | Tonight, Inventory, Procurement |

### 7.5 Demo actions that must work

Each action updates the demo store and every screen that shows the same record.

| Action | Effect |
|---|---|
| Create a hotel reservation | Appears on the booking chart and in Reservations |
| Check in a guest | Reservation becomes in-house; room becomes occupied; arrivals count drops |
| Add a charge and record a payment on the guest bill | Balance updates |
| Check out a guest | Room becomes dirty; a housekeeping task is created for that room |
| Housekeeper completes the checklist and records consumables | Room becomes clean and inspected; consumption appears against the standard |
| Create a restaurant reservation and seat it on the floor plan | Table status changes; covers update |
| Check in a guest-list entry at the door | Attendance and guest-list progress on Tonight increase; duplicate check-in shows a warning |
| Approve a purchase order | Status changes; the approval leaves the notification panel |
| Record a stock count | Variance is calculated and shown |
| Report an incident or a maintenance fault | Appears in the list and on the home screen |
| Switch a module off in Administration → Modules | The navigation item disappears for that unit |

---

## 8. Screens

Legend: every row is one screen. "Demo actions" are in-memory.

### 8.1 Sign-in

| Screen | Route | Contents |
|---|---|---|
| Sign in | `/login` | AIDEA HoReCa wordmark (text only), email and password fields, "Continue as" persona list |

### 8.2 Group layer (`apps/group`)

| Screen | Route | Contents |
|---|---|---|
| Portfolio | `/group` | Four headline figures for the group (revenue against target, estimated contribution, labour cost share, open exceptions). One card per business unit, grouped by company: revenue against target, margin signal, utilization (occupancy, seat utilization or capacity utilization, labelled per industry), guest rating, exception count, freshness. Click opens the unit |
| Compare | `/group/compare` | Table of units against common measures only: revenue, change on comparison period, revenue against target, cost of goods share, labour cost share, estimated contribution, utilization, guest rating, data completeness. A note states that industry measures live inside each application |
| Exceptions | `/group/exceptions` | One feed across the group, filter by company, unit, severity. Each opens the record |
| Company | `/group/companies/:companyId` | Units of that company, consolidated figures, people with access |

The common measures above are a proposal. The group layer has no PRD; treat labels and
formulas as placeholders for stakeholder feedback.

### 8.3 Shared module screens (`modules/*`, built once)

| Module | Screens | Configured by the pack |
|---|---|---|
| `sales` and `analytics` | Analytics: trend, breakdown by category and product, hour-by-weekday heatmap, comparison with period and target | Metric catalogue, dimensions (service period, event, room type), `QuadrantChart` on or off |
| `inventory` | Stock on hand; item drawer with movements; stock count flow (also phone); transfers; alerts | Stock location types, extra columns (vintage, linen state), expected-consumption label, event allocation tab (nightclub) |
| `recipes` | Recipe list; recipe detail with ingredient cost roll-up and margin; expected against actual consumption | Sub-recipes and yields (restaurant), pour sizes (bar), off for hotel rooms |
| `procurement` | Purchase requests and orders list; order detail with `ApprovalBar` and goods receipt; suppliers list and detail with price history | Quote comparison tab and approval limits (hotel), temperature at receiving (restaurant) |
| `team` | Employee directory; weekly schedule on `SchedulerGrid` | Departments and stations, event shifts (nightclub) |
| `maintenance` | Equipment register; work orders list; work order detail; report a fault (also phone) | Room link and QR label (hotel), equipment categories |
| `guests` | People list; profile with `PersonTimeline`; segments | Timeline event types, profile fields, sensitivity labels |
| `marketing` | Campaigns list; campaign detail with audience, message preview and results | Campaign types, conversion measure (visit, reservation, attendance, stay) |
| `tasks` | My tasks; checklists with `ChecklistRun`; incidents list and detail; shift handover | Checklist templates, incident categories, restricted categories |
| `finance` | Management view: revenue, costs by category, budget against actual. Every figure labelled as management reporting | Cost categories, event profitability tab (nightclub), departmental view (hotel) |
| `reports` | Report catalogue; one rendered report with filters; export buttons that show "Export is not available in the demo" | Report list from the PRD's standard reports |
| `feedback` | Feedback and reviews: rating trend, complaint categories, open items | Dimensions (service period, event, department) |

### 8.4 Hotel (`apps/hotel`)

| Screen | Route under `/unit/:unitId` | Contents and demo actions |
|---|---|---|
| Today | `/` | Occupancy, ADR, RevPAR, arrivals, departures, in-house guests. Rooms by status. Housekeeping progress. Exceptions. Outlets with today's sales |
| Front desk | `/front-desk` | Three tabs: Arrivals, In house, Departures. **Check in** (confirm details, assign room, notes). **Check out** (review bill, record payment, close). Walk-in |
| Reservations | `/reservations` | Booking chart on `SchedulerGrid` (rooms by days) and a list view. **New reservation** (dates, room type, rate plan, guest, requests). Reservation drawer with `ReservationStatusFlow`, change room, cancel |
| Rooms | `/rooms` | Room grid by floor: status (clean, dirty, inspected, occupied, out of order), type, next arrival. Room drawer with maintenance and consumption history. **Set out of order** |
| Guest bill | `/reservations/:id/bill` | Charges by date and department, **add charge**, split bill, **record payment** (card, cash, bank transfer as a plain entry), balance, invoice preview labelled "Demo — not a fiscal document" |
| Housekeeping | `/housekeeping` | Supervisor board: rooms by cleaning status, assign to staff, inspect. Phone view "My rooms": task list, `ChecklistRun` by room type, **record consumables**, report issue, lost and found |
| Room standards | `/room-standards` | Standard consumption by room type (Hotel §6.2), expected against actual by floor and item, variance alerts |
| Linen | `/linen` | Clean, in use, at laundry, damaged; stock by department; laundry cost per occupied room |
| Revenue | `/revenue` | Occupancy, ADR, RevPAR and GOPPAR trend; pickup and booking pace; channel performance; rate plans (read-only list) |

Hotel uses these shared modules: inventory, procurement, maintenance, team, guests, feedback,
tasks, finance, analytics, reports.

### 8.5 Cafe (`apps/cafe`)

| Screen | Route | Contents |
|---|---|---|
| Today | `/` | Sales against the comparable day, transactions, average transaction value, hourly pattern, low stock, open tasks, POS import freshness |
| Menu | `/menu` | Product catalogue with category, price (imported), allergens, recipe link. `QuadrantChart` tab "Product portfolio" (Cafe §5.3) |

Everything else in Cafe is a shared module in cafe configuration: analytics, recipes,
inventory, procurement, team, maintenance, guests (labelled Customers), marketing, tasks,
finance, reports, feedback. This is intended: Cafe proves the shared modules.

### 8.6 Restaurant (`apps/restaurant`)

| Screen | Route | Contents and demo actions |
|---|---|---|
| Today's service | `/` | Covers booked and seated by service period, spend per cover, no-shows, floor snapshot, prep status, overdue food-safety checks, food-cost alerts |
| Reservations | `/reservations` | Day view by service period on `SchedulerGrid` (tables by time) and list. **New reservation**. `ReservationStatusFlow`. Waitlist tab. Analytics tab: no-show and cancellation rate, source |
| Floor and tables | `/floor` | `FloorPlan` with areas (dining room, terrace, bar). Table status. **Seat a reservation or walk-in**, move, release, mark reset |
| Menu | `/menu` | Menu structure (sections, courses, service periods), item detail with allergens, `QuadrantChart` tab "Menu engineering" (Restaurant §11.5) |
| Kitchen | `/kitchen` | Stations, prep list with completion, production and waste record |
| Food safety | `/food-safety` | Temperature logs with out-of-range alert, cleaning schedule, `ChecklistRun`, allergen matrix by menu item. A fixed note: allergen data is validated by authorized staff |

Restaurant uses shared: analytics, recipes (sub-recipes and yields on), inventory (cellar
location on), procurement, team, maintenance, guests, marketing, tasks, finance, reports, feedback.
Navela Terrace, the hotel outlet, opens this same application.

### 8.7 Nightclub (`apps/nightclub`)

| Screen | Route | Contents and demo actions |
|---|---|---|
| Tonight | `/` | Live event view: attendance against capacity, guest-list arrivals against registrations, ticket scans against sales, VIP arrivals, bar stock alerts, incidents, freshness on every imported figure |
| Events | `/events` | Calendar on `SchedulerGrid` and list. Event page with tabs: Overview, Guest lists, VIP, Promoters, Budget, Review (Nightclub §5.6) |
| Guest lists | `/guest-lists` | Lists per event with capacity and status. **Add guest**. Phone view "Check-in": search, **check in**, duplicate warning, promoter shown. A fixed note: a guest-list entry is not proof of identity or admission |
| VIP tables | `/vip` | `FloorPlan` of VIP areas for the selected event, reservation drawer with package and minimum-spend reference (information only), `ReservationStatusFlow` |
| Promoters | `/promoters` | Promoter list with registrations, arrivals, conversion, no-show rate, estimated commission (labelled Estimate). Promoter persona sees only "My events" and "My lists" |
| Ticketing | `/ticketing` | Imported ticket sales by tier and channel, sales velocity, scans against sales, no-show rate. Sales and scans are always separate figures |
| Security and incidents | `/security` | Incident list by severity and zone, incident detail, **report incident** (also phone). Restricted to roles with the `security-incident` category |

Nightclub uses shared: analytics, recipes (bar), inventory (bars and event allocation on),
procurement, team (event shifts on), maintenance, guests, marketing, tasks, finance (event
profitability on), reports, feedback.

### 8.8 Administration (`apps/admin`)

| Screen | Route | Contents |
|---|---|---|
| Organization | `/admin/organization` | Tree: group, companies, units, outlets, departments. Unit detail shows industry, address, business-day setting |
| Users and roles | `/admin/users` | Users with their grants shown as "role at place". Role templates: platform and industry |
| Modules | `/admin/modules` | Per unit: every module from the four PRDs with a state — Enabled, Available, or Planned. Toggling Enabled hides or shows navigation |
| Integrations | `/admin/integrations` | Connector cards (POS, PMS, ticketing, access control, accounting, email and SMS): status, last sync, records imported and rejected, mapping completeness |

**Planned modules** (listed on the Modules screen, no screens in this demo): Spa and wellness,
Events and conferences, Parking, Document and contract management, Compliance register,
Energy and utilities, Loyalty programme configuration, Private dining, Wine cellar detail,
Capacity monitoring, Guest web experience, Blagajna (till). Listing them keeps every PRD
capability visible without building dead ends.

---

## 9. Phone layouts

Three flows must be excellent at 390 px. All other screens only need to remain usable.

| Flow | Persona | Screens |
|---|---|---|
| Housekeeping | Housekeeper | My rooms → room task → checklist → consumables → done |
| Door check-in | Host | Tonight's lists → search → check in → running count |
| Stock count | Any manager | Choose location → count items → submit → variance |

---

## 10. Walkthrough for the stakeholder meeting (about 12 minutes)

The build is finished when this script runs without a dead end.

1. Sign in as **Group Owner**. Portfolio shows four companies and nine units.
2. Open Exceptions. Click "Mlin Maksimir: POS import failed". Land on Integrations.
3. Open Compare. Point out common measures only.
4. Context switcher → **Hotel Navela**. Accent turns blue. Today shows occupancy and arrivals.
5. Front desk → check in an arriving guest. Add a minibar charge to the bill.
6. Check out a departing guest and record the payment. Open Housekeeping: the new task is there.
7. Switch persona to **Housekeeper** on a phone width. Complete the room, record consumables.
8. Back as General Manager: Room standards shows actual against standard.
9. Sidebar → Outlets → **Navela Terrace**. The Restaurant application opens inside the hotel.
10. Context switcher → **Sol**. Seat a reservation on the floor plan. Open Recipes: beef cost is up.
11. Context switcher → **Mlin Jarun**. Inventory shows the milk variance. Same Inventory screen as the hotel.
12. Switch persona to **Restaurant Manager**. Sol is complete; Dim shows only tasks and schedule.
13. Context switcher → **Klub Orbita** as Venue Manager. Tonight shows the live event.
14. Switch persona to **Host** on a phone width. Check in two guests; attendance rises.
15. Switch persona to **Promoter**. Only own events and lists exist.
16. Open the AI assistant, ask a suggested question, follow "Open report".
17. Administration → Modules. Switch a module off; the navigation item disappears.

---

## 11. Acceptance criteria

1. `npm run build`, type-check and lint pass with no errors. The build output is static files.
2. No network request leaves the application at runtime, apart from static assets.
3. No screen offers order entry, a cash register, a fiscal receipt or card processing. The only payment action anywhere is the plain payment entry on the hotel guest bill (§1).
4. Every navigation item, for every persona, opens a populated screen. No placeholder pages.
5. A route smoke test visits every route as every persona and finds no error boundary and no forbidden navigation item.
6. The lint rules in §3.1 pass. No shared piece in §3.3 exists twice.
7. Every screen has loading, empty and error states.
8. Every KPI has a definition popover. Every imported figure has a freshness chip.
9. All demo actions in §7.5 work and update related screens.
10. The walkthrough in §10 runs end to end at 1440 px, and steps 7 and 14 at 390 px.
11. Light and dark themes both pass contrast checks. Keyboard navigation reaches every control.
12. "Reset demo data" restores the starting state.

---

## 12. Carried forward, not decided here

These stay open from the platform analysis and do not block the demo.

- Whether one person is one guest record across companies. The demo keeps guests per company.
- Final group-level measures and consolidation rules.
- How far Hotel's finance depth applies to the other industries.
- The real permission model, tenancy, integrations and architecture (all backend).
- Pricing, packaging and what "module enabled" means commercially.
