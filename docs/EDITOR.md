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
4. **People** → the last section of the library. Same thing: pick, click.
5. **Select** → drag things about, `Ctrl/Cmd-D` to duplicate, `Delete` to remove.
6. **Spawn** → click where the player should start.
7. **Play-test** → the game opens in a second tab with your map in it.
8. **Export** → downloads a `.json` file. That file is the map.

Your work is kept in the browser between visits without you doing anything. The
export is what makes it a file you own.

[`examples/example-village.json`](examples/example-village.json) is a 24 x 24
village built exactly that way — coastline, three houses, a harbour with docks
and boats, a market square, a dozen decorations nudged off their cell centres,
and four people, three of whom are villagers who already exist. Open it with
**Open** to take it apart.

![The same village running in the game](shots/example-village.png)

---

## The tools

| | | |
|---|---|---|
| **Select** | `V` | Click to pick, drag to move. Shift-click adds to the selection. Arrow keys nudge by a cell, shift-arrows by a quarter — people always by a whole cell. |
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
`CATEGORIES` list at the top of `src/editor/atlas.ts`; `ORDER` just below it
sets the order they appear in, which is not the same thing — matching has to try
the prefixed packs first because "bench" appears in all three.

### What is in it

| | | |
|---|---|---|
| harbour, outdoors | no prefix | 51 objects: buildings, docks, boats, market gear, nature, fixtures |
| cottage interior | `i-` | 74 objects: walls and doors, floors and rugs, beds, cases, seating, stores, pictures, lamps |
| field laboratory | `l-` | 91 objects: structure, cabinets, benches, instruments, screens, glassware, cases |

The two prefixed packs were cut automatically (`tools/slice-objects.mjs`) and
their manifest entries are generated from the file sizes plus four per-kind
decisions. Their furniture is drawn at **0.6** of its size on the sheet, because
both sheets draw furniture larger than their own 64 px grid implies — a chair at
1:1 has its back above the sitter's head. One number, per pack, in
`tools/make-prop-manifest.mjs`.

**The laboratory objects are scenery.** A sprite called `l-sequencer` is a
picture of a machine. It does not produce a reading, and nothing in this game
may make it appear to: everything a student reads is DOM text with a copy button
(AGENTS.md §3) and nothing here interprets a sequence for them (§2).

---

## People

The **People** section at the foot of the library holds the character sheets —
the same ones the game animates, so somebody placed here walks and faces the way
the game makes them walk and face. Pick one, click a cell, and there they are.

Nine of them (`quay`, and `folk-` anything) are the supplied cast, 64 × 96, and
they are what a 64 px map wants. The other seven are the generated village cast
at 16 × 24 and will look like specks on one. The list is sorted biggest first
for that reason, and the tooltip gives the pixel size.

They are named for what they are **wearing**, not for a job: the artwork does
not say who these people are. Who somebody IS is the **who** field below.

![The nine supplied characters, standing and walking left](shots/cast.png)

Left to right: `folk-skipper`, `quay`, `folk-lad`, `folk-goodwife`, `folk-boy`,
`folk-strawhat`, `folk-elder`, `folk-maid`, `folk-coat`.

A person occupies **one whole cell** and no fraction of one. There is no nudge
for them: they walk the grid, and anyone standing on half a cell would step back
onto it the moment they moved. They block the cell they stand on.

The inspector gives them three things:

| | |
|---|---|
| **facing** | which way they are turned while standing still. |
| **roam** | how many cells they will wander from where you put them. `0` keeps them still. |
| **who** | *which existing villager they are* — chosen from a list. |

### "Who" is a list, and will never be a text box

Picking a villager from the **who** dropdown gives the person that villager's
name and **the lines already written for them** in `src/content/npcs.ts`. It
does *not* change how they are drawn — the map says that, and the village cast
is 16 px. Picking nobody leaves them as scenery: they stand there,
they block their cell, and talking to them does nothing.

Those are the only two options, and there is deliberately no third one where you
type a line of dialogue.

Every line a villager speaks in this project was written against the withholding
discipline in AGENTS.md §4 — what each case deliberately *does not* say. Case 001
does not state the editor's activity window; it does not say the editor acts on
more than one base; it never uses a certain word. A villager who mentioned any of
those in passing would hand the student an answer they were supposed to work out,
and nobody would notice, because it would read as atmosphere.

So the editor can put a person on a map and say who they are. **It cannot give
them a new thing to say.** To write dialogue, edit `src/content/npcs.ts`, where
the note explaining what that case withholds is next to the lines.

`npm run test:world` asserts that the world format has nowhere to keep a line of
dialogue, and `tests/editor.py` asserts that the inspector has no text box for
one. If either starts failing, read §4 before making it pass.

### In the file

```jsonc
"npcs": [
  { "sprite": "quay", "x": 10, "y": 5, "facing": "left" },
  { "sprite": "quay", "x": 11, "y": 5, "npc": "bruun", "roam": 2 }
]
```

`sprite` is an actor sheet name without the `actor-` prefix: four rows of six,
down / left / right / up. `npc` is a villager's `id`. A sheet the game has not
loaded is skipped with a warning rather than drawn as a green square.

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
  "npcs": [
    { "sprite": "quay", "x": 10, "y": 5, "facing": "left", "npc": "bruun" }
  ],
  "spawn": { "x": 18, "y": 4 }
}
```

`npcs` is optional; a map without people simply has no key.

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

### Zoom, in the game

The game picks its own distance from the number of **cells** it wants on screen,
not from a number of pixels — otherwise a 64 px map opens four times closer than
a 16 px one, which is exactly what it used to do. If it is still not the distance
you want:

| | |
|---|---|
| `+` / `-` | step the zoom. 0.25x, 0.5x, 1x, 2x, 3x, 4x. |
| `0` | back to the distance the game chose. |
| `Tab` | the overview, the whole map at once, and back. |

Every rung either magnifies by a whole number or divides by one, so nothing is
ever resampled and the artwork stays sharp.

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

No dialogue editing, no scheduling, no scientific content, no scripting. Those
live in `src/content/npcs.ts` and `src/content/investigation.ts` and they are the
instructor's.

It can place a person, and say which existing villager they are — see
[People](#people). It cannot write them a line. That boundary is the whole of the
restraint here, and it is not squeamishness about scope: a tool that let anyone
type a new line into the world would be a tool that could leak a case's answer
through atmosphere, which AGENTS.md §4 forbids. The editor can place a barrel. It
cannot give the barrel an opinion.

---

## Tests

```
npm run test:world      # the format: validation, resize, round-trips, the build gate
python3 tests/editor.py # the editor in a real browser (needs npm run dev)
python3 tests/play.py   # the game, including the places that ship
npm run assets:check    # the manifest against the files on disk
npm run test:manifest   # the licence gate
```
