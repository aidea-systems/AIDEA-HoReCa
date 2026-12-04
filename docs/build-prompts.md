# AIDEA HoReCa — Claude Code Build Prompts (front-end demo)

These prompts build the front-end demo described in `AIDEA_HoReCa_Frontend_Spec.md`.
Run them in order, one phase per Claude Code session, in your own repository.

## How to use this file

1. Create an empty repository.
2. Add the documents:
   - `docs/frontend-spec.md` — the specification (rename the file).
   - `docs/prd/hotel.md`, `docs/prd/cafe.md`, `docs/prd/restaurant.md`, `docs/prd/nightclub.md` — the four PRDs.
3. Create `CLAUDE.md` in the repository root with the block below.
4. Start a new Claude Code session for each phase and paste that phase's prompt.
5. Review the result against the phase's "Done when" list before starting the next phase. Commit after each phase.

Why phases: one giant prompt produces shallow, inconsistent screens. Phases 0–3 build
everything shared. Phases 4–6 then add each industry as configuration plus a few screens,
which is what "nothing built twice" means in practice.

---

## CLAUDE.md (copy into the repository root)

```markdown
# AIDEA HoReCa — front-end demo

## What this is
A clickable front end on sample data for a stakeholder meeting. No backend exists.
The specification is docs/frontend-spec.md. It is the source of truth. The PRDs in
docs/prd/ give detail for individual screens; read the relevant section before
building a screen.

## Hard rules
- No backend, no API calls, no real authentication. All data comes from src/data.
- No till: never build order entry, a cash register, fiscal receipts or card processing.
  The one exception is the hotel guest bill, which records a payment as a plain entry
  on sample data (spec section 1).
- Nothing is built twice. Before creating a component or screen, search src/design
  and src/modules. Extend what exists through props or pack configuration.
- Dependency direction: apps -> modules -> core/design. Modules never import apps.
  Industry apps never import each other. Screens touch data only through
  src/data/repositories.
- Types in src/data/types are provisional. The real domain model is being built
  elsewhere. Keep screens decoupled from them through repository return types.
- English interface text. EUR. Day-month-year dates. Week starts Monday.
- Every screen has loading, empty and error states. Every KPI has a definition
  popover. Every imported figure has a freshness chip.
- Permissions are simulated with core/access `can()`. Hidden means absent, not greyed.
- No placeholder pages and no dead links. If a module is not in the spec's screen
  lists, it appears only on the Administration > Modules screen as "Planned".

## Stack
React, TypeScript (strict), Vite, Tailwind CSS, shadcn/ui. React Router for routing,
TanStack Query over the mock repositories, Zustand for the demo store, Recharts via
the shadcn chart components, react-hook-form with zod for forms, lucide-react icons,
date-fns. Vitest for unit tests, Playwright for the route smoke test.
Use the current stable version of each tool and follow its official setup guide for
Vite. Do not pin versions from memory. Do not add other dependencies without saying why.

## Working agreement
- Work only on the phase you are given. Do not start later phases.
- Run type-check, lint and tests before reporting.
- End every session with: what was built, what was reused, anything in the spec you
  could not satisfy, and any decision you had to make that the spec does not cover.
- When the spec and a PRD disagree, the spec wins. Say so in the report.
```

---

## Phase 0 — Scaffold, design system, shell

```text
Read CLAUDE.md and docs/frontend-spec.md sections 1 to 6.

Build the foundation only:
1. Scaffold the project with the stack in CLAUDE.md. Create the folder structure in
   spec section 3. Add lint rules that enforce the dependency rules in 3.1.
2. Implement the design tokens in 4.1 and 4.2 as CSS variables with light and dark
   themes, and wire them into Tailwind and shadcn/ui. Check contrast against WCAG AA
   and adjust any value that fails; list the changes.
3. Build the shared patterns in 4.4 with a simple internal gallery route (/dev/patterns)
   that shows each pattern in its loading, empty, error and filled states.
   For SchedulerGrid, FloorPlan, ChecklistRun, QuadrantChart, PersonTimeline and
   ReservationStatusFlow, build the real component with a small local sample.
4. Build the shell in 5.1: top bar, sidebar with six groups, context switcher,
   command palette, notifications panel, AI assistant panel, user menu with persona
   switcher, theme toggle and "Reset demo data". Use stub data for now.
5. Build routing per 5.4 with an error boundary and the "no access" page.
6. Implement core/access can(), core/context, core/terminology and core/entitlements
   with the personas in section 6 hard-coded for now.
7. Implement the IndustryPack type (3.2) and four empty packs with label, accent and
   terms. Selecting a unit must recolour the accent.

Done when:
- The app runs, builds, type-checks and lints cleanly.
- /dev/patterns shows every pattern in every state, in both themes.
- Switching persona changes which navigation groups appear.
- Layout holds at 1440, 1024 and 390 px.
Stop here and report.
```

## Phase 1 — Sample data layer

```text
Read docs/frontend-spec.md section 7 and the screen lists in section 8 (to know what
data screens will need). Skim the entity inventories for names: docs/prd/cafe.md
section 27, restaurant.md section 33 and nightclub.md section 31. The hotel PRD has
no entity inventory; derive hotel entities from its sections 4, 5 and 6.

Build src/data:
1. Provisional types, with a README stating they will be replaced by the real model.
2. The seed organization in 7.2, in one file, easy to rename.
3. Deterministic, seeded generators anchored to demoNow() (7.1), covering every data
   set in 7.3. Handle the nightclub business day (18:00 to 06:00).
4. The planted stories in 7.4. Add unit tests proving each story is present on
   every run.
5. The demo store (Zustand) holding mutable state, with reset.
6. Async repositories with a 150 to 400 ms delay. Name functions for what screens
   need, not for tables. Every action in 7.5 is a repository mutation that updates
   the store.
7. Replace the Phase 0 stubs: context switcher, search, notifications and personas
   now read from repositories.

Done when:
- Unit tests pass for generators, planted stories and each mutation in 7.5.
- The context switcher shows the real sample organization, filtered per persona.
- Search finds sample guests, items, reservations and events.
Stop here and report.
```

## Phase 2 — Group layer and administration

```text
Read docs/frontend-spec.md sections 8.1, 8.2 and 8.8.

Build:
1. Sign-in with the "Continue as" persona list.
2. apps/group: Portfolio, Compare, Exceptions, Company. Exceptions come from the
   planted stories and link to their records (targets may not exist yet; link to the
   unit home and note it).
3. apps/admin: Organization, Users and roles, Modules, Integrations. Toggling a
   module on the Modules screen must change navigation for that unit. List every
   "Planned" module from spec 8.8.
4. The AI assistant panel with scripted answers for the group context.

Done when:
- Group Owner and Financial Controller see different things on the same routes.
- The Mlin Maksimir failed import is visible on Portfolio, Exceptions and Integrations.
- Switching a module off removes its navigation item.
Stop here and report.
```

## Phase 3 — Shared modules, proven by AIDEA Cafe

```text
Read docs/frontend-spec.md sections 3.3, 8.3 and 8.5, then docs/prd/cafe.md
sections 4, 5, 9, 10, 11, 12 and 13.

Build every shared module in spec 8.3 inside src/modules, driven entirely by pack
configuration. Then complete the Cafe pack so the three Mlin cafes and the hotel's
Lobby Bar are fully navigable:
1. Modules: analytics, inventory, recipes, procurement, team, maintenance, guests,
   marketing, tasks, finance, reports, feedback.
2. Cafe-only screens: Today and Menu (with the product portfolio quadrant).
3. Phone layout for the stock count flow (spec section 9).
4. Scripted assistant questions for Cafe from docs/prd/cafe.md section 20.1.

Rules for this phase:
- No module may contain the words hotel, cafe, restaurant or nightclub in its logic.
  Differences arrive through ModuleConfig. If a difference cannot be expressed in
  configuration, add a typed extension point and tell me.
- Design ModuleConfig now for the variations listed in the "Configured by the pack"
  column of 8.3, even though only Cafe uses it yet.

Done when:
- Every Cafe navigation item opens a populated screen for the Cafe Manager persona.
- The Mlin Jarun milk variance is visible in Inventory and Recipes.
- Approving a purchase order and recording a stock count work end to end.
Stop here and report, including the final ModuleConfig shape.
```

## Phase 4 — AIDEA Restaurant

```text
Read docs/frontend-spec.md section 8.6, then docs/prd/restaurant.md sections 4, 6,
7, 11, 12, 16 and 18.

Build the Restaurant pack and its industry-only screens: Today's service,
Reservations (with waitlist and analytics tabs), Floor and tables, Menu (with menu
engineering), Kitchen, Food safety. Configure the shared modules for Restaurant:
sub-recipes and yields, cellar stock location, temperature at receiving.

Reuse SchedulerGrid, FloorPlan, ReservationStatusFlow, ChecklistRun and
QuadrantChart. Do not create restaurant-specific copies. Navela Terrace, the hotel
outlet, must open this same application.

Done when:
- Restaurant Manager persona: Sol is complete; Dim shows only tasks and schedule.
- Head Chef sees Kitchen, Recipes and Food safety, and no guest contact data.
- A reservation can be created, seated on the floor plan and released.
- Sol's beef price story and Dim's overdue temperature check are visible.
Stop here and report what was reused and what was added to shared components.
```

## Phase 5 — AIDEA Hotel

```text
Read docs/frontend-spec.md sections 1 (the tension note), 8.4 and 9, then
docs/prd/hotel.md sections 3, 4, 5, 6, 10 and 13.

Build the Hotel pack and its industry-only screens: Today, Front desk, Reservations
(booking chart and list), Rooms, Guest bill, Housekeeping (supervisor board and the
phone "My rooms" flow), Room standards, Linen, Revenue. Configure shared modules for
Hotel: warehouse and department stores, quote comparison and approval limits in
procurement, room link and QR label in maintenance.

Important:
- The guest bill records payments as plain entries on sample data. No card terminal,
  no fiscal document. The invoice preview is labelled "Demo — not a fiscal document".
- The hotel has no food-and-beverage screens of its own. Its sidebar lists Outlets
  (Navela Terrace, Lobby Bar), which switch context into the Restaurant and Cafe
  applications. Hotel Today shows the outlets' sales totals.
- The booking chart reuses SchedulerGrid. Check-out must create a housekeeping task.

Done when:
- The chain works: check in, add charge, record payment, check out, housekeeping
  task appears, housekeeper completes it on a phone width, room becomes clean,
  consumption shows against the standard.
- Receptionist and Housekeeper personas see only their areas.
- Room 304 out of order and the floor 3 shampoo variance are visible.
Stop here and report.
```

## Phase 6 — AIDEA Nightclub

```text
Read docs/frontend-spec.md sections 8.7 and 9, then docs/prd/nightclub.md
sections 2.3, 4, 5, 6, 7, 8, 12 and 17.

Build the Nightclub pack and its industry-only screens: Tonight, Events (calendar,
list and the event page with its tabs), Guest lists (with the phone check-in flow),
VIP tables, Promoters, Ticketing, Security and incidents. Configure shared modules:
stock per bar and event allocation in inventory, event shifts in team, event
profitability in finance.

Important:
- Reports and dashboards group by business day (18:00 to 06:00), never by calendar day.
- Ticket sales and entry scans are always separate figures.
- Show the fixed note that a guest-list entry is not proof of identity or admission.
- The Promoter persona sees only assigned events and their own lists. Test this.
- Incidents are visible only to roles with the security-incident data category.
- Minimum spend and deposits are information only. No charging.

Done when:
- Host persona on a phone width can check guests in; Tonight updates; a duplicate
  check-in warns.
- The three Klub Orbita planted stories are visible.
- Promoter cannot reach any other promoter's list by URL.
Stop here and report.
```

## Phase 7 — Walkthrough, polish, hand-over

```text
Read docs/frontend-spec.md sections 10 and 11.

1. Run the walkthrough in section 10 step by step in the browser. Fix every dead
   end, inconsistency and empty screen you meet.
2. Write the Playwright route smoke test from acceptance criterion 5: every route,
   every persona, no error boundary, no forbidden navigation item.
3. Go through acceptance criteria 1 to 12 and report pass or fail for each, with
   evidence. Fix failures.
4. Review for duplicates: list any two components or screens that do the same job
   and merge them.
5. Check 1440, 1024 and 390 px, both themes, keyboard navigation.
6. Write README.md: how to run, how to build static files, how to rename the sample
   organization, the persona list, and the walkthrough script for the presenter.
7. Remove /dev/patterns from the production build.

Done when all twelve acceptance criteria pass. Report anything that does not.
```

---

## Suggested order across the 2 to 3 weeks

This is a sequence, not a promise of durations. Adjust after Phase 3, which is the largest.

| Order | Phase | Why here |
|---|---|---|
| 1 | 0 Scaffold, design system, shell | Everything depends on it |
| 2 | 1 Sample data | Screens need realistic data from the start |
| 3 | 2 Group layer and administration | The opening of the walkthrough; small |
| 4 | 3 Shared modules and Cafe | The largest phase; it pays for the three after it |
| 5 | 4 Restaurant | Adds the scheduler and floor plan in real use |
| 6 | 5 Hotel | Reuses the scheduler; adds the reception flows |
| 7 | 6 Nightclub | Reuses the floor plan; adds events and the door flow |
| 8 | 7 Walkthrough and polish | Leave real time for this |

If time runs short, cut in this order: Linen, Ticketing, Kitchen, Marketing, Feedback, then
dark theme. Do not cut the planted stories, the persona switch or the demo actions in spec 7.5.
They are what the stakeholders will remember.

## Prompt for a mid-phase correction

Use this when a session drifts.

```text
Stop. Re-read CLAUDE.md "Hard rules" and the spec section for this phase. List
where the current work breaks a rule or duplicates something in src/design or
src/modules. Propose the smallest fix for each, wait for my approval, then apply.
```
