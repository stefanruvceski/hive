# src/app — routes only

Every file here is an Expo Router route. Read [docs/agent-rules/02-navigation.md](../../docs/agent-rules/02-navigation.md) before adding or changing one.

- **Thin routes.** A route reads params, sets `<Stack.Screen options>`, and renders a screen — from `@/modules/<id>/screens/<name>` (module) or `@/screens/<name>` (shell). No data fetching, business logic or more than ~20 lines of JSX. Copy `settings.tsx`.
- **Layout.** `index.tsx` is Home (the launcher, `headerShown: false`), `settings.tsx` is Settings, `group/[id].tsx` is an open group folder (a `transparentModal` over Home, presented by the root layout), `customize.tsx` is Customize Home (a `fullScreenModal`, optional `?group=<id>` to scroll to), and each module owns a folder: `<id>/index.tsx` (its entry, opened from the Home card) plus `<id>/<screen>.tsx`. Generate them with `pnpm new:module` / `pnpm new:screen <id>/<screen>`. No tabs — the root is a plain `<Stack />`.
- **Deep links land on Home.** The root layout's `unstable_settings.anchor = 'index'` keeps Home under every deep link, so Back, Android's back button and swipe-back work after a cold start. A module that adds its own `<id>/_layout.tsx` (nested stack) sets `unstable_settings.anchor` there too.
- **`+native-intent.ts` sees every link from outside first.** It sends photos shared to Hive to `/prints/shared/<id>` ([ADR 0012](../../docs/decisions/0012-prints-photos-from-the-gallery.md)), books to `/books/shared/<id>` (`src/modules/shared-route.ts`), and leaves every other link alone. It runs before any screen: keep it small, and never let it throw.
- **Default export required** here (Expo Router resolves routes by it); everywhere else in `src/` exports are named. Lint enforces both.
- **Typed routes.** Absolute hrefs only; dynamic routes use `{ pathname: '/users/[id]', params: { id } }`. Params are strings — pass ids, never objects.
- **Deep links are untrusted input.** Validate every `useLocalSearchParams()` value before using it; never navigate to, open or fetch a URL taken from a param ([13 §4](../../docs/agent-rules/13-security.md)).
- **No web routes.** iOS + Android only — never add `.web.tsx`; a platform route (`foo.ios.tsx`) needs a universal `foo.tsx`, and splitting in `src/components/` is preferred.
- **`_layout.tsx` is the app bootstrap.** Global providers go here and nowhere else. It runs the database migrations, then switches foreign keys on (`useDatabaseReady()`), and keeps the splash up until they finish. Anything it imports (and everything that imports) is evaluated in every bundle — check new imports for module-level side effects and required env vars ([review-lessons L-001](../../docs/agent-rules/review-lessons.md)).

## api/ — none

There are no server routes ([ADR 0005](../../docs/decisions/0005-no-server-api-routes.md)). Adding one restores `web.output: 'server'` and the web dependencies — a maintainer decision; the rules are in [07 §10](../../docs/agent-rules/07-data-state.md).
