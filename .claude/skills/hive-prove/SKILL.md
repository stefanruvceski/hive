---
name: hive-prove
description: Prove a Hive change works in the running app, not only in Jest. Use when the user says "prove it", and before handing off any change to UI, stored data, native code or a library.
---

# Prove it

A green `pnpm check` is the start, not the proof: Jest mocks the native side. Show the change
working, and say plainly what you did not run.

## 1. Pick the proof from the diff

List the changed files, then do every row that matches:

| The diff touches                                                  | Proof                                           |
| ----------------------------------------------------------------- | ----------------------------------------------- |
| Pure logic (`domain/`, `utils/`)                                  | A focused Jest test with the edge cases         |
| A screen or component                                             | §3 on iOS and Android                           |
| `data/schema.ts`, `migrations/`, `src/lib/db/`, `src/lib/backup/` | §4                                              |
| `app.config.ts`, `plugins/`, a native dependency, GL, worklets    | §5                                              |
| A user-visible flow                                               | Its Maestro flow, if `maestro` is installed     |
| Docs or agent files only                                          | `pnpm docs:check`; run the examples you changed |

For a bug, first show it failing on the old code. Keep that test: a fix ships with it.

## 2. Limits

- Simulators and emulators only. Never install on, wipe or restore over a physical phone: its data
  exists nowhere else.
- Never start a cloud build: no `eas build` without `--local`, and no `pnpm build:preview`.
- Start only what you need, and stop the servers and devices you started.

## 3. Screens

Use a dev build and `agent-device` (`agent-device help workflow` first). The app id is
`com.ruvceski.hive.dev`. On each platform walk through:

1. The golden path, from Home the way a user gets there.
2. Empty state, and the error state when the change can cause one.
3. Dark mode, and the largest text size.
4. Leaving: Android's back button, iOS swipe-back, and a form with unsaved changes.
5. A quick double tap on every button that saves.

Take a screenshot of each state you claim, and open it before you cite it.

## 4. Stored data

Prove the upgrade with real rows, never only a fresh install:

1. Run the base branch's JS (from a worktree) in the dev build and add data to the changed tables
   and to the tables that reference them.
2. Run this branch's JS in the same install. Every row must still be there and correct.
3. If a backed-up table changed: export a backup, change something, restore it, and compare. A backup
   made on the base branch must restore too.
4. A new table is in `src/modules/backup-tables.ts`, or its absence is explained there.

## 5. Native code and release builds

R8 strips and renames Android classes, so a class looked up by name breaks only in a release build.
A dev build cannot prove this (it is how the 3D figure broke).

- Android: `npx eas build --profile preview --platform android --local --non-interactive --output <scratch>/hive.apk`,
  install it on the emulator, open the changed screen, and read the device log for crashes.
- iOS: `npx expo run:ios --configuration Release` on a simulator.
- Say whether the change is OTA-safe or requires a store release (`docs/agent-rules/10-ci-release.md`).

## 6. Report

One line per check: **proven**, **failed** or **not run**, with the command, the platform and the
evidence. A platform you did not run is "not run" with the reason, never "should work". If a check
failed, say so first.
