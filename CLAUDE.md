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
