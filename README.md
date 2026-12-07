# SALTWATER

*A CRISPR investigation game.* Teaching material for DTU course 22240 CRISPR.

A village on a cold coast, some time in the 1890s. Children here die young and nobody
can say why; the midwife can only tell you which ones, and how she knows. You are not
from here, and the instrument in your bag can read a thing that will not be discovered
for a century.

> The world provides the mystery. Real scientific tools provide the evidence.
> The student provides the reasoning.

**Status: first playable slice.** One village, six buildings you can go into, six
villagers, a working portable laboratory, and one small investigation. Driven in a real
browser by a 21-assertion harness. `AGENTS.md` has the architecture and the rules.

---

## Running it

You need [Node](https://nodejs.org) 20 or newer.

```sh
cd saltwater
npm install
npm run assets     # draws the sprites and tiles into public/assets/
npm run dev        # then open the URL it prints, normally http://localhost:5173
```

`npm run assets` only has to be re-run when the art generators change. The PNGs it
writes are committed, so a fresh clone can go straight to `npm run dev`.

To build the static site that gets deployed:

```sh
npm run build      # typechecks, then writes dist/
npm run preview    # serve dist/ locally to check it before deploying
```

Every path in the build is relative, so `dist/` can be dropped into a subdirectory of
GitHub Pages and will work.

## Building maps

```sh
npm run editor     # a visual world editor, at /editor.html
```

Paint terrain, place 225 supplied objects — harbour, cottage interior, field
laboratory — nudge decorations off the grid, stand any of nine villagers about
the place, and play-test the result in the real game.

Several maps at once, too: a village, the cottage you can walk into and a
laboratory three hundred years away are one **project**, with doors and portals
between them that the editor keeps in step when a map is renamed, duplicated or
deleted. An object can be given something to do — a door, an approved note, a
villager to talk to, an instrument that opens the portable laboratory, a link
out to an archive. **Load demonstration** in the Maps panel opens three maps
built that way.

Maps are plain JSON in one format that both the editor and the game read. The
editor can say *which* villager somebody is and *which* approved note a
noticeboard shows; it has no box for writing either, because that text is
written against the withholding discipline in AGENTS.md §4 and belongs in
`src/content/npcs.ts` and `src/content/notes.ts`. **The editor is not in the
student build** — `npm run build` emits `index.html` only, and the test suite
asserts it.

Full workflow: **[docs/EDITOR.md](docs/EDITOR.md)**.

## Playing it

Arrow keys or **WASD** to walk; **click** anywhere to walk there. **E** or **space** to
speak to whoever you are facing, and to open a door you are standing at.

**Tab** switches between the working distance and an overview of the whole map;
**+** and **-** step the zoom and **0** resets it.

**L** opens the portable laboratory. **N** opens the notebook. **Esc** closes whatever
is open.

The laboratory shows you what came off a sample. It does not tell you what any of it
means — that is the exercise. Everything on it is real selectable text with a copy
button, because you are expected to paste it into ClinVar, Ensembl, UCSC and Benchling
in other tabs and come back. The notebook is where you record what you worked out. A
wrong answer is rejected and not corrected; your written reasoning is saved for your
instructor and is never marked.

## What is in this slice

| | |
|---|---|
| **The village** | 32 × 32 tiles. Six buildings you can enter, a well, a quay, the sea. Animated water, foliage, hearth smoke and candles; rain and sea mist; a day/night cycle. |
| **People** | Six villagers who walk about and have something to say. The midwife is the one worth listening to. |
| **The laboratory** | One sample, read out as real text, with links to four public archives. It analyses nothing. |
| **The investigation** | *The salt in the kiss.* Three structured findings, checked against hashed answers, plus a free-text note that is recorded and never scored. |

## Known limitations

- **Tested in headless Chrome only.** Firefox and Safari are unverified.
- **All art is a generated placeholder.** It is deliberately drawn in code and written
  out as ordinary PNGs so it can be replaced by hand-drawn sheets of the same
  dimensions without touching any game logic. It is not SNES-quality and does not
  pretend to be.
- **No audio.**
- Interiors are small and sparse; the villagers inside them are not placed yet.
- The investigation is the *identification* layer of the course's case 001 only. The
  trial, the adverse event and the regulatory determination are not in it — see
  `AGENTS.md` §1 for why that gap is real and not an oversight.
- The village fiction is a **proposal awaiting the instructor's approval**, and the
  files that contain it say so at the top.

## Scientific content

Every scientific string in the game is copied from the student-facing page of
`../22240-CRISPR-main/exercises/safety/index.html`, Case 001. Nothing is invented and
nothing is added. The provenance is recorded in the header of
`src/content/investigation.ts`, along with the list of things that file deliberately
does not contain.

The village, the villagers and everything any of them says are invented fiction and are
marked as such. They contain no gene, no sequence, no coordinate and no mechanism.

## Tests

```sh
npm run test:world                     # the world format, without a browser
npm run test:project                   # connections, interactions, what notes withhold
npm run test:manifest                  # the asset manifest and its licence gate
npm run assets:check                   # the manifest against the files on disk

npm run dev                            # in one terminal
python3 tests/play.py                  # in another; needs Chrome + websocket-client
python3 tests/editor.py                # the editor, in the same browser
```

Drives headless Chrome over the DevTools Protocol: loads the village, opens the
laboratory, checks the readout is selectable text and the links go out rather than
analysing, rejects a wrong answer without correcting it, accepts the awkward forms a
student really types, walks the investigator and checks the map blocks where it should.
It fails on any console error.
