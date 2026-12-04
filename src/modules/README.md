# src/modules

Shared business modules, one folder each (spec 8.3). Built in Phase 3.

Rules (spec 3.1, enforced by lint):
- A module imports from `core`, `design` and `data/repositories`. Never from `apps`.
- No module contains the words hotel, cafe, restaurant or nightclub in its logic.
  Differences arrive through the pack's `ModuleConfig`.
