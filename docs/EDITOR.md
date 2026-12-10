# The world editor

A tool for building a game out of maps, run locally or from the public site at
`editor.html` (docs/HANDOFF.md §7). Terrain, objects, people, the
spawn point, several maps in one project and the doors between them — and
nothing that writes content. It is not part of the game that students are
served.

![The editor with a 24x24 village open](shots/editor.png)

```
npm run editor          # opens http://localhost:5173/editor.html
```

`npm run dev` serves it too, at the same address. `npm run build` does **not**
emit it; see [Why it cannot reach students](#why-it-cannot-reach-students).

---

## The five-minute version

1. **New map** → type a size → another square grass field, in the same project.
2. **Paint** → pick a material swatch → drag on the map. `[` and `]` change the
   brush size.
3. **Place** → pick an object in the library → click to put one down.
4. **People** → the last section of the library. Same thing: pick, click.
5. **Select** → drag things about, `Ctrl/Cmd-D` to duplicate, `Delete` to remove.
6. **Spawn** → click where the player should start.
7. **Maps** (right-hand side) → switch between the maps in the project, rename,
   duplicate, delete, or say which one play-testing opens first.
8. **Interaction** (in Selection) → give an object something to do: a door into
   another map, a note to show, an instrument to read.
9. **Play-test** → the game opens in a second tab with the whole project in it,
   doors and all.
10. **Export** → downloads the project as one `.json`. **Export map** downloads
    only the map on screen.

![The editor with the demonstration project open](shots/editor-project.png)

**Load demonstration**, at the bottom of the Maps panel, opens the three maps in
`src/content/demo.ts`: a laboratory, a village, a cottage interior, a portal
between the first two and a door between the last two. It is a copy — editing it
cannot change what the game ships — and it is the shortest way to see how the
parts below fit together.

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

Ten of them (`quay`, and `folk-` anything) are the supplied cast, 64 × 96, and
they are what a 64 px map wants. The other eight are the generated village cast
at 16 × 24, plus the rejected harbour prototype's at 32 × 48, and they will look
like specks on one. The list is sorted biggest first
for that reason, and the tooltip gives the pixel size.

They are named for what they are **wearing**, not for a job: the artwork does
not say who these people are. Who somebody IS is the **who** field below.

![The ten supplied characters, standing and walking left](shots/cast.png)

Left to right: `folk-skipper`, `quay`, `folk-lad`, `folk-goodwife`, `folk-boy`,
`folk-braids`, `folk-coat`, then `folk-strawhat`, `folk-elder`, `folk-maid`.

The first seven come from the character sheet supplied on 7 December 2026 and
have a **seven-column** layout: one standing pose and a real six-frame walk. The
last three come from the older sheet and have six columns, which is three drawn
poses ping-ponged — they are visibly stiffer when they move, and that is the
artwork rather than the editor. Nothing here needs to know which is which: the
engine reads the layout off each sheet's own width. See `STYLE_GUIDE.md` §18.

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

### The hand-drawn set that exists, and is not used

`docs/references/Danish Coastal Village Terrain Tileset.png` carries authored
border strips and corner pieces for eleven materials. Only the fill cells were
ever taken from it. To see the two side by side:

```
node tools/compare-terrain.mjs      # writes docs/shots/terrain-boundaries.png
```

![Generated stencils on the left, the authored pieces on the right](shots/terrain-boundaries.png)

Left: a coastline composed by the game's own terrain system, as shipped. Right:
the source artwork at the same cell pitch, uncut — a material's patch inside its
own drawn border, with the loose strips beside it.

The tool changes nothing. **Wiring those pieces in is not an import and has not
been approved**: the sheet has no pixel grid (a patch cell is 80 x 67 in one
material and 65 x 45 in another), the pieces are sized to no cell, and there is
no bottom strip — so the sixteen masks have to be composed from flips and
overlays and then judged by eye, per material, against a real coastline. It
would change how the shipped quay looks, which AGENTS.md §8 makes the
instructor's call.

---

## The demonstration

Three maps built with this editor out of artwork that was already in the
manifest. `Load demonstration` opens a copy of them; `?place=demo-village`
plays them.

| | |
|---|---|
| ![The village](shots/demo-village.png) | **Saltvik village.** The house on the left IS the door into the cottage — the interaction is on the house, and a prop's footprint is what you face. The stones on the sand are the portal. Mother Bruun is standing in the yard with the lines she already had. |
| ![The cottage](shots/demo-cottage.png) | **Inside the cottage.** Boards laid on a two-cell grid, because they are 126 px on a 64 px grid and needed no scaling at all. |
| ![The laboratory](shots/demo-laboratory.png) | **Field laboratory.** Floor panels at `scale: 0.62`, the sequencer opening the portable laboratory on an existing sample, and a terminal that links out to ClinVar rather than answering anything. |

---

## Several maps, one project

A **project** is a set of maps that know about each other: a village, the
cottage you can walk into, and a laboratory three hundred years away. The Maps
panel on the right is the whole of it.

| | |
|---|---|
| Click a map | Open it. Switching is not an edit and there is nothing to undo. |
| **New map** | Another map, borrowing the OPEN map's cell size, tileset, legend and character — because the usual reason to add one is that the map you are looking at needs an inside. |
| **Duplicate** | A copy under a free id. Doors that pointed at the ORIGINAL ITSELF are repointed at the copy; doors to other maps are left alone. |
| **Rename** | Changes the name and the id, and follows every door in every other map that named it. This is why the id is not edited in the World panel. |
| **Delete** | Removes it. Doors that led to it are LEFT, and listed under Problems. |
| **Set as start** | Which map the project opens on. |

Every map is a complete world on its own (`src/content/world.ts`) and can be
exported alone with **Export map**. A project is a thin wrapper — a name, a list
of worlds and which one starts — and the connections live on the props inside
each map rather than in a table, so lifting one map out of a project still gives
you a map.

**Export** writes the project. **Open** takes either: a project replaces
everything, a single map replaces the map on screen.

### Problems, and what only a project can see

The Problems panel lists what is wrong with the open map, and then the three
things that only make sense across maps: a door to a map that is not in the
project, an arrival cell outside the map it arrives in, and two maps sharing an
id. Those are the failures that look fine in the editor and give a black screen
in the game.

An arrival on a cell you cannot stand on is **not** an error. Half-built maps
are normal, and the game clears a space on arrival.

---

## Doors, portals and the Connections panel

A connection is an ordinary object with an interaction on it. There is no door
object and no portal object: a house, a pad, a standing stone or a trapdoor can
all be one, which is why the demonstration's cottage door is the cottage.

```
Interaction  →  enter        a doorway. Fades.
                travel       the same thing, with a transition of its own.
   goes to   →  a map in this project
   arrive    →  a cell in that map, and optionally which way to face
   effect    →  fade · flash · dissolve        (travel only)
```

`enter` and `travel` are **the same mechanism**. A temporal portal is a door
with a white flash on it; the difference is cosmetic and deliberately so.

The Connections panel lists every connection in the project, both ends:

```
village 5,5 ↔ cottage 6,8
cottage 6,8 ↔ village 5,6
lab 11,7  →  village 15,9        one way
```

Click a line to open that end. **Make the return trip** builds the other half:
it puts a walk-on pad in the destination, on the arrival cell, pointing back at
the cell the first exit stands on. Move it onto the real door and swap the
artwork — the hard part it saves you is working out which cell in which map the
way back has to name.

**Bidirectional means two exits, not one object.** That is why the panel marks a
one-way connection instead of hiding the asymmetry: the only way to keep a pair
honest is to make the gap visible.

### Why "one cell" is what counts as paired

A door's return trip lands you in FRONT of the door rather than inside it. An
exact test would call that pair one-way; a cell of tolerance calls it what it
is. See `returnTripFor` in `src/content/project.ts`.

---

## What a placed object does

The **Interaction** field in the Selection panel. Nine kinds, a closed list:

| | |
|---|---|
| none | Scenery. Pressing E at it does nothing. |
| examine | Shows an approved note (`src/content/notes.ts`). |
| talk | Speaks an existing villager's existing lines (`src/content/npcs.ts`). |
| enter | A doorway into another map. |
| travel | The same, with a transition. |
| collect a sample | Records a sample as taken and opens the portable laboratory. |
| laboratory readout | Opens the portable laboratory on a sample, without taking it. |
| open a document | The case brief, or the notebook. |
| external archive | What an archive is for, and the link out to it, from the investigation's own `tools`. |

Every one of them takes an **identifier chosen from a list**, never text. The
lists are read from the content files, so registering a note or a sample there
makes it appear here and nothing has to be kept in step.

The one free-text field is **prompt**: the verb shown above the controls when
you stand in front of the thing — "Read the notice", "Step through". It is
capped at 24 characters, in the editor and again in `validateWorld`, and it is
never shown as content. Leave it empty and the kind's own verb is used.

### Why there is no box to type what it says

The same reason there is none for dialogue, and it is the whole of the restraint
in this tool. A crate that says the wrong helpful thing destroys a case as
thoroughly as printing the answer key — AGENTS.md §4. So the format has no field
for prose (`Interaction` in `world.ts` has `note`, `npc`, `sample`, `document`,
`archive` and nothing else), the editor has no textarea at all, and both facts
are asserted by `tests/editor.py` and `tests/project.mjs`.

`notes.ts` is built by READING `investigation.ts` rather than by retyping it, so
a placeable note cannot drift from the case. What is deliberately absent from it
— the conclusion, a finding's reward text, a finding's question — is listed at
the top of that file with the reason for each.

### The instrument displays; it does not interpret

`collect a sample` and `laboratory readout` open the portable laboratory the
case already has: the same rows, the same selectable text, the same copy button,
the same links out. Pressing E on a machine in a map does not analyse anything.
AGENTS.md §2.

---

## Scale, order and footprints

Three per-instance fields on a placed object, under the nudges:

| | |
|---|---|
| **scale** | Multiplies the manifest's. **1 or less** — see below. |
| **order** | A render-order nudge in ROWS. +1 draws it as though it stood a row further down; -1, a row further back. |
| **flip** | Mirrors it horizontally. |

Scale is downward only, and `validateWorld` rejects anything above 1. The
manifest already states the size the artwork was drawn to be seen at;
magnifying pixel art past 1:1 is the mistake STYLE_GUIDE §12 exists to prevent.
Making one crate smaller so it sits further back is set dressing. Making one
twice the size is a different asset.

The demonstration's laboratory floor is the intended use: a 111 px floor panel
at `scale: 0.62` is 69 px on a 64 px grid, so the panels overlap by a few pixels
and the floor reads as continuous instead of gridded.

### Seeing what you are about to block

Select a prop and the editor draws, on top of it:

- **the cells it blocks**, outlined in red — through `footprintOf`, the game's
  own function, so a shrunk prop shows the footprint the game will actually use;
- **its anchor**, a yellow cross — the point the manifest's origin names, which
  is what the cell, the depth sort and the footprint all hang off. It is not the
  middle of the picture and not the middle of the cell.

The ghost under the pointer shows its footprint too, before you commit to it.
The **Collision** checkbox in the toolbar shows every footprint on the map at
once, plus terrain that blocks.

A footprint never shrinks to nothing: a prop scaled to a quarter still blocks at
least one cell, so a thing cannot become walk-through by accident.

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
    { "key": "q-house-gabled", "x": 8, "y": 4,
      "interact": {                       // optional; see "What a placed object does"
        "kind": "enter",
        "to": { "place": "cottage", "x": 6, "y": 8, "facing": "up" },
        "label": "Go inside"              // a verb, at most 24 characters
      } },
    { "key": "q-lamp-small", "x": 6, "y": 5, "ox": 0.25, "oy": -0.5 },
    { "key": "l-floor-pale", "x": 3, "y": 2, "scale": 0.62, "depth": -1 }
  ],
  "npcs": [
    { "sprite": "quay", "x": 10, "y": 5, "facing": "left", "npc": "bruun" }
  ],
  "spawn": { "x": 18, "y": 4 }
}
```

`npcs` is optional; a map without people simply has no key. So are `interact`,
`scale` and `depth` on a prop — a map that uses none of them is byte-for-byte
the file it was before this existed.

A **project** wraps the same worlds without changing them
(`src/content/project.ts`):

```jsonc
{
  "format": 1,
  "name": "Demonstration — three places",
  "start": "demo-village",
  "worlds": [ /* ... complete World objects, exactly as above ... */ ]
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

For several connected maps, the same thing with the project's worlds:
`src/content/demo.ts` exports its three as `DEMO_PLACES` and `places.ts` spreads
them into `PLACES`. Every map a door can name has to be in there, because
`placeById` is how a connection is resolved when the editor is not involved.

Nothing in `src/game/` changes. That is the rule in AGENTS.md §6.

---

## Play-testing

**Play-test** writes the whole PROJECT to `localStorage` under
`saltwater.project` — and the open map alone under `saltwater.playtest`, which
is the older key — then opens `./index.html?place=draft`. The project is
written whole because the thing most worth testing is a connection, and a door
whose destination was not handed over leads nowhere.

The game validates both on the way in and falls back to the village if they are
unsound, so a half-finished map cannot break the page. A staged project is
consulted BEFORE the places that ship, so a project containing a map called
`quay` tests its own quay rather than the one in the repository.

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

## Why it is not part of the game

Since 10 December 2026 the public site carries the editor at `editor.html`,
built by `npm run build:editor`, by the instructor's decision. It is not linked
from the game, it cannot write a line of dialogue or a note (below), and drafts
stay in the browser that made them. What follows still holds for the student
build, `npm run build`.

`editor.html` sits at the project root, which means Vite's default build would
have published it the first time anybody deployed. So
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

It can give an object an interaction, and the interaction can name a note, a
villager, a sample or an archive that ALREADY EXISTS. It cannot write one, and
there is no field in the format to keep one in. Adding a note is an edit to
`src/content/notes.ts` with the case's INSTRUCTOR_NOTES.md open beside it.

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
npm run test:project    # connections and interactions, and what notes.ts withholds
python3 tests/editor.py # the editor in a real browser (needs npm run dev)
python3 tests/play.py   # the game, including the places that ship
npm run assets:check    # the manifest against the files on disk
npm run test:manifest   # the licence gate
```
