# Visual references

What each file is, what it settles, and — for the sheets added on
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
stone walls, and **nine characters** at four rows × three columns.

Sliced by `tools/slice-terrain.mjs` into `quay-tiles.png` and — since the
character sheet below arrived — **three** 64 × 96 actor sheets: the girl in the
straw hat, the elder and the maid, the three people the newer sheet does not
draw. The other six are cut from that sheet instead, to the same filenames, and
`slice-terrain.mjs` skips them so the two tools cannot overwrite each other.

**Three columns is not a walk.** Each facing here gives one contact pose and two
mid-strides, which the engine had to ping-pong (0,1,2,1,1,1): the same pose does
duty for both halves of the stride and half the cycle stands still. That is the
stiffness the sheet below was supplied to fix.

## `Danish Village Character Sprite Sheet.png`

1536 × 1024, RGBA. Supplied on 7 December 2026, after the walk above proved too
stiff to animate. **Seven characters at four rows × seven columns**: the rows are
the engine's own order (down, left, right, up), checked by rendering them at 4×
and looking at which way the nose points, and the columns are one standing pose
followed by a true six-frame walk cycle.

Six of the seven redraw a character from the sheet above and take that
character's filename, so every placed villager and the quay's own player get the
better walk with no content file changing. The seventh, `actor-folk-braids`, is
new — she wears no straw hat, so she is **not** the same person as
`actor-folk-strawhat`.

Poses are 45–53 px wide and 68–82 tall, copied at 1:1 into the cast's existing
64 × 96 cell: nothing is resampled and this cast stands exactly as tall as the
three that still come from the older sheet. Across a row the bounding-box
centres vary by one to two pixels, so centring each pose on its own box cannot
introduce a sway the artist did not draw.

Sliced by `tools/slice-characters.mjs`. **Two of its 196 frames are drawn
wrong** and are repaired in the slicer by mirroring another frame of the same
character — the quay woman is drawn in the boy's trousers facing right at pose 4,
and her back view at pose 1 wears a front apron that flashes once per stride.
Both repairs are printed every time the tool runs.

## `Cozy Old-World Interior Asset Sheet.png`

1536 × 1024, RGBA. Seventy-four objects: wall sections, doors, windows, a
fireplace and a stove, five floor swatches, four rugs, beds, cases, a dresser,
a long-case clock, tables and seating, stores and vessels, pictures, lamps and
plants.

Sliced by `tools/slice-objects.mjs` into the **`old-world-interior`** pack.

## `Futuristic Pixel Lab Asset Atlas.png`

1448 × 1086, RGBA. Ninety-one objects: structure, floor and hazard panels,
cabinets and cold storage, benches and seating, ten large instruments, screens
and readouts, bench-top glassware and consumables, cases and services.

Sliced by `tools/slice-objects.mjs` into the **`field-laboratory`** pack.

**These are scenery.** A sprite called `l-sequencer` is a picture of a machine.
It does not produce a reading, and nothing in this game may make it appear to:
everything a student reads is DOM text (AGENTS.md §3) and nothing in the game
interprets a sequence for them (§2).

## The Imperial Russian sheets (11 December 2026)

Seven sheets supplied together, all **reduced, lossy WebP copies** (1125 × 844,
the villagers 843 × 632) converted losslessly to PNG to serve as masters. The
full-size originals, if they exist, should replace them: every slice improves
and nothing else changes. Provenance and terms: the **`imperial-russia`**
pack's `LICENCE.txt`.

| sheet | what | state |
|---|---|---|
| `Imperial Russian Officials Character Sheet.png` | five men in uniform or frock coat: one standing pose, then six-pose walks front, back, right, left | cut, 7 columns |
| `Imperial Russian Family Character Sheet.png` | a man in naval uniform, a woman in a tiara, four girls, a boy in a sailor suit; 4 × 4 each, rows front, back, left, right | cut, 5 columns |
| `Imperial Russian Villagers Character Sheet.png` | the family again (small, not cut) and eight villagers, 4 × 4 each | seven cut, 5 columns, **short** |
| `Imperial Russian Palace Interior Asset Sheet.png` | palace furniture, portraits, chandeliers | not cut |
| `Imperial Russian Palace Grounds Asset Sheet.png` | palace, church, gatehouse, stables, gates, fountains, topiary | not cut |
| `Imperial Russian Town Asset Sheet.png` | town houses, stalls, fences, carts, ground tiles, trees | not cut |
| `Imperial Russian Cemetery Asset Sheet.png` | chapels, gravestones, statues, walls, trees | not cut |

The characters are cut by `tools/slice-imperial.mjs`, whose header has the
measurements. Unlike the Danish cast they are **resampled**: the officials and
the family are drawn half again as tall as the cast and are area-averaged down
(×0.72, ×0.76) so that they stand as tall as the people on the quay. The
villagers are drawn a quarter *shorter* than the cast and are copied at 1:1,
because an upscale invents pixels; they read as small until a full-size sheet
arrives. Even at the same height the two casts are drawn differently — the
Danish one has bigger heads and broader bodies — which is worth knowing before
mixing them on one map.

## `Danish Coastal Village Terrain Tileset.png`

1448 × 1086, RGBA. Eleven materials, each a 3 × 3 patch of fill variants inside
one ragged border, with authored border strips and corner pieces beside it.

An earlier note here said it "carries bright red, green, yellow and cyan
fringing … not usable without heavy repair." **That was measured wrong.** Those
pixels are real but they live entirely below alpha 40: at alpha ≥ 40 there are
17 garish pixels in 832 000, and the de-fringe pass discards the rest before
anything else runs. The sheet is fine.

Sliced by `tools/slice-coast.mjs` into `coast-tiles.png`: the centre cell of
each patch — the only one of the nine with no border drawn into it — plus
generated stencil fringes for the five materials that spill.

**What is not taken, and why.** The loose border strips and corner pieces are
*authored transition art*, which is the thing STYLE_GUIDE §14 says would fix the
one honest weakness of the stencil fringes. Wiring them in is not a slicing job:
the sheet has no pixel grid (a cell is 80 × 67 in one patch and 65 × 45 in
another), the pieces are sized to no cell at all, and there is no bottom strip,
so the sixteen masks would have to be composed from flips and overlays and then
judged by eye, per material, against a real coastline. That is a milestone with
a visual verdict in it, and it would change how the quay looks — so it is the
instructor's call, not a side effect of an import.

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
and approved them. All five sheets are now sliced — `npm run assets:slice` — into
three packs, and every slice is in the manifest:

| pack | from | what |
|---|---|---|
| `danish-harbour` | harbour, village terrain, coastal terrain | 51 objects, 2 tilesets, 9 characters |
| `old-world-interior` | interior sheet | 74 objects |
| `field-laboratory` | lab atlas | 91 objects |

The quay is built on them at a 64 px grid so the art is placed at roughly 1:1.
See STYLE_GUIDE §13 and §16.

So: these are AI-generated illustrations *of* pixel art. As art direction they are
a large step forward and the content list is close to exactly right. As assets they
would need de-fringing, hand-slicing, and a decision about the scale conflict —
and they would still not be crisp pixel art, because there is no pixel grid in them
to be crisp about.

The engine does not care: tile size is per-place and the terrain system takes frame
numbers, so any of the routes below is supportable without an engine change. The
question is what the result should look like, and that is not the agent's call.
