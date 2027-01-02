# Design tokens — Hive Home (iteration 3, approved 2026-10-31)

Values taken from the approved screens in [canvas/](canvas/). They are the input for the theme
issue (#4), which turns them into `src/constants/theme.ts`; until then this file is the source of truth.
Both themes are required (Settings → Appearance: System / Dark / Light).

## Color

| Token             | Dark                                                       | Light                                                   | Use                                                                                                             |
| ----------------- | ---------------------------------------------------------- | ------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------- |
| `background`      | `#0A0F1C`                                                  | `#EEF2F5`                                               | Screen base under the glow                                                                                      |
| `text`            | `#F8FAFC`                                                  | `#0F172A`                                               | Titles, primary text                                                                                            |
| `textSecondary`   | `#CBD5E1`                                                  | `#334155`                                               | Body text in cards                                                                                              |
| `textTertiary`    | `#A3AEC2`                                                  | `#475569`                                               | Date line, hints, values                                                                                        |
| `textQuaternary`  | `#A3AEC2`                                                  | `#475569`                                               | Section headers, group names, footnotes                                                                         |
| `glass`           | `rgba(17,26,46,0.52)` + border `rgba(255,255,255,0.09)`    | `rgba(255,255,255,0.62)` + border `rgba(15,23,42,0.07)` | Cards, sheets (blur 22, saturate 160%)                                                                          |
| `control`         | `rgba(255,255,255,0.08)` + border `rgba(255,255,255,0.16)` | `rgba(255,255,255,0.70)` + border `rgba(15,23,42,0.10)` | Round glass buttons, Dock                                                                                       |
| `separator`       | `rgba(255,255,255,0.08)`                                   | `rgba(15,23,42,0.08)`                                   | List row dividers                                                                                               |
| `accent`          | `#2DD4BF`                                                  | `#2DD4BF`                                               | Fills: primary buttons, badges                                                                                  |
| `accentStrong`    | `#2DD4BF`                                                  | `#0F766E`                                               | Teal that means something without text beside it: switch on, current page dot, selection ring, drop bar (≥ 3:1) |
| `ripple`          | `rgba(255,255,255,0.14)`                                   | `rgba(15,23,42,0.10)`                                   | Android's touch ripple on rows and chips                                                                        |
| `accentText`      | `#2DD4BF`                                                  | `#0D665F`                                               | Teal text and icons (light needs the darker shade for contrast)                                                 |
| `accentFill`      | `rgba(45,212,191,0.16)`                                    | `rgba(45,212,191,0.22)`                                 | Faint teal behind a Settings row icon                                                                           |
| `segmentTrack`    | `rgba(10,15,28,0.45)`                                      | `rgba(15,23,42,0.06)`                                   | Segmented control track                                                                                         |
| `segmentSelected` | `rgba(45,212,191,0.18)` + border `rgba(45,212,191,0.55)`   | `rgba(45,212,191,0.22)` + border `#0F766E`              | Chosen segment (text `accentText`; others `textSecondary`)                                                      |
| `switchOff`       | `#334155`                                                  | `rgba(15,23,42,0.18)`                                   | Switch track when off (on = `accentStrong`); knob `#FFFFFF`                                                     |
| `dock`            | `rgba(255,255,255,0.08)`                                   | `rgba(255,255,255,0.72)`                                | Dock capsule (blur 28)                                                                                          |
| `accentEdge`      | `rgba(45,212,191,0.4)`                                     | `rgba(45,212,191,0.4)`                                  | Dock border, Customize button border                                                                            |
| `divider`         | `rgba(255,255,255,0.16)`                                   | `rgba(15,23,42,0.12)`                                   | Divider between pinned apps and Customize in the Dock                                                           |
| `dashedSlot`      | `rgba(255,255,255,0.18)`                                   | `rgba(15,23,42,0.18)`                                   | Dashed empty app slot (empty Home; the last slot is `accent`)                                                   |
| `onAccent`        | `#042F2A`                                                  | `#042F2A`                                               | Text on a teal fill                                                                                             |
| `danger`          | `#F87171`                                                  | `#B91C1C`                                               | Delete group                                                                                                    |

**Group card and folder** ([canvas/Main.dc.html](canvas/Main.dc.html), [canvas/GroupSheet.dc.html](canvas/GroupSheet.dc.html)), as implemented in `theme.ts`:

| Token            | Dark                  | Light                    | Use                                               |
| ---------------- | --------------------- | ------------------------ | ------------------------------------------------- |
| `folderDim`      | `rgba(3,6,14,0.45)`   | `rgba(238,242,245,0.45)` | Over the blurred Home behind an open folder (iOS) |
| `folderDimSolid` | `rgba(10,15,28,0.92)` | `rgba(238,242,245,0.92)` | The same where Home can't be blurred (Android)    |
| `clear`          | `transparent`         | `transparent`            | The folder's modal screen, so Home shows through  |

Card: four apps or fewer → every tile (65) opens its app. More → the three most used stay big; the rest
shrink to 2×2 icons of 30 (radius 8, glyph 16, gap 5) in the fourth spot, which opens the folder. "Most
used" = opens in the last 30 days, each worth half as much a week later. Folder: the group name (title
style) above a glass panel (radius 38, padding 24 · 20) with a grid of four card icons per row, name under
each (12/15 medium, `textSecondary`, row gap 18); "Edit group" as a 44-high glass pill under it. A tap
on the dimmed Home closes it.

**Customize Home** ([canvas/Customize.dc.html](canvas/Customize.dc.html)), as implemented in `theme.ts`:

| Token          | Dark                     | Light                    | Use                                                            |
| -------------- | ------------------------ | ------------------------ | -------------------------------------------------------------- |
| `field`        | `rgba(10,15,28,0.45)`    | `rgba(255,255,255,0.85)` | Group name field                                               |
| `fieldBorder`  | `rgba(255,255,255,0.12)` | `rgba(15,23,42,0.10)`    | Group name field border, Hide button border                    |
| `iconMuted`    | `#94A3B8`                | `#475569`                | Up / down chevrons, Cancel ×                                   |
| `bar`          | `rgba(19,27,46,0.72)`    | `rgba(255,255,255,0.78)` | Action bar for the selected app (blur 28, border `accentEdge`) |
| `accentTarget` | `rgba(45,212,191,0.53)`  | `rgba(45,212,191,0.53)`  | Border of a group that offers "Move <app> here"                |

The Dock section's border is `accentEdge`; other groups use `glassBorder`. The selected app has a
3 px `accentStrong` ring 2 px outside its tile; a pinned app carries a 22 pt `accent` badge with an
`onAccent` pin (12), 6 pt over its top-end corner; hidden apps are drawn at 55 % opacity. Action
bar shadow: `c.barShadow` in [canvas/Customize.dc.html](canvas/Customize.dc.html). Sizes: sections
14 apart, padding 13 · 13 · 16, gap 13; name field radius 14, padding 14, text 16 semibold; Move
here radius 16; New group 54 high, radius 27; action bar 16 from the sides and 28 from the bottom,
radius 32, padding 8 · 8 · 8 · 18, gap 8, buttons 42 high (radius 21, padding 16, text 14). Touch
targets: the group row's up / down / delete and the name field are 48 (the design draws 40 × 42),
Move here at least 48 (#31).

**Customize drag and drop** (#48; proposed here, not yet in the canvas — the maintainer approved
this look at plan review): a long press of 350 ms lifts an app tile or a group header. The lifted
copy follows the finger at scale 1.06 and 92 % opacity; the place it came from stays at 35 %
opacity. The drop place is shown by a 3 pt `accentStrong` bar between two apps (or before / after a
group), or an `accentStrong` outline on the Dock slot / Hidden section; a full Dock outlines its slots in
`danger` with "Dock full" above them. Within 80 pt of the top or bottom edge the page scrolls 12 pt
per frame. A group is lifted by a 48 pt grip (three lines, `textSecondary`, 18) at the start of its header, since the name field takes touches; the grip is hidden from screen readers, whose way is the up / down buttons. A drop outside any place settles back in 150 ms. Reduce Motion: no lift scale, instant
settle.

**Today** ([canvas/Main.dc.html](canvas/Main.dc.html), [canvas/LargeText.dc.html](canvas/LargeText.dc.html)), as implemented in `theme.ts` (#33):

| Token    | Dark                     | Light                | Use                                   |
| -------- | ------------------------ | -------------------- | ------------------------------------- |
| `dotOff` | `rgba(255,255,255,0.25)` | `rgba(15,23,42,0.2)` | Page dot that is not the current page |

**Habits year heatmap** (#15; proposed here, not yet in the canvas): one 14 pt cell per day, radius 3, 3 apart. A day with no completions uses `segmentTrack`; otherwise the share of habits done picks a step.

| Token        | Dark                    | Light                   | Use                                  |
| ------------ | ----------------------- | ----------------------- | ------------------------------------ |
| `heat1`      | `rgba(45,212,191,0.28)` | `rgba(45,212,191,0.30)` | Up to a quarter of the habits done   |
| `heat2`      | `rgba(45,212,191,0.50)` | `rgba(45,212,191,0.55)` | Up to half                           |
| `heat3`      | `rgba(45,212,191,0.75)` | `rgba(20,184,166,0.80)` | Up to three quarters                 |
| `heat4`      | `#2DD4BF`               | `#0F766E`               | More than three quarters, up to all  |
| `photoPaper` | `#FFFFFF`               | `#FFFFFF`               | Paper under a print preview (Prints) |
| `keyBlack`   | `#0B0B0F`               | `#0B0B0F`               | Ključ (Books): team Crni             |
| `keyWhite`   | `#FFFFFF`               | `#FFFFFF`               | Ključ: team Beli                     |
| `keyNeutral` | `#B9A47E`               | `#B9A47E`               | Ključ: a photo that is nobody's      |
| `keyLoses`   | `#B91C1C`               | `#B91C1C`               | Ključ: the photo that loses (X)      |

Section: the heading 4 in from the first widget, then the widget strip and the dots, 10 apart. The strip
starts where the group grid starts (20 on a 390 pt phone, more on wider screens, so Today and the cards
line up; #33 review). Widgets are square cards (169, padding 13, radius 30) 12 apart, with an 8 pt
spacer after the last; they grow taller when their text needs it, and the widgets beside one grow
with it.

Every widget has the same two parts ([today-widgets.html](today-widgets.html), approved 2026-12-27 on
that mockup; not in the canvas): a header row at the top and a text block that rests on the bottom
edge, at least 12 apart. Header: app glyph 14 and app name 13 semibold, both in the app tint, 6 apart;
at the end a progress ring (16, stroke 3, round caps; track = tint at `2E` alpha, the same in both
themes) and its count (12/16 semibold, tabular, `textSecondary`), 6 apart. Text block, top to bottom:

- a caption saying what the value is (`eyebrow`: 11/14 semibold, uppercase, spacing 0.5, `textTertiary`);
- 2 under it the headline: words (`widgetTitle`: 17/21 bold, spacing −0.2) or, for a number or a time, a
  figure (`figure`: 26/30 bold, tabular, spacing −0.4) with its unit beside it on the baseline (12
  semibold, `textTertiary`, 4 apart; it wraps under the number when the two don't fit);
- 4 under it one quiet line (`detail`: 12/16, `textSecondary`). It breaks between its facts (after
  ", " or " · "), never inside a short one.

Habits lists what is still to do today under the caption "Up next", by part of the day: rows 6 apart,
each an emoji (11) on a square in the app tint (18, radius 6, tint at `24` alpha dark / `1F` light)
and 7 beside it the name (`item`: 13/18 medium, `text`); three at most, else two and "+N more"
(`detail`, `textTertiary`); "All done today" (`widgetTitle`) when none are left. Nothing is truncated
at any text size. Dots:
one per scroll position (none when everything fits), 6 high, radius 3, 6 wide or 16 wide in `accentStrong`
for the current page, each in a 28 × 20 button 2 apart, with 14 extra touch area above and below
(28 × 48, #33). Swiping snaps per card. At text sizes from 1.3× (iOS accessibility sizes, Android
Largest) widgets are as wide as the group grid, one per page.

**Scrims** (Home): content fades under the fixed header (`scrimTop`, header height + 10) and under the
Dock (`scrimBottom`, 150 high). Exact gradients: `c.scrimTop` / `c.scrimBottom` in
[canvas/Main.dc.html](canvas/Main.dc.html). The Dock's shadow: `c.dockShadow` there.

**Wallpaper glow** (fixed, does not scroll): five soft radial glows over `background` — teal top-left,
amber right at ~22 %, teal left at ~52 %, violet right at ~74 %, teal bottom. Dark uses deep, saturated
glows (alpha 0.45–0.75); light uses pale ones (alpha 0.16–0.32). Exact gradients: `c.wallpaper` in
[canvas/Main.dc.html](canvas/Main.dc.html).

### App tints (icon glyph and border)

| App     | Dark      | Light     |
| ------- | --------- | --------- |
| Health  | `#FB7185` | `#E11D48` |
| Habits  | `#FBBF24` | `#B45309` |
| Money   | `#34D399` | `#047857` |
| Wallet  | `#60A5FA` | `#2563EB` |
| Invest  | `#7DD3FC` | `#0369A1` |
| Picco   | `#FDBA74` | `#C2410C` |
| Drawify | `#C4B5FD` | `#6D28D9` |
| Music   | `#F9A8D4` | `#BE185D` |
| Split   | `#818CF8` | `#4338CA` |
| Feeder  | `#BEF264` | `#4D7C0F` |
| Prints  | `#E879F9` | `#A21CAF` |

**Habit colors** (#14 follow-up; proposed here, not yet in the canvas): in the Month grid and the Year habit picker each habit has its own color. The user picks one of 14 on the Add / Edit habit form (a row of 44 pt round swatches, wrapping; the chosen one has a 3 pt ring in `text` and a check; an "Auto" swatch first means none stored). A habit with none stored takes one of the first eight by its id. An open Month day is a 2 pt outline in the color, a done day is filled with it and the check uses `background`; future days fade to 35 %. Stored by `key` (`HabitColors` in `theme.ts`); never rename a key.

| Key       | Dark      | Light     |
| --------- | --------- | --------- |
| `teal`    | `#2DD4BF` | `#0F766E` |
| `blue`    | `#60A5FA` | `#2563EB` |
| `amber`   | `#FBBF24` | `#B45309` |
| `rose`    | `#FB7185` | `#E11D48` |
| `violet`  | `#C4B5FD` | `#6D28D9` |
| `sky`     | `#38BDF8` | `#0369A1` |
| `orange`  | `#FB923C` | `#C2410C` |
| `green`   | `#4ADE80` | `#15803D` |
| `pink`    | `#F9A8D4` | `#BE185D` |
| `lime`    | `#BEF264` | `#4D7C0F` |
| `indigo`  | `#818CF8` | `#4338CA` |
| `red`     | `#F87171` | `#B91C1C` |
| `cyan`    | `#22D3EE` | `#0E7490` |
| `fuchsia` | `#E879F9` | `#A21CAF` |

**Health's sleep stages** (`SleepColors`), checked for color blindness on the card of each theme, and each
drawn in its own lane so color is never the only sign:

| Stage | Dark      | Light     |
| ----- | --------- | --------- |
| Awake | `#E8743B` | `#D9480F` |
| REM   | `#D06ACB` | `#C2339B` |
| Light | `#2F9BD6` | `#0284C7` |
| Deep  | `#4F5FE0` | `#4338CA` |

The 3D figure has one set of colors for both themes (`FigureColors`), like a photograph.

The bomb game in Books has one set for both themes too (`BombColors`), like a board game: the toy's ink
and keys, its spark, and six wire colors that are told apart by name at the table.

Icon tiles are tinted, not filled: dark = navy gradient `#1D2A47 → #111A2E`, light = white gradient
`#FFFFFF → #F1F5F9`; the glyph and a 1 px border (tint at ~27 % alpha) carry the app color. No app may
use the accent teal as its tint (it would read as "selected").

## Size and spacing

| Token                   | Value                                                                      | Notes                                                                               |
| ----------------------- | -------------------------------------------------------------------------- | ----------------------------------------------------------------------------------- |
| Screen margin           | 20                                                                         | Left and right, everywhere                                                          |
| Square card             | 169 × 169                                                                  | Today widgets and group cards share it                                              |
| Card padding = icon gap | 13                                                                         | 13 · 65 · 13 · 65 · 13 = 169                                                        |
| App icon (in cards)     | 65, radius 17                                                              | Glyph 30                                                                            |
| App icon (Dock)         | 52, radius 14                                                              | Glyph 26                                                                            |
| Card radius             | 30                                                                         | Sheets 38, list groups in Settings 26                                               |
| Grid gap                | 12 across, 14 down                                                         | Group name sits 6 below its card                                                    |
| Dock                    | Glass capsule, radius 34, 28 above the bottom                              | Max 4 pinned + Customize button (52)                                                |
| Dock padding            | 10 · 10 · 10 · 14 (start), gap 12                                          | Divider 1 × 32                                                                      |
| Gaps (`Layout`)         | `sectionGap` 16 between blocks, `labelGap` 8 between a label and its block | The one place for spacing (#85): the shell's own gaps are written relative to these |
| Narrow phones           | Home margin 12 under 374 wide, Dock scaled to fit                          | Two cards per row down to 320                                                       |
| Touch targets           | ≥ 44                                                                       | Buttons, dots (28 × 20 hit area)                                                    |
| Settings row            | ≥ 54 high, 16 side padding, 12 gap                                         | Icon tile 30, radius 8, glyph 16                                                    |
| Segmented control       | Segments 38 high, radius 19; track padding 3                               | Track radius 22, 12 inside its card                                                 |
| Switch                  | 51 × 31, padding 2, knob 27                                                | Knob shadow `0 2px 6px rgba(0,0,0,.3)`                                              |

## Type (SF Pro on iOS, Roboto on Android — system font, no custom font)

| Style                        | Default                       | Largest accessibility size |
| ---------------------------- | ----------------------------- | -------------------------- |
| Date line                    | 13 semibold, uppercase        | 17                         |
| Screen title                 | 30 bold, one line             | 40 bold, may wrap          |
| Section title ("Today")      | 17 semibold                   | 24                         |
| Headline in a card           | 20 bold                       | 28                         |
| Today widget title           | 17 bold                       | follows Dynamic Type       |
| Today widget caption         | 11 semibold, uppercase        | follows Dynamic Type       |
| Today widget detail line     | 12 / 16, `textSecondary`      | follows Dynamic Type       |
| Widget big number            | 26 bold                       | 38                         |
| Body / labels                | 13                            | 18–19                      |
| Group name under a card      | 11 medium, `textQuaternary`   | 17                         |
| List rows (Settings, sheets) | 17                            | follows Dynamic Type       |
| Settings group header        | 15 semibold, `textQuaternary` | follows Dynamic Type       |
| Settings footnote            | 13 / 18, `textQuaternary`     | follows Dynamic Type       |
| Segment label                | 15, chosen 15 semibold        | follows Dynamic Type       |
| Hash / id value (About)      | 15 monospace                  | follows Dynamic Type       |

At the largest sizes Today widgets become full width (one per page); group cards stay square because
they hold no text.
