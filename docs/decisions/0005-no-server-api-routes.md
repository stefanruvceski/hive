# ADR 0005 — No server API routes; Android release builds are shrunk

- **Date:** 2026-12-20
- **Status:** Accepted
- **Decided by:** the maintainer (app optimization audit); details marked "agent" were decided while building
- **Amends:** [ADR 0001](0001-modules-sqlite-native-only.md) (the `web.output: 'server'` exception)

## Context

ADR 0001 made Hive native-only but kept `web.output: 'server'` so Expo Router API routes could work. The only route was `src/app/api/health+api.ts`; it was never deployed (no workflow hosts a server), while it kept `react-dom` and `react-native-web` in the dependencies and a web exception in every rulebook. Android release builds also shipped without R8, and with permissions that libraries merge into the manifest but Hive never uses.

## Decision

1. **No server API routes.** `web` is removed from `app.config.ts`, `src/app/api/` is deleted, and `react-dom` / `react-native-web` are removed. A future backend is a separate service reached through `api<T>()` (`src/lib/api.ts`, `env.apiUrl`); `src/screens/settings/use-health.ts` stays as the remote-hook exemplar (agent).
2. **Reintroducing API routes is a maintainer decision**: it restores `web.output: 'server'` and the two web dependencies, and the API-route rules in 07 §10, 13 §8 and 14 §7 apply again.
3. **R8 on Android release builds**: `expo-build-properties` with `enableMinifyInReleaseBuilds` and `enableShrinkResourcesInReleaseBuilds`.
4. **Blocked permissions** in preview and production: `SYSTEM_ALERT_WINDOW`, `WRITE_SETTINGS`, `READ_EXTERNAL_STORAGE`, `WRITE_EXTERNAL_STORAGE`. The development client keeps them for its tools. Files go through the system picker, so no storage permission is needed.
5. **Predictive back** (`android.predictiveBackGestureEnabled: true`). Reversed on 2026-12-23: React Native 0.88 registers its Back callback only on Android 16 and up, so on Android 13–15 Back closed the app from every screen. It is `false` until React Native handles Back on those versions too.

## Consequences

- A native change: the next merge to `main` builds and submits to the stores, and preview testers need a new preview build.
- A release-only crash from R8 stripping a class used by reflection shows up only in release builds: test a preview build before shipping.
