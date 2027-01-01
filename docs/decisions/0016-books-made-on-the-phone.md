# ADR 0016 — Books Hive makes for the e-reader: the pocket trainer and the ghost photo

- **Date:** 2027-01-01
- **Status:** Accepted
- **Decided by:** the maintainer (both ideas, in one PR, without checkpoints on the way); details are the agent's
- **Follows:** [ADR 0001](0001-modules-sqlite-native-only.md) (modules stay apart), [ADR 0006](0006-health-figure-and-services.md) (the figure), [ADR 0015](0015-books-shelf-and-picco.md) (the shelf and the Picco)

## Context

An e-reader turns pages and nothing else, and it can tell the phone nothing back. Two things use exactly that: a workout whose pages move Health's figure, and a friend's face that comes out of the fog page by page.

## Decision

1. **An ordinary EPUB.** Any reader opens it, and it goes the way of every book: on the shelf, then to the Picco over Wi-Fi or the cloud. Pages that follow each other quickly are pictures in one chapter, each taller than half a screen, so each has a page of its own on any reader.
2. **The figure is drawn in JavaScript** (`figure/ink.ts`), not with the graphics chip: every triangle is painted into an array, with outlines, four greys and the working muscles hatched. The same drawing comes out on every phone and in a test. What it needs of the textures is read once, by `scripts/figure/body/ink.py`, into `assets/figure/ink.json` (38 KB).
3. **Only the four greys of the paper**, drawn flat or mixed from dots by Hive, so the reader has nothing left to decide.
4. **Health hands the finished file to Books** through `utils/made-book.ts`: the address waits in memory and the route carries an id. A route can not point Books at a file.
5. **The workout in the book** is what is left of the one going on, or what the plan starts the next strength day with, with the same weights as in Health.
6. **The ghost photo stays on the phone.** The copy from the camera or the picker and the pages are deleted when the book is made or the screen is left. The book is called "Fog" and its cover is fog. Sent through the cloud it goes to BOOX like any book, which the Send screen says.
7. **The camera on Android only.** On iOS the reason shown for the camera speaks of cards and receipts, and changing it takes a store release. There a photo is picked.

## Consequences

- No native change, no dependency, no new table.
- Each workout and each trick is a book on the shelf until it is deleted.
- A workout of five exercises is about forty drawings and 300 KB. Measured on a computer a drawing takes some 25 ms; a phone will need many times that, so there is progress and Cancel.
- How fast the Picco turns such pages, and how it shows the greys, was not tried when this was written.
