# ADR 0009 — Prints: a sheet is data, and one shader draws it

- **Date:** 2026-12-27
- **Status:** Accepted
- **Decided by:** the maintainer (what the editor can do, one PR, free placement); details marked "agent" were decided while building
- **Amends:** [ADR 0008](0008-prints-local-printer.md), point 6 (the frame on screen)

## Context

Prints could crop one photo. It should also edit photos and put several on one sheet: templates, repeats, ID photos, free placement. The screen has to show what comes out of the printer.

## Decision

1. **A sheet is plain data** (`domain/sheet.ts`). Every edit makes a new one, so undo is the one before. `domain/arrange.ts` alone knows where things go, for the screen, the finger and the printer.
2. **One shader draws it everywhere** (agent): on screen in a `GLView`, and off screen at 300 dpi for the printer or a shared picture. Lengths are pixels of the page, so a small preview is the same picture. `expo-gl` was in the app already, so this needs no store release.
3. **The caption is the exception** (agent): OpenGL has no text, so `react-native-svg` draws it over the sheet, and the same drawing is saved as a picture and laid over the print.
4. **ID photos are measured in millimetres on the paper**, which are not 300 dpi: a borderless print is enlarged. As many as fit are placed, standing or lying, with lines to cut along.
5. **Photos and unfinished sheets are still not stored.** The copies live in the cache while the editor is open; the history only keeps how many photos were on a sheet. (Changed by [ADR 0013](0013-prints-history-keeps-pictures.md): it keeps the printed sheet for 30 days.)

## Consequences

- A new effect goes into the shader once. Check it in a browser first: `sheet-painter.ts` takes any WebGL 2 context, and a page drawn at its own size must equal its source in every pixel.
- Jest checks what OpenGL is told, not how it looks; colors are judged on paper.
- Several photos are read at 2400 pixels on the longest side instead of 4096, so nine fit in the memory.
- How exact an ID photo is depends on the measured enlargement (about half a percent).
