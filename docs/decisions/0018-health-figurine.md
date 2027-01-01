# ADR 0018 — The best lift as a figurine for a 3D printer

- **Date:** 2027-01-01
- **Status:** Accepted
- **Decided by:** the maintainer (more ideas, built without checkpoints on the way); the idea and the details are the agent's
- **Follows:** [ADR 0006](0006-health-figure-and-services.md) (the figure), [ADR 0016](0016-books-made-on-the-phone.md) (drawing it without the graphics chip)

## Context

Health knows the heaviest set of every exercise and has a figure that can do all of them. The maintainer has a 3D printer.

## Decision

1. **A statue of one lift**: the figure at the start or the end of a repetition, with a bell as large as its weight really is, on a base with two lines of text. Next year's figurine holds a larger bell.
2. **Made on the phone**, in JavaScript (`figure/statue.ts`), from what the drawings for the e-reader use. The body is one closed surface already; openings of the gear get lids, and lying figures turn a side to the front. A figure on a bar hangs between two posts, because nothing in a print can float.
3. **Shorts and hair are parts of their own** (`figure/garment.ts`). On the phone they are only painted on the body, and a print in one color would show a figure without them.
4. **A 3MF file** with named parts (Figure, Hair, Shorts, Weight, Bench, Base, Letters), so that a slicer can give each its own color. It is written by hand with the ZIP code that is there; no dependency. It goes out through the share sheet: Hive does not talk to the printer.
5. **The letters** are outlines of Inter (SIL Open Font License), made once by `scripts/letters/letters.py` into `assets/letters/letters.json` (22 KB), capitals and digits only. `utils/letters.ts` lays and paints them for everything Hive draws itself.
6. **The few exercises whose two moments are wrong** name them with `ends`, as for the pocket trainer.

## Consequences

- No native change, no dependency, no new table. Nothing is stored: the file is in the cache until the next one.
- All 191 exercises were made in both moments and checked with manifold3d: every part is closed, and all of them together are one piece. lib3mf reads the file without a warning.
- At 9 cm a bell's handle is under 2 mm thick, so 12 cm is the size at first. Arms and bells need supports, which the screen says.
- Not printed when this was written.
