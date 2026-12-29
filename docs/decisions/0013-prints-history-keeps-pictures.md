# ADR 0013 — Prints: the history keeps a picture for 30 days

- **Date:** 2026-12-28
- **Status:** Accepted
- **Decided by:** the maintainer (pictures on the phone, for 30 days; see, repeat, archive and delete a print); details marked "agent" were decided while building
- **Amends:** [ADR 0008](0008-prints-local-printer.md), point 5, and [ADR 0009](0009-prints-one-sheet-one-shader.md), point 5 (photos are not stored)

## Context

The list of prints only said when something was printed and on which paper. It grew, and nothing could be done with it. To see what was printed, or to print it again, Hive has to keep it.

## Decision

1. **Every print keeps its sheet for 30 days, as files beside the database.** One is the page exactly as the printer got it, so printing again needs no photos and gives the same result. The other is what stayed on the paper, to look at and to share (agent).
2. **The original photos are still not kept.** A sheet can be printed again, not edited again.
3. **After 30 days the picture goes, the row stays.** It goes when Hive starts, whether or not Prints is opened.
4. **Archive and delete have Undo instead of a question** (agent). The picture of a deleted print goes a minute later, when Undo is no longer on screen, or at the next start.
5. **A print that is still going cannot be put away** (agent): it is followed, and stopped, in the list.
6. **For "Check the printer" the user says how it ended** (agent). Only they can tell (ADR 0008, point 4). (Changed by [ADR 0014](0014-prints-the-user-says-how-it-ended.md): they can say it about every print.)
7. **Files that apps keep live in one folder, `src/lib/kept-files.ts`** (agent), so "Delete all data" takes them without knowing the apps.

## Consequences

- Prints made before this have no picture and cannot be repeated.
- Pictures are not in the backup, which is text. After a restore on another phone the rows are there without pictures.
- A sheet needs the paper it was made for: its page has that size.
- When the phone has no room for the picture, the photo is still printed.
- "Took" is shown only when it can be true: Hive may hear of the end much later, when it was closed.
