# ADR 0014 — Prints: the user says how a print ended

- **Date:** 2026-12-29
- **Status:** Accepted
- **Decided by:** the maintainer (every print can be corrected, the nine reasons, "Check the printer" stays when nobody knows); details marked "agent" were decided while building
- **Amends:** [ADR 0008](0008-prints-local-printer.md), point 4, and [ADR 0013](0013-prints-history-keeps-pictures.md), point 6

## Context

Three prints came out fine, but the list said "Printing" for one and "Check the printer" for two. Only "Check the printer" could be settled, with no reason. The row always blamed a lost connection, though there were five other ways to get there, and Hive did not store which one it was. A print could also stay on "Printing" for ever: most refusals of the printer were ignored.

## Decision

1. **The user can say how any print ended**, Printed or Failed with one of nine reasons, and undo it. Hive never changes that answer. Only a print whose photo is still going out has to wait (agent).
2. **Before Hive gives up on a print, it looks for it in the printer's own list** (IPP Get-Jobs), by the name it gave the job. A CP1500 lists this operation as supported ([OpenPrinting/cups-filters#492](https://github.com/OpenPrinting/cups-filters/issues/492)).
3. **When the printer does not know the print either, it is "Check the printer"**, also when the printer is ready and has no problem. Hive does not claim that something was printed.
4. **Why Hive did not know is stored** (`doubt`), and so is what it had said before the user corrected it (`hive_said`) (agent).
5. **"Printing" ends** (agent): when the printer is ready again after longer than any such print takes, or when it was out of reach for 45 minutes.
6. **Print problems counts** why prints failed and why Hive did not know. Archived prints count, deleted ones do not.

## Consequences

- A print is still never sent twice by itself.
- While Hive looks for a print, the list says "Asking the printer".
- Get-Jobs was not tried on the maintainer's printer before this shipped. If that printer refuses it, Hive falls back to asking the user, as before.
- Prints from before this have no stored cause; they are counted as "Not recorded".
- The reasons are stored by value in `prints_jobs.problem`, beside the printer's own: never rename one.
