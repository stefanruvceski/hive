# ADR 0006 — Health: a 3D figure instead of photos, and services with the user's own keys

- **Date:** 2026-12-23
- **Status:** Accepted
- **Decided by:** the maintainer (scope, look, the services, the new libraries); details marked "agent" were decided while building

## Context

Health is the port of the training app in hive-poc. The old app showed two downloaded photos for each exercise, kept keys in plain preferences, and copied the logged sets into the strength workout a Garmin watch had recorded. The last part is a must: the watch runs a free workout, sets are ticked on the phone, and afterwards the watch's activity shows the real exercises, reps and weights.

## Decision

1. **One 3D person shows every exercise**, drawn on the phone with `expo-gl` and `three`, offline. The body is made from the CC0 MakeHuman mesh by the scripts in [`scripts/figure/`](../../scripts/figure/README.md).
2. **Movement is authored as positions, never as joint angles** (agent). An exercise says where the hips, trunk, feet and hands are at a few moments; elbows, shoulder blades and balance follow from a rig with a healthy person's joint ranges. A test fails when any exercise leaves them, so a new one cannot look like an injury.
3. **Elbows and balance are worked out in advance** (`pnpm figure:bake`) and the phone only plays them (agent): about a millisecond of work a frame.
4. **Services are reached from the phone with the user's own key or account.** Hive has no server ([ADR 0005](0005-no-server-api-routes.md)). `remote()` in `src/lib/api.ts` is the only way out for them; keys and tokens are in `expo-secure-store` through `src/lib/secrets.ts`, never in SQLite, a backup, a log or the query cache.
5. **Garmin is reached the way its phone app does it**, because there is no official way to write a workout's sets. The password goes to Garmin once and is not kept. Garmin can break this at any time, so nothing else in Health depends on it and every failure says so.
6. **The coach names no model in the code** (agent): it asks which models the key can use and takes the newest large one, unless the user picks another.
7. **Reminders are planned while the app is open**, a week ahead, like Habits' (agent). Health does no background work ([ADR 0010](0010-background-checks.md) is for Feeder): what the old app found out in the background (a workout analysed, a badge) shows as news on the Week tab.
8. **Widgets and the workout notification are Android only.** `plugins/with-android-widgets.js` keeps the iOS project as it was, because the library's iOS part needs its own App Group and signing profile.

## Consequences

- A native change: new libraries, permissions for Health Connect and Android 8 as the lowest version. The next merge to `main` builds for the stores; no over-the-air update reaches older builds.
- Several screens read one snapshot of all health data (`health-queries.ts`) instead of a query each. It is a few thousand small rows; if it ever grows past that, split it by year first.
- Home, the widgets, the reminders and a sync read only the last 120 days of that snapshot (`recentHealthQuery`), so years of history never slow the start of the app.
- The watch records a day's strength training once, so copying sends everything logged that day together.
- A shared picture with streets or satellite asks Esri for map tiles of the route's area; "Route only" and "No map" ask nobody.
- R8 strips the constructor of `expo-gl`'s `GLView` (Expo keeps only those of `ExpoView`s) and renames the Java it calls from C++, and the library ships no rule against either, so `app.config.ts` keeps its classes. A new library with native code is tried in a preview build before it ships, never only in a development build.
- Changing an exercise means running `pnpm figure:bake` and `pnpm figure:thumbs`; the library test says so when it was forgotten.
