# Design reference

The approved look of Hive's screens. Implement from here; don't invent screen designs.

- **Working version:** the Claude Design canvas
  https://claude.ai/artifact/74nihVmJwrptag9mPcnK7P (private, owner @stefanruvceski). This is where the
  design is changed.
- **Approved version:** this folder. It changes only through a PR, like code.

| Path                                     | What                                                         |
| ---------------------------------------- | ------------------------------------------------------------ |
| [tokens.md](tokens.md)                   | Colors (dark and light), sizes, spacing, type scale          |
| [canvas/canvas.json](canvas/canvas.json) | Canvas index: every screen, its size and place on the canvas |
| `canvas/<Screen>.dc.html`                | Each screen's source, byte-identical to the canvas           |
| [today-widgets.html](today-widgets.html) | Today widgets: every app, both themes, long and short text   |

## Logo

![The four logos: a comb of seven cells, a hexagon with an H, a beehive, the comb of hive-poc](logos.svg)

The first one, a comb of seven cells with one in the accent teal, is Hive's logo until another is chosen
in Settings → Logo (approved 2026-12-28). In this order: Comb, Letter H, Beehive, and Original, the comb of
[hive-poc](https://github.com/stefanruvceski/hive-poc). All of them are honey on navy with a honey glow.

Their one source is [assets/logo.json](../../assets/logo.json). The app draws them with `HiveLogo`
(`HiveMark` inside another `Svg`) and asks `useLogo()` which one. `pnpm logo:render` makes the app icon,
the splash, the notification icon and the pictures in this folder; `plugins/with-android-app-icons.js`
makes the other icons and their pictures for the launch during the build ([ADR 0011](../decisions/0011-choose-the-logo.md)). Never edit
those pictures by hand.

- A logo stands beside the name: the first-run card on Home, Settings → About, Health's share picture.
- On a light background it stays on its navy tile; the pale parts are lost without it.
- One color (Android's themed icon, notifications): the drawing alone, white.
- The choice in Settings: four tiles of 48 in a row (two in a row from 1.5× text), a 3 pt `accentStrong`
  ring 3 pt around the chosen one, the name under each. It has no canvas.

## Screens (iteration 3, approved 2026-10-31)

Each screen exists in dark (`<Screen>.dc.html`) and light (`<Screen>Light.dc.html`, the same screen with
`theme="light"`).

| Screen            | File                                        | Shows                                                                                     |
| ----------------- | ------------------------------------------- | ----------------------------------------------------------------------------------------- |
| Home              | [Main](canvas/Main.dc.html)                 | Fixed header, Today widgets (swipe sideways), group cards (App Library style), Dock       |
| Home, scrolled    | [HomeScrolled](canvas/HomeScrolled.dc.html) | Today and groups sliding under the fixed header and under the Dock                        |
| Group opened      | [GroupSheet](canvas/GroupSheet.dc.html)     | Folder over a blurred Home: every app in the group, icons with names (App Library style)  |
| Customize Home    | [Customize](canvas/Customize.dc.html)       | Dock slots, groups (rename, reorder, delete empty), move / pin / hide an app, hidden apps |
| Everything hidden | [Empty](canvas/Empty.dc.html)               | Empty state with "Customize Home"                                                         |
| Settings          | [Settings](canvas/Settings.dc.html)         | Home, Appearance (System / Dark / Light), Date format, Backup, About                      |
| Largest text size | [LargeText](canvas/LargeText.dc.html)       | Full-width Today widgets, wrapping title                                                  |

Placeholders in the screens are not product copy: `[AMOUNT]`, `[DESCRIPTION]`, `[VERSION]`,
`[Future group n]` (used only to make the prototype scroll).

## Decisions captured in this design

- Home = **Today** (glanceable summaries from modules) above **groups** of apps; pinned apps live in
  the **Dock** (max 4) and are not repeated in their group on Home.
- Groups are user-editable (rename, reorder, add, delete when empty); apps can be moved, pinned, hidden.
- Group cards are 2×2 squares without text inside; the group name is small, under the card. Up to four apps:
  each tile opens its app. More: the three most used stay big, the rest shrink into the fourth spot, which
  opens the group as a folder (decided in #30).
- Liquid Glass only on floating controls (header buttons, Dock, action bars); content sits on frosted
  cards over a fixed wallpaper glow.
- Scrolling: the header stays put; content slides under it and under the Dock with a soft fade.
- Your week (`/week`) opens from a text button beside the Today heading on Home. It has no canvas either: it reuses `Group`, `GlassButton` and the module screen frame.
- Search (`/search`, across all apps) opens from a second header button on Home, left of Settings. It has no
  canvas yet: it uses the module frame, a glass field and one glass group per app.
- **Health** (approved 2026-12-22 on its own sample page, https://claude.ai/artifact/6SRoBXFZGocewSmzx8QGF3,
  private): four tabs in a glass bar at the bottom (Week, Train, Trends, Body) under a large title; content on
  glass cards with radius 26; a 3D figure on today's card, in the workout and on every exercise, main muscles
  red and helping ones orange; a workout shows one exercise at a time with big − / + boxes and a round check.
  Sizes are in `Layout.health`, chart colors in `SleepColors` (`src/constants/theme.ts`).
- **Today widgets** (approved 2026-12-27 on [today-widgets.html](today-widgets.html); the canvas still
  shows the first look): one anatomy for every app. A header row (app glyph and name in its tint, a
  small progress ring and count at the end) and a text block resting on the bottom edge: a caption in
  small capitals, a headline in words or a big figure with its unit, one quiet line. Habits lists what
  is still to do, each emoji on a small tinted square. Text is never cut: a widget grows, and the ones
  beside it with it. Sizes are in [tokens.md](tokens.md) and `Layout.today`.
- **Feeder** has no canvas yet (decided 2026-12-27: the standard module look now, a design later). It reuses
  the module frame, `Group`, `GlassSurface` rows, `SwipeRow` and `BottomSheet`; its color is lime.
- **Books** has no canvas yet (decided 2026-12-31: the standard module look now, a design later). It reuses
  the module frame, `Group`, `GlassSurface` rows, `Chips` and `BottomSheet`; its color is orange. Covers are
  2:3 (48×72 in a row, 132×198 on the book's page), wallpapers 3:5 like the reader's screen, two in a row.
  Pages made for the reader (Ghost photo 270×360, Health's Pocket trainer and Figurine 225×300) lie on `photoPaper`, 3:4. The photos of
  people in the Murder mystery have the size of a small cover. Ključ's board is the 20 photos of a game, 4 by 5 and
  as large as the screen, under a bar 12 thick; an open photo is covered by `keyBlack`, `keyWhite`,
  `keyNeutral` or `keyLoses` with the word for it.
- Accent teal `#2DD4BF`; light theme uses `#0F766E` for teal text.

## Rules for agents

1. Implement from **this folder**, never from the canvas. If the canvas differs from the repo, ask the
   user whether the difference is wanted; don't implement it unasked.
2. A PR that changes a screen's look updates its files here in the same PR (pull the canvas at
   handoff) and says so in the PR description.
3. To read a screen: open its `.dc.html` — inline styles carry exact sizes and colors; the
   `renderVals()` script at the bottom holds the theme tokens (`c`), app tints and the type scale (`s`).
4. To work on the design visually (Claude agents only): open the canvas link above. If it is not
   available, create a new Claude Design canvas and publish every file in `canvas/` to it as
   `project/<file name>` (`canvas.json` as `project/canvas.json`) — it renders the same screens.
5. Other agents can read the files but not render them; they implement from `tokens.md` and the
   inline styles.
