# ADR 0007 — Feeder: the Tuya cloud from the phone, and what Hive may say about a cat's food

- **Date:** 2026-12-27
- **Status:** Accepted
- **Decided by:** the maintainer (scope, the sign-in, what stays out of the backup, factory reset); details marked "agent" were decided while building
- **Follows:** [ADR 0005](0005-no-server-api-routes.md) (no server), [ADR 0006](0006-health-figure-and-services.md) (services with the user's own account, no background work)

## Context

The maintainer has a Tuya Wi-Fi pet feeder (category `cwwsq`). It keeps its own schedule and is changed in the Tuya app. Hive should show it, feed by hand and change the schedule, with no Mac, server or Tuya developer account. The feeder understands three commands: `manual_feed`, `meal_plan` (always the whole schedule) and `factory_reset`. It reports whether it is feeding and the portions of its last feeding, and nothing about the food left, jams or the cat.

## Decision

1. **Hive talks to Tuya's cloud from the phone, signed in the way Home Assistant is**, with that project's public client ID. It is not an official way for other apps and Tuya can close it at any time. Then every screen says so, and the feeder goes on by its own schedule: nothing about feeding on time depends on Hive. Not used: the local network (needs a native TCP library and works only at home), MQTT, a server, and a Tuya developer project (its secret would have to be typed in and its access extended every few months).
2. **Tokens in addresses are accepted here only.** Tuya's protocol puts the user code, the QR token and the refresh token in URLs, against [13 §3](../agent-rules/13-security.md). So nothing that `remote()` throws leaves `tuya-client.ts`: every failure becomes a `TuyaError` without an address, an answer or a cause, and a test looks for tokens in all of them. The login is one value in `expo-secure-store` with the device ID; a token goes only to a host on a short list.
3. **The schedule is written by one path** (`changePlan`): read it fresh, stop when it is not what the user was looking at, send the whole list once, read it back. "Saved" is said only after the feeder shows it. A schedule that is missing from an answer is never taken for an empty one (agent).
4. **A feeding is sent at most once and never retried.** Hive can't see whether the phone has a connection, so each command is preceded by a question to the feeder (agent): without an answer nothing is sent. After that, no answer means "Hive doesn't know", never "failed".
5. **Facts and wishes are kept apart.** Hive never says that the cat ate, how much food is left, or that a meal was given; a meal is "Reported" only when Hive saw the feeder's number change at that time, else "Scheduled".
6. **Changes for one day are safe if Hive is never opened again.** Background checks ([ADR 0010](0010-background-checks.md)) are optional and Android can delay them, so skipping takes only that weekday out of the meal instead of turning it off. Hive puts it back at the next check or start, only when the feeder still has exactly what Hive left there.
7. **The order of the weekdays is known per product**, never guessed: two feeders with the same format are opposite. For a product not in `day-order.ts` everything about weekdays is hidden, and Settings shows the raw schedule so the order can be read off once.
8. **Portion sizes and the daily limit have no defaults** (agent): Hive doesn't suggest how much a cat eats.
9. **`feeder_status` and `feeder_overrides` stay out of the backup**: they describe one feeder at one moment, and an old copy could change its schedule wrongly.
10. **Factory reset** is the last item of the feeder's settings, has to be typed, and nothing else leads to it.
11. **Widgets are Android only and never act by themselves.** They change only while Hive runs, on the screen or in a background check, and a tap can't reach Hive's code when it is closed. So a tap opens a screen of Hive that asks first, a link (`feed`, `skip`) only fills in the question, and every time on a widget has its day and "as of". The names are in `app.config.ts`; a placed widget is found by its name, so none is ever renamed.

## Consequences

- The widgets change the app config, so they need a store release and a new development build.
- No live writes from a test, a script or CI: tests run against a small fake Tuya cloud (`test-tuya.ts`) that checks signatures and encrypts like the real one.
- Meal times are the feeder's clock; the countdown compares them with the phone's, so it is off while the phone is in another time zone.
- A phone that is lost or reset while a meal is skipped leaves that meal without that weekday; the schedule screen shows which days it runs.
- The last meal can only be turned off, not deleted, because whether the feeder takes an empty schedule is not known.
- Read on the maintainer's feeder (`ydh1rntzefr5jath`) on 2026-12-27: Monday is `0x40` and Tuesday `0x20`, so bit 0 is Sunday; meals added in the Tuya app come back sorted by time, which is why Hive compares schedules without their order; a login is renewed after its two hours.
- Unknown until seen on the real feeder: how long an unused login lives, what Tuya answers for an unplugged feeder, and what the feeder does with its schedule when the clocks change.
