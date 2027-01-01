# ADR 0021 — Books: Ključ, a word game on the owner's photos, its key in a book on the reader

- **Date:** 2027-01-01
- **Status:** Accepted
- **Decided by:** the maintainer (chose this idea from a list and asked for it to be built); the details are the agent's
- **Follows:** [ADR 0016](0016-books-made-on-the-phone.md) (books made on the phone), [ADR 0017](0017-books-murder-mystery.md) and [ADR 0019](0019-books-photo-booth.md) (books in Serbian), [ADR 0015](0015-books-shelf-and-picco.md) (files Hive keeps)

## Context

A word game for two teams needs a board everyone sees and a key only the two captains see. The phone on the table is the board: 20 of the owner's photos. Whoever touches the phone must not be able to find the key on it, so the key is on the other device: the Picco, in the captains' hands.

## Decision

1. **The number of a page is all the two devices share.** The book has a key on every page, and the phone works out the same key from the number typed (`keyOf`, with a small generator of its own, so every phone and every version gives the same). Nothing is sent between them, and one book is good for every game.
2. **200 keys: 150 for two teams, 50 for a table that plays together.** Odd numbers: Crni start. A team key has 8 photos for the team that starts, 7 for the other, 4 of nobody and 1 X; a key for two or three has 9, 8 of nobody and 3 X, found in 7 clues. A test pins two keys, because a change to the lot would make every book on a reader wrong.
3. **A key is shapes, never greys.** Solid is Crni, a frame is Beli, a dot is nobody's, a cross loses; each reads the same upside down, since captains sit opposite. A thick bar marks the edge that lies at the top of the phone, and the phone's board has the same bar. Every key page says so in one line, with a legend.
4. **The pages are cheap.** What is the same on every key is drawn once, the digits and the cross are stamped, and a page is packed fast. 202 pages took about 2 seconds under Jest on a desktop, 0.4 of them drawing; a phone was not timed. The chapters are 25 keys each and stand in the table of contents, so a far key is a jump away.
5. **The words in the book are in Serbian**, which extends the exception of ADR 0017 and 0019 to it: the rules and the key pages are read aloud at the maintainer's table. Hive's own screens stay in English; the teams keep their names, Crni and Beli, with a translation where they are introduced.
6. **The photos are a pool kept between games**, as small copies (600 px, JPEG) in `kept/books-key`: beside the shelf's folder and not in it, because the shelf sweeps files it has no row for. Like the shelf they are in no backup, "Delete all data" takes them, and they never leave the phone. The pool holds at most 200. No table: the folder is the list.
7. **Opening a photo takes two deliberate steps.** A tap shows it large; a button there opens it, and ignores a tap in its first half second, which is the same tap twice. A hold was not chosen: people rest a finger on the photo they talk about. A game lives in memory only; Back asks first and leads to the start screen.
8. **The phone does not count the captain's number.** The team ends its turn itself, after at least one photo; a wrong photo ends it for them.

## Consequences

- No native change, no dependency, no new table. Four colors for the game in the theme, the same in light and dark.
- The phone never shows a key before a game ends. Whoever wants to cheat has to play the key through alone first, or look at the reader.
- A captain who opens the wrong page, or types a wrong number, plays another key; the start screen repeats the number and who starts, which the page says too.
- How the pages read on the Picco's paper, and how long the book takes on a phone, were not tried when this was written.
