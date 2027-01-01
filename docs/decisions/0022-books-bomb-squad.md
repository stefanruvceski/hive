# ADR 0022 — Books: a bomb to talk down, its manual on the reader, both in Serbian

- **Date:** 2027-01-01
- **Status:** Accepted
- **Decided by:** the maintainer (chose this idea from a list and asked for it to be built); the puzzles, the words, the look and the details are the agent's
- **Follows:** [ADR 0016](0016-books-made-on-the-phone.md) (books made on the phone), [ADR 0017](0017-books-murder-mystery.md) (a book in Serbian), [ADR 0019](0019-books-photo-booth.md) (pages drawn in JavaScript, the reader on the back of the phone)

## Context

A phone and an e-reader are two screens that two people can not both see. One holds the phone and sees a toy bomb with a clock; the others hold the Picco with its manual, or read it off the back of the phone. To defuse it they have to talk. It is a toy: a round black cartoon bomb with a fuse and a face, and puzzles that have nothing to do with how anything real works.

## Decision

1. **The rules come from a number.** `manualOf(47)` is always the same manual, and 48 is another: nobody learns one by heart. The phone asks for the number on the manual's cover, proposes the one made last, and remembers it until Hive is closed. Nothing is stored: no table.
2. **One right answer at every step.** A test makes bombs for many manuals and defuses each from the printed pages alone (`sheetsOf`), and tries every other touch: exactly one is right. The wire rules are asked in order and end in "none of that", and a manual whose rule would never decide a bomb is not made.
3. **Six kinds of puzzle, each another way to talk:** wires cut by five ordered questions; symbols pressed in the order of their numbers, where describing them is the joke; knocks that are felt in the hand and counted; a face touched when the clock ends in its digit; words a letter apart; lamps that say where four switches go. A bomb has three, four or five of different kinds, and always one of the two loud ones.
4. **The manual is ten pictures** (`domain/bomb-pages.ts`), 480 by 640 in one chapter like the photo booth: a page is then the same on every reader, and the index can say which page is which without links, which readers keep unproven. Few words, capitals of 22 pixels and more, and a drawing wherever one says it better.
5. **The phone and the paper paint the same outlines** (`domain/bomb-shapes.ts`): a drawing is blots in ink or paper, painted in order by `inkLetters` on the page and as SVG paths on the screen.
6. **The manual and everything on the bomb are in Serbian.** This extends the exception of ADR 0017 and 0019: they are read and shouted at the maintainer's table. What is around the bomb (the setup, the result, the buttons of the screen) stays in English, and so do the labels a screen reader says about the screen; the labels of the bomb's own keys are Serbian like the keys.
7. **The game is a pure engine** (`domain/bomb.ts`) with the time passed in. The clock is a moment to end at, so a lock or a call takes nothing from it; a touch on the face counts for the digit shown 300 ms ago too, and after a touch that counted the bomb takes no other for 350 ms, so a finger that bounces is no mistake.
8. **What the hand feels is part of it:** a light tick a second, two in the last half minute, three in the last ten seconds; heavy knocks to count, during which the clock keeps quiet, with a light for a phone that can not be felt (iOS turns haptics off to save power). Nothing blinks faster than three times a second, the shake at a mistake respects Reduce Motion, and there is no sound.
9. **A mistake costs a life, three set it off;** on the hard bomb it costs 15 seconds too. The bang is drawn, and under it is what was left with the manual's own answer: the argument is the best part.

## Consequences

- No native change, no dependency, no new table. `lib/haptics.ts` has two more functions.
- The bomb has colors of its own in both schemes (`BombColors`), and the wires are told apart by color alone on the screen; a screen reader says their names.
- Whoever holds the reader can read ahead, and whoever holds the phone can peek: nothing can stop them but the others.
- How the knocks feel on a real phone, how the pages read on the Picco, and the screen itself on a device were not tried when this was written.
