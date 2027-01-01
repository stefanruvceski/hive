# ADR 0017 — Books: a murder mystery with the people at the table, its cases in Serbian

- **Date:** 2027-01-01
- **Status:** Accepted
- **Decided by:** the maintainer (the idea, photos from the phone, cases that come with Hive and new ones from Claude, and the language); details are the agent's
- **Follows:** [ADR 0016](0016-books-made-on-the-phone.md) (books made on the phone, the fog), [ADR 0006](0006-health-figure-and-services.md) (Claude with the user's own key)

## Context

An e-reader that goes from hand to hand is a good dossier: it shows one page, to one person, and nothing pops up on it. Four to six friends play themselves, each reads one secret, and then they find out who of them did it.

## Decision

1. **A case names nobody.** It has six roles, `{1}` is the murderer, and the roles are drawn by lot when the book is made. So whoever makes the book can play, and the same case has another murderer next time. Roles 5 and 6 are left out of smaller groups, so the first four must be enough to solve it.
2. **Everyone tells the truth about others, except the murderer.** What a witness saw is worth telling only together with what someone else saw, and telling it gives away a little of their own secret.
3. **The cases are in Serbian, and so is everything in the book.** This is the one exception to "all content is in English": they are for the people at the maintainer's table. Hive's own screens stay in English. Names stand only in the nominative, with a verb in the present tense, so a sentence is right for every name and for anyone, and Hive never has to ask who is a man or a woman.
4. **New cases come from Claude**, with the key from Health or through the Claude app and back by paste. It gets the wish and never a name or a photo. `caseProblem` refuses a case that can not be played. A new case is not kept: it is good for one evening, and its book stays on the shelf.
5. **`src/lib/claude.ts` is the one way to the Claude API** for every app; it was Health's coach client.
6. **The photos** are grey and small in the book, past the picture cache on the screen, and deleted when the screen is left. They stay in the book, on the shelf and on the reader, until it is deleted.

## Consequences

- No native change, no dependency, no new table.
- Nobody can be kept from looking ahead: a book has no locks. There is a page between two secrets for a button pressed once too often, and the contents give nothing away.
- A case is spent once the group has heard its clues.
- Whether a case from Claude is fair is up to Claude; only its form is checked.
