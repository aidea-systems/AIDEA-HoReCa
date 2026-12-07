# apps/group

The group layer (spec 8.2): Portfolio, Compare, Exceptions and the company page.

- `screens/` — one file per route. `index.ts` exports them to the router in `src/app`.
- `components/` — pieces two screens share: the four headline figures, the unit card,
  the legend that holds the definitions of the card measures, people with access.
- `lib/measures.ts` — how the common measures are worded and judged: formatting,
  the margin signal, the definition of every measure. The figures themselves come from
  `getGroupPerformance()` in `src/data/repositories`; nothing is calculated here.
- `lib/exceptions.ts` — where an exception leads. Until the unit applications are built
  (Phases 3 to 6) an exception inside a unit opens the unit's landing screen.
  `resolveException` finds industry screens in the pack's routes; when the shared module
  routes are mounted in Phase 3 it has to learn about them too.

The common measures are a proposal (the group layer has no PRD). They cover the last 28
completed business days against the 28 before.

What a persona sees depends on `can()`: operational data (utilization, guest rating,
exceptions) is absent for a role without the `operational` category, and "People with
access" is shown to those who may open Administration > Users and roles.
