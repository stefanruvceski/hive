# The 3D figure

The exercises in Health are shown by one 3D person. Nothing here runs in the app or in CI; these are
the tools that made the files in `assets/figure/` and `assets/exercises/`.

| Step               | Command                                | Result                                                              |
| ------------------ | -------------------------------------- | ------------------------------------------------------------------- |
| Elbows and balance | `pnpm figure:bake`                     | `src/modules/health/exercises/moves.json`, `catalog.json`           |
| List pictures      | `pnpm figure:thumbs`                   | `assets/exercises/*.webp`, `src/modules/health/exercises/thumbs.ts` |
| The body (rarely)  | the Python files in `body/`, see below | `assets/figure/*`                                                   |

## Adding an exercise

1. Add it to a file in `src/modules/health/exercises/`. Say only where the hips, trunk, feet and hands
   are at a few moments (`poses.ts` has the common ones). Elbows, shoulder blades, forearm rotation and
   balance are worked out by `src/modules/health/figure/rig.ts`.
2. `pnpm figure:bake` prints every joint that would leave the range of a healthy person, and where a
   bell or a forearm goes into the body. Fix the positions, never the limits.
3. `pnpm figure:thumbs <id>`, look at the picture, then run it without an id to refresh `thumbs.ts`.
4. `pnpm test src/modules/health/exercises` checks all of it again.

The figure moves like a trained person, braced, and not like a doll. Only what the exercise moves
should move: the balance never sways a body that stands still, and an arm with `at.reach(…, 0.98)` or
more (0.93 under a weight) stays locked from key to key. Keep the head close to the line of the back.

A few things the keys can say that are easy to miss (`types.ts` has all of them):

- `passed` is the handle's place in the room, for a bell that goes from hand to hand or is left on the
  floor. Without it the bell is glued to the hand, also when the hand lets go.
- `shrug` lifts the shoulders. The hands follow when they hang at `at.reach(…, 1)`.
- Straight legs swing in an arc: give `straightLegs(hip, angle)` at a few angles, or the knees bend.
- A bell over the hand stops on the forearm by itself, whatever `swing` says and however heavy it is.
  Held by the horns it leans out in front of the forearms, or `behind` them; `upsideDown` puts the ball
  above the hands, as in a halo.

On the phone a repetition is worked out once and then played from memory (`reel.ts`), 60 steps a second.

## The body

Made from the [MakeHuman](https://github.com/makehumancommunity/makehuman) base mesh and morph
targets, which are released under [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/) (see
`LICENSE.ASSETS.md` there). The muscles, relief, clothes and hair are drawn by our own scripts.

```bash
pip install numpy scipy pillow
git clone --depth 1 https://github.com/makehumancommunity/makehuman /tmp/makehuman
cd scripts/figure/body && mkdir -p out
export MAKEHUMAN_DATA=/tmp/makehuman/makehuman/data
python build_body.py raw.npz && python geo.py && python bake.py 1024 && python paint.py 1024 && python pack.py
cp out/{skin,relief,muscle-lines}.jpg out/muscles.png out/body.json ../../../assets/figure/
```
