# Reviewing Hive

What the shared `review` skill needs to know about this repo. Also read `AGENTS.md`, the
`docs/agent-rules/` files for the touched domains and
[review-lessons.md](../docs/agent-rules/review-lessons.md). Run `pnpm check` first.

## Risks, worst first

1. **Data:** it exists only on the phone. Can a migration, cascade, restore or failed write lose or
   change the user's rows? Is a new table in the backup? Was a pushed migration rewritten?
2. **Domain:** money in minor units, stored dates vs time zones, empty and very large input.
3. **Failure:** double tap, app killed halfway, rollback of an optimistic update, event handlers that
   run twice.
4. **Release:** a merge to `main` ships to users. Does JS need native code that installed builds lack?
   Can R8 strip a class? Is there a new permission?
5. **Navigation and platform:** deep link, Android back, swipe-back, safe areas, large text, dark mode.
6. **Performance:** work on app start, unbounded queries, long lists.
7. **Security:** secrets in SQLite, backups, logs or the query cache; the app lock; shared files.

An accepted finding becomes an entry in `review-lessons.md`.

## Not a finding

Deliberate decisions that look like bugs. Check a candidate against this list before you report it.
It is a finding only if the code contradicts the decision, or the decision's reason no longer holds.
Add a line only for a decision that is recorded somewhere, and link to it.

- **Tables missing from the backup:** `settings`, `home_app_usage`, `core_events`,
  `core_event_cursor`, `core_event_failures`, `core_error_log`, `health_syncs`, `feeder_status` and
  `feeder_overrides`. Reasons:
  `src/modules/backup-tables.ts`. Any other missing table is a finding.
- **Foreign keys off during migrations** and on right after them: `docs/agent-rules/07-data-state.md` §8.
- **An event delivered twice.** Consumers must be idempotent; one that is not is the finding
  ([ADR 0003](../docs/decisions/0003-module-events-outbox.md)).
- **Events kept past 90 days** while an expected consumer has not registered (ADR 0003 §5).
- **Money totals that ignore a later rate change.** The rate is fixed when the entry is saved
  ([ADR 0002](../docs/decisions/0002-money-spaces-and-rates.md) §3).
- **A foreign-currency rule that waits** instead of creating an entry without a rate (ADR 0002).
- **No web support, no server, no API routes**
  ([ADR 0005](../docs/decisions/0005-no-server-api-routes.md)).
- **No certificate pinning:** `docs/agent-rules/13-security.md`.
- **No background sync in Health, and Android-only widgets**
  ([ADR 0006](../docs/decisions/0006-health-figure-and-services.md)).
- **Unofficial Garmin access** that can break. A failure that is not reported to the user is a finding.
- **Tuya sign-in through Home Assistant's client ID, with tokens in URLs**
  ([ADR 0007](../docs/decisions/0007-feeder-tuya-cloud.md)). A token in an error, a log or a query key
  is a finding.
- **A feeding that is never retried**, and "Hive doesn't know" after a timeout (ADR 0007 §4).
- **Missing `useMemo` or `useCallback`.** The React Compiler does it.
- **Anything typecheck, lint or Prettier reports.** Those are tool output.
- **Slow code without a number.** Name the size or the time, or leave it out.
