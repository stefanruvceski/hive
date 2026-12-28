# ADR 0011 — The logo can be chosen, and the icon on the phone follows

- **Date:** 2026-12-28
- **Status:** Accepted
- **Decided by:** the maintainer (the four logos, Android only, a module of our own, the launch too); details marked "agent" were decided while building

## Context

Hive has four logos and the user picks one in Settings. Inside the app that is a drawing. The icon on the phone is part of the build: Android and iOS only let an app switch between icons that are already in it, and Expo SDK 58 has nothing for that.

## Decision

1. **A setting, `logo`, says which one.** It describes this phone, like the other settings, so it is not in the backup.
2. **On Android the icon changes too, on iOS only the logo inside Hive.** There is no iPhone to test on.
3. **Our own module, `modules/app-icon`, and plugin, not a library.** `expo-alternate-app-icons` changes the icon at once, which closes the app (point 6), and answers that it worked when Android refused.
4. **Every logo is a launcher entry of its own** (`<activity-alias>`), and only the chosen one is on. `MainActivity` gives up its launcher entry and is never switched off: links, widgets and notifications open it (agent).
5. **The icons come from `assets/logo.json`**, written as Android vectors during the build (agent). They are a few KB. `app.config.ts` hands the drawings to the plugin, which makes them part of the fingerprint: a changed drawing is a new build.
6. **The icon changes a second after the user leaves Hive, not at the tap** (agent). Android closes an app whose launcher entry is switched off (`disabled-package` in its log; seen on Android 13). A file picker, a share sheet or a question of the phone on top of Hive is not leaving. The logo inside Hive changes at once.
7. **The icon follows the setting** (agent). `AppIconSync` asks for it when the setting changes and at every start, in case Hive was closed before the icon could change.
8. **The picture at Hive's launch follows too, on Android 12 and up.** An entry names a style in its meta-data and the module gives it to Android (`setSplashScreenTheme`), which remembers it. This doesn't close Hive, so it happens at the choice. Older Android draws the launch from the manifest before Hive runs, so there it stays the comb.

## Consequences

- A native change: it needs a store release and a new development build.
- After a change Hive starts from the beginning when it is opened again, and it is gone from the recent apps.
- When the launcher entry changes, some launchers take the icon off the home screen. It is then only in the list of apps, and Settings says so. The first update to this build moves the entry from `MainActivity` to an alias, so it can happen then too.
- Notifications and the phone's own list of apps in its settings show the comb, whatever is chosen: Android takes them from the app and not from the entry.
- Never rename a logo's id or an alias: the phone remembers by name which one is on, and a phone whose entry disappears has no icon left.
- A new logo is a drawing in `assets/logo.json` and a line in `src/utils/logos.ts`.
