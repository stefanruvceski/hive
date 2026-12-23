---
name: hive-review
description: Have a second model review a Hive change for data loss, release and mobile bugs, in a short loop until no real bug is open. Use when the user says "hive review" or "review loop", or asks for a second opinion on a diff.
---

# Review loop

A second model finds what the author cannot see. You check every finding against the code before you
act on it. The change must not grow because of the review.

## 1. Scope

Run `git status --short` and find the base (`git merge-base HEAD origin/main`, or `HEAD` for
uncommitted work only). If unrelated changes overlap yours, stop and ask. Run `pnpm check` first.

## 2. Reviewer

Use the model the user names. Otherwise use the strongest available model from another provider (in
T3 Code: `orchestrator_capabilities`, then `delegate_task` with `role: "review"`). If there is none,
say so and ask before you use a model from your own provider. One reviewer at a time.

## 3. Brief

Fill this in and send it with the full text of [not-a-finding.md](not-a-finding.md):

```
Review only. Do not edit, commit, push, comment on GitHub or start subagents.
Repo: <absolute path>
Base: <sha> (`git diff <base>`, plus the untracked files in `git status --short`)
Intent: <1-2 sentences>
Out of scope: <paths or topics>
Checks: <results, and what was not run>

Read AGENTS.md, the docs/agent-rules files for the touched domains and review-lessons.md.
Read the callers, not only the diff. Look in this order:
1. Data: can a migration, cascade, restore or failed write lose or change the user's rows?
   Is a new table in the backup? Was a pushed migration rewritten?
2. Domain: money in minor units, stored dates vs time zones, empty and very large input.
3. Failure: double tap, app killed halfway, rollback of an optimistic update, event handlers that
   run twice.
4. Release: does JS need native code that installed builds lack? Can R8 strip a class?
   Does it need a new permission?
5. Navigation and platform: deep link, Android back, swipe-back, safe areas, large text, dark mode.
6. Performance: work on app start, unbounded queries, long lists.
7. Security: secrets in SQLite, backups, logs or the query cache; the app lock; shared files.

A finding needs a realistic trigger and a wrong result. Skip style and anything in the list below.
Severity: blocker (data loss, crash, intent broken), should (a real bug users will hit), nit.
Reply:
VERDICT: APPROVE or CHANGES
S1 [blocker|should|nit] <file>:<line> <trigger> -> <wrong result>. Fix: <smallest fix>
Not checked: <what you could not verify>
```

## 4. Handle the findings

- **Real:** make the smallest fix, with a test that fails without it.
- **Wrong:** answer with evidence (`file:line`, a test or output).
- **Nit or out of scope:** decline in one line and list it as a follow-up.
- If the diff grows meaningfully because of the review, stop and ask the user.
- Never weaken a test or a rule to close a finding.

## 5. Next round

Run another round only if a blocker or `should` was open, or behavior changed since the last one.
Send the original brief, what you fixed or disputed, and the new diff. At most 3 rounds, or 5 when
the change touches stored data, backups or secrets. Reaching the limit is not approval: sum up both
sides and let the user decide.

## 6. Report

Rounds and model, verdict, what changed, what you declined and why, and what nobody checked. Then:

- For a finding the user accepts, propose an entry for `docs/agent-rules/review-lessons.md`.
- For a false finding likely to come back, propose a line for `not-a-finding.md`.
