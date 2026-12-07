# apps/admin

Administration (spec 8.8): Organization, Users and roles, Modules, Integrations.

- `screens/` — one file per route. `index.ts` exports them to the router in `src/app`.
- Organization, Users and roles and Integrations are read-only. The demo has no real
  authentication and nothing is connected, so there is no "Invite user" and no "Retry".
- Modules is the one screen that changes something: switching a module calls
  `useSetModuleEnabled` (core/entitlements) and the unit's navigation follows at once.
  "Reset demo data" switches everything back on.
- The modules of an application come from its pack (`modulesOfPack`). The Planned
  modules are the list in `core/entitlements/planned.ts`; they appear on this screen
  and nowhere else.
- `/admin/integrations?connector=<id>` opens that connector; the failed-import exception
  links there. `/admin/modules?unit=<id>` opens that unit.
