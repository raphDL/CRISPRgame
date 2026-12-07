# Visual references

What each file is, what it settles, and — for the three sheets added on
7 December 2026 — what measurement says about using them as game assets.

These are **references**. Nothing here is loaded by the game. Game artwork lives in
`public/assets/`, is declared in `src/content/assets.ts`, and for third-party packs
needs a licence file and the instructor's approval. See `STYLE_GUIDE.md` §12.

---

## `harbour-target.png`

The original quality target. A lossily-compressed image with no clean pixel grid,
so it defines the **style contract** and not the pixels:

- near-front elevation — you see the fronts of things, roofs as shallow gables
  from slightly above
- a complete 1 px dark contour on every object, none on terrain
- light upper-left without exception; hard shadows offset down-right
- near-flat open ground; detail lives on objects
- props supplied pre-grouped (crates with barrels with sacks as one sprite)

## `1890s Danish Harbor Pixel Asset Sheet.png`

1536 × 1024, RGBA, backgrounds already cut out.

**Content: excellent, and very close to what the quay scene needs.** Three
waterfront buildings with Danish red pantile roofs — one half-timbered, one with a
stepped gable, one with a cart entrance. Twelve dock sections including straight
runs, an L, a T, a cross, a ramp, a curve and ends: genuinely interconnecting,
which is what the scene plan asks for. Four boats, two of them with rigging. Net
hangings, two fish-drying racks, empty and full fish crates, barrels, rope coils,
baskets, lobster pots, four lanterns, two market stalls with the catch laid out,
signposts, bollards with rope, rocks, bushes and three trees.

Automatic extraction finds **36 separable objects** at an alpha threshold of 40,
with only three bad merges (two dock pairs, and the basket/lantern/tree row running
together). Those are fixable by tightening the merge distance.

## `Danish Village Terrain and Character Sprite Sheet.png`

1536 × 1024, RGBA. Ground tiles (grass, dirt, sand, cobble, mossy cobble, planks),
three water frames, shore-with-foam, cliff edges, autotile sets, rocks, plants,
stone walls, and nine characters at four rows × three columns.

## `Danish Coastal Village Terrain Tileset.png`

1448 × 1086, RGBA. Wang/blob autotile sets for grass, dirt, cobble, sand and
water. **Carries bright red, green, yellow and cyan fringing** around most tiles —
chroma-key or generation artefacts. Not usable without heavy repair.

---

## Measured: why these are references and not yet assets

| measurement | result | what it means |
|---|---|---|
| distinct colours | 92 000 – 109 000 per sheet | Pixel art at this size has a few hundred. These are continuous-tone images. |
| run lengths | ~90 % single-pixel | There is no pixel grid. Real pixel art upscaled 4× gives runs clustered at 4. |
| alpha levels | 255 distinct, ~0 % fully opaque | Every edge is soft-antialiased. |
| edge colour | coloured halo on every sprite | Semi-transparent background colour in the matte. Composited over turquoise water this shows as a brown-red fringe. |
| terrain grid | tiles ≈ 124 px on an irregular ≈ 133 px pitch | Not a grid. Each tile has to be sliced by hand-measured rectangle. |
| scale agreement | terrain tile ≈ 124 px, character ≈ 78 px tall | A character is **0.6 of a tile tall**. In a top-down RPG a character should be about 1.5 tiles. The sheets disagree with each other about scale. |

**Settled on 7 December 2026.** The instructor confirmed these are their own work
and approved the pack; the harbour sheet and the village sheet are now cut up by
`tools/slice-pack.mjs` and `tools/slice-terrain.mjs` into
`public/assets/third-party/danish-harbour/`, and the quay is built on them at a
64 px grid so the art is placed at roughly 1:1. See STYLE_GUIDE §13. The coastal
village tileset is still unused — its colour fringing has not been repaired.

So: these are AI-generated illustrations *of* pixel art. As art direction they are
a large step forward and the content list is close to exactly right. As assets they
would need de-fringing, hand-slicing, and a decision about the scale conflict —
and they would still not be crisp pixel art, because there is no pixel grid in them
to be crisp about.

The engine does not care: tile size is per-place and the terrain system takes frame
numbers, so any of the routes below is supportable without an engine change. The
question is what the result should look like, and that is not the agent's call.
