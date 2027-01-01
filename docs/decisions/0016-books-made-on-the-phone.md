# ADR 0016 — Books Hive makes for the e-reader: the pocket trainer and the ghost photo

- **Date:** 2027-01-01
- **Status:** Accepted
- **Decided by:** the maintainer (both ideas, in one PR, without checkpoints on the way); details are the agent's
- **Follows:** [ADR 0001](0001-modules-sqlite-native-only.md) (modules stay apart), [ADR 0006](0006-health-figure-and-services.md) (the figure), [ADR 0015](0015-books-shelf-and-picco.md) (the shelf and the Picco)

## Context

An e-reader turns pages and nothing else, and it can tell the phone nothing back. Two things use exactly that: a workout drawn with Health's figure, and a friend's face that comes out of the fog page by page.

## Decision

1. **An ordinary EPUB.** Any reader opens it, and it goes the way of every book: on the shelf, then to the Picco over Wi-Fi or the cloud. Pages that follow each other quickly are pictures in one chapter, each taller than half a screen, so each has a page of its own on any reader.
2. **The figure is drawn in JavaScript** (`figure/ink.ts`), not with the graphics chip: every triangle is painted into an array, with outlines, four greys and the working muscles hatched. The same drawing comes out on every phone and in a test. What it needs of the textures is read once, by `scripts/figure/body/ink.py`, into `assets/figure/ink.json` (38 KB).
3. **Only the four greys of the paper**, drawn flat or mixed from dots by Hive, so the reader has nothing left to decide.
4. **Health hands the finished file to Books** through `utils/made-book.ts`: the address waits in memory and the route carries an id. A route can not point Books at a file.
5. **One drawing for each exercise**, with where it starts and where it ends beside each other (a lying figure under each other), and an arrow. Until 2027-01-01 the pages moved the figure, eight drawings a repetition; the maintainer tried it and two positions are enough (maintainer). The start is the first key of a movement and the end the one farthest from it; the few that begin at their end, like a swing, name both (`ends` in `figure/types.ts`).
6. **The workout in the book** is what is left of the one going on, without the sets ticked off already, or what the plan starts the next strength day with, with the same weights as in Health.
7. **The ghost photo stays on the phone.** The copy from the camera or the picker and the pages are deleted when the book is made or the screen is left, the pages are shown past the picture cache, and what stays when Hive is killed halfway is swept at a later start. The book is called "Fog", its cover is fog, and its id says nothing either. Sent through the cloud it goes to BOOX like any book, which the Send screen says.
8. **The camera on Android 10 and later only.** Before that the camera needs a permission to write files that Hive does not ask for. On iOS the reason shown for the camera speaks of cards and receipts, and changing it takes a store release. There a photo is picked.

## Consequences

- No native change, no dependency, no new table.
- Each workout and each trick is a book on the shelf until it is deleted.
- A workout of five exercises is five drawings and 60 KB. On a phone JavaScript runs without a compiler; a computer running it the same way takes some 0.3 s a drawing, so a workout takes a few seconds. There is progress and Cancel, the screen gets a turn between drawing and packing, and the phone stays awake.
- How fast the Picco turns such pages, and how it shows the greys, was not tried when this was written.
