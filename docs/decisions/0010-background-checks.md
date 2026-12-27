# ADR 0010 — Background checks: one Android job for all of Hive

- **Date:** 2026-12-27
- **Status:** Accepted
- **Decided by:** the maintainer (the library, what may be sent, how often, the switch, Android only); details marked "agent" were decided while building
- **Amends:** [ADR 0006](0006-health-figure-and-services.md), point 7, and [ADR 0007](0007-feeder-tuya-cloud.md), points 6 and 11 (no background work)

## Context

A meal skipped for one day came back only when Hive was opened again, and widgets were as old as the last visit. Hive has no server, so only the phone itself can look at the feeder.

## Decision

1. **`expo-background-task`, Android only.** On iOS the system often ignores short intervals, and there is no iPhone to test on. The library is left out of the iOS app (`expo.autolinking` in `package.json`): without its own settings there it would still register itself at every start (agent).
2. **One job for all of Hive.** Android gets a single job, every 30 minutes at the earliest, and `src/modules/background.ts` runs each app's part in turn. An app that fails stops no other.
3. **The task is defined in `index.ts`, the app's entry** (agent). Android starts Hive without a screen, and Expo Router loads the root layout only when it draws one, so a task defined there would not exist.
4. **In the background Hive sends one thing only:** the schedule from before a one-day change that is over, through the same `changePlan` as on the screen and in the same queue. It never feeds and never pauses. A change made elsewhere is left alone, and a notification says so.
5. **No answer means no conclusion.** Hive then changes nothing and says nothing, and the next check asks again.
6. **An update of the database waits for a start with a screen** (agent). Until then the job does nothing (`readyWithoutScreens`).
7. **It is a switch in Feeder's settings, off at first.** It needs permission for notifications. Without a connected feeder, after signing out or with the switch off, Android has no job from Hive.

## Consequences

- A native change: it needs a store release and a new development build. An older development build doesn't start with this code.
- It is a help, not a guarantee. Battery saving can delay a check for hours, and after "Force stop" none runs until Hive is opened. So a skipped meal still only loses its one weekday, and "A one-day change is over" is still planned, three hours later than without checks. Settings shows when the last check ran.
- Each check asks Tuya once, and renews the login about every two hours. Were Android to stop Hive exactly between Tuya's answer and saving the new login, the user would have to sign in again.
- Another app that needs work in the background adds a line to `src/modules/background.ts`, not a second job.
