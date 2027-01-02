# ADR 0023 — Picco: Books becomes the home of the reader, and workouts travel there and back

- **Date:** 2027-01-01
- **Status:** Accepted
- **Decided by:** the maintainer (the workout app, the server as the way, the name and that the icon is a reader and not a book); the letters, the locking and the details are the agent's
- **Follows:** [ADR 0001](0001-modules-sqlite-native-only.md) (data stays on the phone), [ADR 0006](0006-health-figure-and-services.md) (services the user connects), [ADR 0015](0015-books-shelf-and-picco.md) (the shelf and the Picco)

## Context

The maintainer's Picco now runs CrossPoint, an open firmware that runs small apps. One of them, Trening, shows the next strength workout and takes the sets, so the phone can stay in the locker. It lives outside this repo. It needs the workout from Health, and Health needs what was done. The reader is asleep most of the time, has no network in the gym, and does not check whom it talks to, so the phone and the reader can rarely meet and nothing between them can be trusted.

## Decision

1. **Books is called Picco, with a reader for an icon.** It holds the books, the games and the connection: everything the reader does. Only the title, the description and the icon change. The id, the routes, the tables and the test ids stay `books`, so nobody's data, links or order on Home move.
2. **Two letters in a box.** On the maintainer's own server there are two places: `plan` is Hive's letter, `log` the reader's. Each side overwrites its own and reads the other. There is no queue and no state to get out of step: a letter always says all there is, so a lost or repeated one changes nothing.
3. **The server can't read them.** Both are locked with AES-256-GCM (`expo-crypto` on the phone) and a key made on the reader, which the phone takes by scanning a code from its screen. The key never travels. The word in the same code only lets the two at the box. This is the first thing of Health that leaves the phone on its own, so it happens only after that scan, and "Disconnect" ends it.
4. **Hive's letter** has the next workout as the Pocket trainer finds it (`nextPocketWorkout`), with last time's best set, the bells and the rest from the settings, and the phone's offset from UTC, as the reader's clock may be on another zone. A workout that is going on in Hive is not sent.
5. **What comes back is a workout like any other**, finished, with the sets that were ticked. Its id is the reader's (`picco-…`), so it is never there twice. Hive's letter lists the ones it has, the reader lets go of them, and until it does Hive remembers them (`piccoTaken` in `health_prefs`): a workout deleted in Hive does not come back.
6. **It runs on its own** (`startup-sync.tsx`): when Hive comes to the front, a few seconds after a change in Health, and right after connecting. Without a network nothing is said; the next time asks again.
7. **The scanner is shared.** Wallet's camera screen moved to `src/components/code-scanner.tsx`; Wallet keeps what is about cards and pictures.

## Consequences

- No new dependency, no native change and no new table: it goes out over the air.
- The format of the letters is written twice, here in `domain/picco-letters.ts` and in the reader's app. Its first field is a version: each side refuses one it does not know.
- Someone with the server could delete a letter or put an old one back. An old workout is known by its id, and an old plan is replaced the next time Hive opens.
- Hive works the same without a Picco: nothing is asked and nothing is sent.
