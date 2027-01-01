# ADR 0019 — Books: a photo booth, with the reader under the phone's camera, its prompts in Serbian

- **Date:** 2027-01-01
- **Status:** Accepted
- **Decided by:** the maintainer (more ideas, built without checkpoints on the way, and the reader on the back of the phone); the idea, the language and the details are the agent's
- **Follows:** [ADR 0016](0016-books-made-on-the-phone.md) (books made on the phone), [ADR 0017](0017-books-murder-mystery.md) (a book in Serbian), [ADR 0009](0009-prints-one-sheet-one-shader.md) (photos on one sheet)

## Context

The Picco holds by magnets to the back of the phone, just under the camera. Whoever is photographed looks at it, so it can tell them what to do. The one who shoots does not see it: they press the page button and use the phone's own camera app.

## Decision

1. **A book of stage directions, one page a photo.** A cover, then rounds of four shots and a page to breathe, then an end. Hive does not take the photos and does not know when one was taken; the page button is the only control.
2. **Every page is a picture drawn in JavaScript** (`domain/booth.ts`, with `utils/letters.ts`), 480 by 640 like the other made books, all in one chapter. The words are as large as fit: every way to break a prompt between its words is measured and the largest capitals win.
3. **A shot page has an arrow up, the prompt, and four dots.** The arrow is there because the lens is above the reader; the filled dot is the shot. The page between rounds is white on black, so nobody takes it for a shot.
4. **The prompts are in Serbian, and so is everything in the book.** This extends the exception of ADR 0017: they are for the people at the maintainer's table, age 8 to 80. Hive's own screens stay in English. They speak to the group, need nothing but the table, and say nothing of how anyone looks.
5. **Short words are the rule of the content.** A capital is almost as wide as it is high, so at 90 points a line holds five letters. A test holds every prompt to one to five words and capitals of at least 64 points; most are over 80.
6. **Three silly kinds and a serious fourth.** A pose for everyone, "point at the one who …", and a face; a round has two or three of the kinds, and its fourth shot is one to keep. The prompts are drawn by lot without repeats, so two books differ.
7. **Printing is Prints' work.** The four photos of a round are shared to Hive, where Prints has layouts for four. Books only says so.

## Consequences

- No native change, no dependency, no new table.
- A book of ten rounds is 52 pictures, drawn one by one with progress and Cancel.
- The one who shoots counts the pages blind: five presses a round. A press too many shows the next prompt early, and nothing can tell them.
- Whether the Picco gives such a page its whole screen, and how the words read from two metres, was not tried when this was written.
