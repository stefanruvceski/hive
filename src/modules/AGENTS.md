# src/modules — Hive mini-apps

Each folder is one module (Health, Habits, Money…), launched from Home. Start one with `pnpm new:module <id>` — never by hand. Rules: [01](../../docs/agent-rules/01-architecture.md), [07](../../docs/agent-rules/07-data-state.md); why: [ADR 0001](../../docs/decisions/0001-modules-sqlite-native-only.md).

## Anatomy

```
src/modules/<id>/
  data/schema.ts        Drizzle tables, every name prefixed `<id_snake>_` (habits → `habits_entries`)
  data/queries.ts       key factory + queryOptions + TanStack Query hooks over getDb()
  screens/<name>/       index.tsx (named export) + index.test.tsx; private parts in ./components/
  domain/               pure logic (no React, no database) + colocated *.test.ts
src/app/<id>/index.tsx  thin route → screens/home;  src/app/<id>/<name>.tsx → screens/<name>
.maestro/<id>.yaml      opens the module from its tile on its Home group card (`home-open-<id>`)
```

- **Isolation (lint).** A module never imports another module (`local/no-cross-module-imports`) or `src/app`. Shared code moves down to `src/components`, `src/hooks`, `src/lib` or `src/utils` — which in turn never import `src/modules`.
- **From one app to another.** Data that must arrive goes through the event outbox (`@/lib/events`). A form the user fills in next (a receipt to Split, a share to Money) goes through `@/utils/expense-draft`: `handOver()` keeps the draft in memory and the route carries its id as `from`. A book an app made for the e-reader goes to Books the same way, through `@/utils/made-book`.
- **From Claude.** An app can ask the Claude app and take the pasted answer (Health's `new-workouts` is the example): the prompt and the reading are pure in `domain/`, the keys in the answer are the app's own, every value is checked there, and the user sees the change before anything is saved.
- **Registry.** `registry.ts` (`hiveModules`) is the shell's list: `id`, `title`, one-line `description` (never empty, `registry.test.ts`), `icon` (per-platform `SymbolView` name), `tint` (its `AppTints` color), `group` (its default Home group from `defaultHomeGroups`), `href`, and optionally `useHomeSummary` — its widget in Home's Today section (#33): a hook returning `HomeSummaryResult` (`@/utils/home-summary`), kept in `data/home-summary.ts` with the counting in `domain/` (Habits is the example). `searchRows` (`data/search-rows.ts`) is what the search across apps (`/search`) finds in the module; its hrefs are the module's own routes, so its lock covers them. `useTypedActions` (`data/typed-actions.ts`, a hook) is what Search can do with the typed words ("coffee 350" → an expense): the reading is pure in `domain/`, an action saves at once and offers Undo itself. `weekReport` (`data/week-report.ts`) is the module's part of Your week (`/week`): lines, and days and numbers a day to compare with other apps (`@/utils/week-report`). Its order is the default order within a group; where the user moved, pinned or hid an app is stored in `home_apps`. It is not a module and is exempt from the isolation rule.
- **While Hive is closed.** `background.ts` runs each app's part in Android's one job ([ADR 0010](../../docs/decisions/0010-background-checks.md)); Feeder's `data/background-check.ts` is the example. No screen exists then: no hooks, no snackbar, and no question to the user.
- **Data.** Screens read and write only through `data/queries.ts` hooks; components never call `getDb()`. A module touches only its own tables. Keys start with the module id. Four states on every data screen, data first ([07 §1](../../docs/agent-rules/07-data-state.md)).
- **Migrations.** Edit `data/schema.ts` → `pnpm db:generate` → review and commit the generated SQL in `src/lib/db/migrations/`. Never hand-edit migrations; destructive changes need a data-preserving migration — user data lives only on the device ([07 §8](../../docs/agent-rules/07-data-state.md)).
- **Tests.** expo-sqlite doesn't run in Jest: screen tests `jest.mock('../../data/queries')` and set hook return values; `domain/` logic is tested directly with no mocks ([09 §5](../../docs/agent-rules/09-testing.md)).
- **Screens.** `pnpm new:screen <id>/<name>` adds screen + test + route `/<id>/<name>`; then link to it with `<Link href="/<id>/<name>">`.
