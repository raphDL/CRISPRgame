# SALTWATER

*A CRISPR investigation game.* Teaching material for DTU course 22240 CRISPR.

A village on a cold coast, some time in the 1890s. Children here die young and nobody
can say why; the midwife can only tell you which ones, and how she knows. You are not
from here, and the instrument in your bag can read a thing that will not be discovered
for a century.

> The world provides the mystery. Real scientific tools provide the evidence.
> The student provides the reasoning.

**Status: playable, and built out well past the first slice.** A village you can
walk around and go inside, a quay and three demonstration maps built from supplied
artwork, a visual world editor, a working portable laboratory and one small
investigation. 169 assertions without a browser and 222 more driven through a real
one.

New here? **[AGENTS.md](AGENTS.md)** is the contract — architecture, constraints,
and the withholding discipline that protects the course's answer keys.
**[docs/HANDOFF.md](docs/HANDOFF.md)** is where the project stands, what it cost
to learn, and what is still open.

---

## Running it

You need [Node](https://nodejs.org) **22.6 or newer** — not for the game, but for the
tests and asset tools, which import TypeScript directly and rely on native type
stripping. Developed on Node 26.

```sh
git clone <this repository>
cd saltwater
npm install
npm run dev        # then open the URL it prints, normally http://localhost:5173
```

Every PNG is committed, so a fresh clone plays straight away. The asset tools are
only needed when the art changes: `npm run assets` redraws the generated tiles and
sprites, and `npm run assets:slice` re-cuts every supplied sheet from the masters
in `docs/references/`.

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
laboratory — nudge decorations off the grid, stand any of the cast about the
place, and play-test the result in the real game.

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
| **The village** | 32 × 32 tiles. Six buildings you can enter, a well, a quay, the sea. Animated water, foliage, hearth smoke and candles; rain and sea mist; a day/night cycle; synthesised ambience, with no audio files and no audio library. |
| **The supplied-art maps** | The quay at 64 px, and three connected demonstration maps — a modern laboratory, a historical village, a furnished cottage — with a portal, a door, an instrument and a villager. `?place=demo-village`. |
| **People** | Six villagers who walk about and have something to say, on a cast of eighteen character sheets. The midwife is the one worth listening to. |
| **The laboratory** | One sample, read out as real text, with links to four public archives. It analyses nothing. |
| **The investigation** | *The salt in the kiss.* Three structured findings, checked against hashed answers, plus a free-text note that is recorded and never scored. |

## Known limitations

- **Tested in headless Chrome only.** Firefox and Safari are unverified.
- **Two art styles ship side by side.** The village is generated placeholder art,
  drawn in code and written out as ordinary PNGs so it can be replaced by
  hand-drawn sheets of the same dimensions without touching any game logic. The
  quay and the demonstration maps use the instructor's supplied artwork at 64 px.
  The two are never mixed within one map.
- Three of the ten supplied characters still walk on an older sheet that draws only
  three poses, so they are visibly stiffer than the other seven. See
  `STYLE_GUIDE.md` §18.
- Interiors are small and sparse; the villagers inside them are not placed yet.
- The investigation lives in the generated village; the supplied-art maps are a
  demonstration and have no case in them yet.
- The investigation is the *identification* layer of the course's case 001 only. The
  trial, the adverse event and the regulatory determination are not in it — see
  `AGENTS.md` §1 for why that gap is real and not an oversight.
- The village fiction is a **proposal awaiting the instructor's approval**, and the
  files that contain it say so at the top.

## Scientific content

Every scientific string in the game is copied from the student-facing page of
`22240-CRISPR-main/exercises/safety/index.html`, Case 001. **That course material is
not part of this repository**, nothing in the build, the tests or the asset tools
reads from outside it, and none of the course's answer keys are in here or may be
reconstructed from what is. Nothing is invented and nothing is added. The provenance is recorded in the header of
`src/content/investigation.ts`, along with the list of things that file deliberately
does not contain.

The village, the villagers and everything any of them says are invented fiction and are
marked as such. They contain no gene, no sequence, no coordinate and no mechanism.

## Tests

```sh
npm test                               # all four of the following, in order:
npm run test:world                     #  63 — the world format, without a browser
npm run test:project                   #  79 — connections, interactions, what notes withhold
npm run test:manifest                  #  27 — the asset manifest and its licence gate
npm run assets:check                   #       the manifest against the files on disk

npm run dev                            # in one terminal
python3 tests/play.py                  # 129 — in another; needs Chrome + websocket-client
python3 tests/editor.py                #  93 — the editor, in the same browser
```

Drives headless Chrome over the DevTools Protocol: loads the village, opens the
laboratory, checks the readout is selectable text and the links go out rather than
analysing, rejects a wrong answer without correcting it, accepts the awkward forms a
student really types, walks the investigator and checks the map blocks where it should.
It fails on any console error.

## Licence

Published to be read, run and taught from; **not** open source. The code is the
author's, the artwork is the author's, and the scientific content belongs to DTU
course 22240. See [LICENSE](LICENSE) — it says plainly what needs asking about.
