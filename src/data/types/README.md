# Provisional types

Every type in this folder is provisional. The real domain model is being built elsewhere and
**will replace these**. They exist only so the sample-data generators have something to fill.

- `organization.ts` — the sample organization and the demo users.
- `shared.ts` — records every industry shares: products, recipes, stock, procurement, team,
  maintenance, people, tasks, feedback, campaigns, imported sales, integrations, finance.
- `industry.ts` — hotel, restaurant and nightclub records.
- `world.ts` — `DemoWorld`, everything the demo knows in one object. The generators fill it and the demo store holds it.

The names follow the PRD entity inventories (cafe §27, restaurant §33, nightclub §31; the hotel
PRD has none, so its records are derived from sections 4, 5 and 6). They are flatter than a real
schema would be: no audit trail, no versioning, no ownership rules.

Nothing outside `src/data` may import from here. Screens depend on the return types of
`src/data/repositories`, which are view shapes and stay stable when this folder is replaced.
