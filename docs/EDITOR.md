# The world editor

A local tool for building maps. Terrain, objects and the spawn point — nothing
else. It is not part of the game that students are served.

![The editor with a 24x24 village open](shots/editor.png)

```
npm run editor          # opens http://localhost:5173/editor.html
```

`npm run dev` serves it too, at the same address. `npm run build` does **not**
emit it; see [Why it cannot reach students](#why-it-cannot-reach-students).

---

## The five-minute version

1. **New** → type a size (24 is the default) → you get a square grass field.
2. **Paint** → pick a material swatch → drag on the map. `[` and `]` change the
   brush size.
3. **Place** → pick an object in the library → click to put one down.
4. **Select** → drag things about, `Ctrl/Cmd-D` to duplicate, `Delete` to remove.
5. **Spawn** → click where the player should start.
6. **Play-test** → the game opens in a second tab with your map in it.
7. **Export** → downloads a `.json` file. That file is the map.

Your work is kept in the browser between visits without you doing anything. The
export is what makes it a file you own.

[`examples/example-village.json`](examples/example-village.json) is a 24 x 24
village built exactly that way — coastline, three houses, a harbour with docks
and boats, a market square, and a dozen decorations nudged off their cell
centres. Open it with **Open** to take it apart.

![The same village running in the game](shots/example-village.png)

---

## The tools

| | | |
|---|---|---|
| **Select** | `V` | Click to pick, drag to move. Shift-click adds to the selection. Arrow keys nudge by a cell, shift-arrows by a quarter. |
| **Paint** | `B` | Drags paint terrain. One drag is one undo step, however many cells it crossed. |
| **Place** | `P` | Click to put down whatever is chosen in the library. |
| **Spawn** | | Click the cell the player should start on. The green cross. |

Everywhere: space-drag or middle-drag to pan, wheel to zoom, `F` to fit the
whole map on screen. `Ctrl/Cmd-Z` and `Ctrl/Cmd-Shift-Z` for undo and redo, 80
steps deep. `Ctrl/Cmd-S` exports.

### Snapping, and placing things smaller than a cell

A 64 px cell is a big unit. A lantern is about a sixth of one, and three
lanterns snapped to three cell centres look like three pieces on a chessboard
rather than like gear somebody put down.

So the **Snap** dropdown offers `cell`, `½ cell`, `¼ cell` and `free`. Anything
finer than a cell records a *nudge* on the object — `ox` and `oy` in the file,
and the two "nudge" boxes in the inspector.

**A nudge moves the picture and nothing else.** The object still belongs to the
cell it was placed on, for two things that matter:

- **Collision.** What it blocks comes from the manifest's footprint applied to
  its cell. A decoration that silently blocked a cell it did not look like it
  was standing on would be much worse than a lantern half a cell to the left.
- **Depth sorting.** It still sorts against the row it is on, so it does not
  start drawing in front of a house because it was nudged down a few pixels.

Turn on **Collision** in the top bar to see exactly which cells are blocked: red
for objects, faint red for terrain that cannot be walked on.

### Multi-tile objects

Nothing special to do. A house is one object; the manifest already knows it is
seven cells wide at the base, 497 px of picture, drawn at 1:1, sorting from the
row its front wall stands on. Place it by its origin — the middle of its base —
and the footprint follows. The library tooltip tells you how many cells each
thing blocks.

---

## The object library

Built from the asset manifest, every time the page loads. There is no list of
objects in the editor's code.

**To add artwork: register it in `src/content/assets.ts` and reload.** It
appears with its real size, origin, collision footprint, scale and depth. If it
is third-party it also needs an approved `PACKS` entry and a licence file, and
until it has one the editor will not show it — the same gate the game uses. See
`public/assets/third-party/README.md`.

Categories are derived from the key, so new artwork lands somewhere sensible
without anyone editing a table. Anything unrecognised goes to **Other**, which
is visible and fixable rather than silently missing. The grouping rules are the
`CATEGORIES` list at the top of `src/editor/atlas.ts`.

---

## Terrain and the boundaries between materials

A material is one character in the map and one entry in the legend: which
frames it draws from, whether you can walk on it, and its **priority**. Higher
priority spills over lower. That is the whole model, and it is the game's own —
the editor calls `buildTerrain` from `src/game/systems/terrain.ts` rather than
approximating it, so the coastline you draw is the coastline you get.

The quay's legend:

| | | |
|---|---|---|
| `w` | water | does not spill, cannot be walked on |
| `d` | water under the dock | looks like sea, walks like a deck |
| `f` | foam | the surf line |
| `s` | sand | spills over water and foam |
| `c` | cobble | spills over sand |
| `g` | grass | spills over everything |

### Fringes come from re-usable stencils, not from authored tiles

Drawing a boundary needs 20 pieces per material — sixteen for the combinations
of sides the material arrives from, four for diagonal corners. Authored by hand
that is 20 images for every material anybody ever adds, and the supplied pack
has none of them, which is why every boundary in the quay used to be a
staircase.

A fringe is not new artwork, though. It is a material's own texture with a
ragged bite out of it. So `tools/slice-terrain.mjs` generates **one** set of 20
binary stencils and cuts each material's own base tile through them. Twenty
stencils cover every material there will ever be, and every pixel that reaches
the screen is still from the supplied artwork.

Two details make it work:

- the fringe samples the base tile at the same pixel coordinates it would have
  had as a full tile, so the spill looks like a continuation of its neighbour
  rather than a separate stamp;
- the edge profile is built from whole-number harmonics across a tile, so it is
  periodic and two fringe tiles join without a step.

**The honest cost:** the shape repeats along a long straight coast. It is far
less visible than a staircase, and a hand-drawn set would fix it. Re-run the
tool and it prints the `edgeFrames` and `cornerFrames` numbers to paste into the
legend.

---

## The file

One format, `src/content/world.ts`, read by both the editor and the game. There
is no conversion step: what you export is what the game loads.

```jsonc
{
  "format": 1,
  "id": "quay",                  // ?place=quay opens it
  "name": "Saltvik quay",
  "tileset": "quay-tiles",       // an asset key
  "actor": "actor-quay",         // 4 rows of 6; see BootScene
  "tileSize": 64,                // PIXELS PER CELL — the logic never reads this
  "width": 20,
  "height": 11,
  "terrain": ["wwfssggggggggggggccg", "..."],
  "materials": { "g": { "tile": "quayGrass", "frames": [0, 0, 1], "priority": 4, "walk": true } },
  "props": [
    { "key": "q-house-gabled", "x": 8, "y": 4 },
    { "key": "q-lamp-small", "x": 6, "y": 5, "ox": 0.25, "oy": -0.5 }
  ],
  "spawn": { "x": 18, "y": 4 }
}
```

### Cells are not pixels

A world is a grid of **cells**. A cell is one step for the player, one character
in a terrain row, one entry in the collision grid. `tileSize` says how many
pixels one is *drawn* at, and nothing in the logic knows: the village is 16, the
quay is 64, and the same code walks both.

That is what lets artwork be replaced with artwork of a different size without
touching a single coordinate. **If you find yourself writing a number of pixels
into a world file, something has gone wrong.**

### Making a map part of the game

Exporting gives you a file. To make it a place the game knows about:

1. Save the JSON into `src/content/` (or hand-write a `.ts` like
   `quay-scene.ts` — the format is the same object).
2. Add one line to `PLACES` in `src/content/places.ts`.

Nothing in `src/game/` changes. That is the rule in AGENTS.md §6.

---

## Play-testing

**Play-test** writes the world to `localStorage` under `saltwater.playtest` and
opens `./index.html?place=draft`. The game validates it on the way in and falls
back to the village if it is unsound, so a half-finished map cannot break the
page.

Nothing is transmitted anywhere. LocalStorage is used because a world is tens of
kilobytes — too much for a URL — and this project has no backend to post it to.
See AGENTS.md §2.

Changes are **not** live: edit, press Play-test again, reload the game tab.

---

## Why it cannot reach students

`editor.html` sits at the project root, which means Vite's default build would
have published it to GitHub Pages the first time anybody deployed. So
`vite.config.ts` names its HTML inputs explicitly and `index.html` is the only
one.

That is a one-line mistake to undo by accident, so `npm run test:world` asserts
it: the build's input list must contain `index.html` and must not contain
`editor.html`.

`npm run build:editor` exists for taking the tool somewhere without a dev
server. It writes to `dist-editor/`, which is not what gets deployed.

---

## What it deliberately will not do

No dialogue editing, no villager placement or scheduling, no scientific content,
no scripting. Those live in `src/content/npcs.ts` and
`src/content/investigation.ts` and they are the instructor's.

This is not squeamishness about scope. Every line of villager dialogue in this
project was written against the withholding discipline in AGENTS.md §4 — what
each case deliberately does not say — and a tool that let anyone type a new line
into the world would be a tool that could leak a case's answer through
atmosphere. The editor can place a barrel. It cannot give the barrel an opinion.

---

## Tests

```
npm run test:world      # the format: validation, resize, round-trips, the build gate
python3 tests/editor.py # the editor in a real browser (needs npm run dev)
python3 tests/play.py   # the game, including the places that ship
npm run assets:check    # the manifest against the files on disk
npm run test:manifest   # the licence gate
```
