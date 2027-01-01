# ADR 0020 — Books: the cover of a book on the reader's lock screen

- **Date:** 2027-01-01
- **Status:** Accepted
- **Decided by:** the maintainer (chose the idea from a list and asked for it to be built); the details are the agent's
- **Follows:** [ADR 0015](0015-books-shelf-and-picco.md) (wallpapers in the reader's own format), [ADR 0019](0019-books-photo-booth.md) (the reader on the back of the phone)

## Context

A paper book tells everyone what its owner reads; an e-reader does not. The Picco will sit on the back of the phone, where others see its lock screen.

## Decision

1. **A picture for the lock screen from any book on the shelf**: its own cover, with the title and the author on a black band under it, or a cover Hive draws.
2. **The book's own cover is read from the book again**, because the small copy on the shelf is half as wide as the screen.
3. **Hive draws a cover for a book without one**, and for anyone who likes it better: a pattern of black and white that comes from the title, so the same book always begins with the same one, and a tap shows the next. Titles in Cyrillic are written in Latin letters: `utils/letters.ts` has no others.
4. **Only black and white** (`domain/jacket.ts`): the reader's wallpapers hold nothing else, so the preview is what stands on the reader.
5. **It is a picture on the shelf like any other**, and is sent the same way. The same cover made twice is one picture.

## Consequences

- No native change, no dependency, no new table.
- The picture does not follow what is being read: the user sends a new one and chooses it on the reader. The reader has no way to be told.
- Sending a picture to a real Picco was not tried when this was written.
