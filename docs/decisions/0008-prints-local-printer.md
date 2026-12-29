# ADR 0008 — Prints: straight to the printer, through a small native module

- **Date:** 2026-12-27
- **Status:** Accepted
- **Decided by:** the maintainer (the module, Android first, the native code, the three papers); details marked "agent" were decided while building

## Context

A Canon SELPHY CP1500 should print photos from Hive instead of from Canon's app. The printer speaks a standard, IPP: a JPEG over HTTP on port 631. It has no https a phone would trust, and Hive's release builds refuse plain http. That rule should stay.

## Decision

1. **A local Expo module, `modules/local-printer`, is the only way to a printer.** It finds printers (mDNS) and passes one request on, over a socket of its own. The app's network rules do not change: no `usesCleartextTraffic`, no exception list.
2. **It connects to private IPv4 addresses only, never to names** (agent), with time and size limits, and speaks only to `/ipp/print`. It uses the Wi-Fi even when that has no internet.
3. **IPP is plain TypeScript** (`src/lib/ipp`), so it is tested without a phone, against the bytes a real CP1500 sent. The native part knows nothing about printing.
4. **A print is never sent twice by itself.** When the connection is lost after the photo went out, the print is stored as "Check the printer" and only the user can tell. (Changed by [ADR 0014](0014-prints-the-user-says-how-it-ended.md): Hive first looks for it in the printer's own list.) Everything that can be refused (a jam, other paper) is asked before a sheet is used.
5. **Photos are not stored.** History keeps the date, paper, copies, edge and result. (Changed by [ADR 0013](0013-prints-history-keeps-pictures.md): the printed sheet stays for 30 days.)
6. **The frame on screen shows what stays on the paper** (agent). A borderless print is enlarged by the printer: a postcard loses about 3.5 mm left and right and 4.5 mm at the top and bottom, measured on one print. An L loses about half a millimetre more on each side, measured on one print (2026-12-28). Card uses the postcard's numbers until someone tries it, and the app says so. A photo at the paper's edge goes 1.5 mm past it, not to the end of the page, so only that is lost (the maintainer, 2026-12-28).
7. **Android first.** On iOS the module is missing and Prints says so.

## Consequences

- A native change: the next merge to `main` builds for the stores. New library: `expo-image-manipulator`. No new permission prompt while Hive targets Android SDK 36; from 37 the app must ask for `ACCESS_LOCAL_NETWORK` or use the system's printer picker.
- What goes over the Wi-Fi to the printer is not encrypted, as with any printer app: someone on the same network could read the photo.
- The printer counts its jobs from 1 again after it is switched off, so a job is recognised by the name Hive gave it.
- A failed job only says "aborted by system"; the reason is read from the printer's state.
- How much ribbon is left is not known: the printer does not tell.
