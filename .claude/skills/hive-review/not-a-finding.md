# Not a finding

Deliberate decisions that look like bugs. Check a candidate against this list before you report it.
It is a finding only if the code contradicts the decision, or the decision's reason no longer holds.
Add a line only for a decision that is recorded somewhere, and link to it.

- **Tables missing from the backup:** `settings`, `home_app_usage`, `core_events`,
  `core_event_cursor`, `core_event_failures`, `core_error_log` and `health_syncs`. Reasons:
  `src/modules/backup-tables.ts`. Any other missing table is a finding.
- **Foreign keys off during migrations** and on right after them: `docs/agent-rules/07-data-state.md` §8.
- **An event delivered twice.** Consumers must be idempotent; one that is not is the finding
  ([ADR 0003](../../../docs/decisions/0003-module-events-outbox.md)).
- **Events kept past 90 days** while an expected consumer has not registered (ADR 0003 §5).
- **Money totals that ignore a later rate change.** The rate is fixed when the entry is saved
  ([ADR 0002](../../../docs/decisions/0002-money-spaces-and-rates.md) §3).
- **A foreign-currency rule that waits** instead of creating an entry without a rate (ADR 0002).
- **No web support, no server, no API routes**
  ([ADR 0005](../../../docs/decisions/0005-no-server-api-routes.md)).
- **No certificate pinning:** `docs/agent-rules/13-security.md`.
- **No background sync in Health, and Android-only widgets**
  ([ADR 0006](../../../docs/decisions/0006-health-figure-and-services.md)).
- **Unofficial Garmin access** that can break. A failure that is not reported to the user is a finding.
- **Missing `useMemo` or `useCallback`.** The React Compiler does it.
- **Anything typecheck, lint or Prettier reports.** Those are tool output.
- **Slow code without a number.** Name the size or the time, or leave it out.
