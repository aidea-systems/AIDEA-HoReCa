# src/data

Sample data for the front-end demo. There is no backend.

| Folder | What it holds |
|---|---|
| `types/` | Provisional types. The real domain model is being built elsewhere and will replace them. |
| `seed/` | The invented sample organization (spec 7.2) in `organization.ts`, one file so it can be renamed; the demo personas; the catalogues the generators draw from. |
| `generators/` | Deterministic generators (spec 7.3). `buildWorld(anchor, seed)` builds everything the demo knows for one moment: the same moment and seed always give the same world. `planted.ts` holds the planted stories (spec 7.4). |
| `domain/` | Pure functions over the world: reading the sales, recipe costing, theoretical stock use, and `stories.ts`, which finds the exceptions in the records. |
| `store/` | The demo store (Zustand): the world in memory, changed by demo actions, rebuilt by "Reset demo data". |
| `repositories/` | The only door into this folder. Screens, the shell and `core` import from `@/data/repositories` and nowhere else (spec 3.1 rule 5, enforced by lint). |

## How it fits together

- The organization and the personas are read straight from the seed, so the shell draws at once.
  The rest (the world) is generated the first time a repository needs it, for the moment `demoNow()` shows
  (`?now=2026-12-19T21:00` overrides it). It is a picture of that moment: "today", "overdue" and
  "tonight" are judged against it, so the planted stories do not drift while a demo runs. Demo
  actions are stamped with the running clock.
- Repositories are async and wait 150 to 400 ms, so loading states are real. They return
  view-ready shapes; swapping in a real API later changes repositories only.
- Reads go through `read()`, demo actions through `write()` (`repositories/runtime.ts`). Every
  action in spec 7.5 is a `write()`. After each one the store tells the application
  (`onDemoDataChanged`), which reads its screens again.
- Exceptions are never stored. `domain/stories.ts` finds them in the records each time, so an
  action that fixes a record removes its exception, and approving a purchase order removes it
  from the notification panel.
- An action that cannot be carried out throws `ActionError` with a message written for the user;
  a record that does not exist throws `NotFoundError`.

## Tests

- `generators/world.test.ts` — determinism and the volumes of spec 7.3.
- `domain/stories.test.ts` — every planted story, at eight different moments.
- `repositories/repositories.test.ts` — what the shell reads, search, and each action of spec 7.5.
