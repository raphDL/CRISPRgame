# AGENTS.md — SALTWATER

**Project:** a CRISPR investigation game for DTU course 22240.
**Instructor and scientific director:** the repository owner. He owns the science; the
agent owns the implementation.
**Read this file before doing anything else in this repository.**
Then read **[docs/HANDOFF.md](docs/HANDOFF.md)**: where the project stands, what
was learnt building it, and which questions are the instructor's to answer.

---

## 1. What this is

A top-down pixel-art RPG. The player is a scientific investigator with modern equipment,
working in a village that does not have any. They walk, talk to people, take samples,
read them on a portable laboratory, and go to the real public archives to find out what
the readings mean.

The guiding principle, and the reason the project exists:

> **The world provides the mystery. Real scientific tools provide the evidence.
> The student provides the reasoning.**

### The setting, and the problem with it

The village is late nineteenth century. The science is present-day and comes from a
contemporary course about gene editing. That gap is deliberate — it is the premise —
but it is also the project's standing risk, and it was adopted knowingly:

- The course's three safety cases are **modern clinical-trial investigations**. None of
  them can happen in 1895. Only the *identification* layer of a case travels back.
- Therefore: the village supplies the **stakes** (an inherited illness nobody here can
  name) and the investigator's instruments supply the **reading**. The regulatory
  layer — a sponsor, a dossier, a determination — has no nineteenth-century form and
  must not be forced into one.
- Everything invented to bridge the gap is fiction and is **marked as a proposal**. See
  §4.

## 2. Hard constraints

Not negotiable without the instructor's explicit say-so.

- **Phaser 3 + TypeScript + Vite.** Approved on 6 December 2026, replacing an earlier
  no-build rule. A build step is now allowed; `npm install` is now required.
- **Deploys to GitHub Pages in a subdirectory.** `vite.config.ts` sets `base: './'`.
  **Never write a path starting with `/`.** Check this before every deploy; it is the
  single setting that silently breaks hosting.
- **No backend, no database, no API keys, no student accounts, no AI service at
  runtime.** Progress lives in LocalStorage and nothing is transmitted anywhere.
- **The game must not do the student's science.** No internal BLAST, no alignment, no
  sequence interpretation, no answer-generating assistant. The portable laboratory
  *displays and exports*; the student leaves for ClinVar, Ensembl, UCSC and Benchling
  and comes back with findings. A progress bar that ends in a verdict is the exact
  thing this rule exists to forbid.
- **Never invent scientific content.** No sequence, coordinate, accession, clinical
  value or mechanism that is not in `../22240-CRISPR-main/` or explicitly approved.
  New scientific content is marked `STATUS: PROPOSAL — awaiting instructor approval`.
- **No network at runtime** except links the student clicks, which open in a new tab.
- **Do not push to any remote or change GitHub settings** unless told to. Local git only.
- **Do not modify `../22240-CRISPR-main/`.** Read-only reference material.
- **Artwork is supplied, not generated.** As of 7 December 2026 the agent does not
  purchase, download or import third-party assets, and does not extend the
  procedural art generators. It prepares the intake, says exactly what is needed,
  and stops. Every third-party file needs a `PACKS` entry, a licence file in the
  repository, and the instructor's `approved: true`. See STYLE_GUIDE §12.

## 3. Anything scientific is DOM text, never pixels

A coordinate the student cannot select is a coordinate they cannot paste into ClinVar.

- The village is a canvas. **Everything else is HTML on top of it.**
- Sequences, coordinates and accessions are real text at 15px or more, with
  `user-select: all` and a copy button.
- Nothing a student might need to carry elsewhere is ever drawn into the canvas.

This is why `src/game/systems/bus.ts` exists: it is the only channel between the two,
so neither imports the other.

## 4. The withholding discipline

`../22240-CRISPR-main/_keys/safety/case-00N/INSTRUCTOR_NOTES.md` records, per case,
exactly what the student page deliberately does *not* say. **This is the single most
important thing to preserve.**

Case 001 does not state the editor's activity window, does not say the editor acts on
more than one base, never uses the word *bystander*, and does not give CFTR's length.
An earlier draft of that page leaked the finding through an annotation and it was
removed on purpose.

**Atmosphere must not become a leak channel.** A villager who says the wrong helpful
thing destroys a case as thoroughly as printing the answer key. This is why the
world editor can place a villager but cannot write one a line — see §6. Every line in
`src/content/npcs.ts` was written against this rule and must be re-checked against it
whenever it changes. Before adding any text to any case, check it against that case's
`INSTRUCTOR_NOTES.md`.

Nothing from `_keys/` ships. No figure showing a BLAST result or a Benchling off-target
panel ships.

## 5. Answer checking

- Gated on **structured facts only** — a codon, an exon number, an accession. Never on
  free prose.
- Tolerant of the forms a student actually types: `exon 4`, `4`, `exon 4 of 14`;
  `GCA`, `gca`, `5'-GCA-3'`. See `src/game/systems/answers.ts`. (Examples here
  and in code comments are never a case's real answers.)
- Text that **states** an answer — what a finding says once solved, a case's
  conclusion — is **sealed**: encrypted under the answer and opened in the
  browser only once it is typed. Its plain form is the instructor's and stays
  out of this repository. `tools/seal.mjs` writes the sealed strings.
- Expected values stored **hashed**. A static site cannot hide its own logic — this is
  a speed bump, not security, and the exercise is formative rather than an exam.
- A wrong answer is **rejected and not corrected**. No "close", no hints, no reveal.
- **Free prose is recorded and never scored.** The game must never tell a student their
  reasoning is right.

## 6. Architecture

```
tools/            asset generators. Run with `npm run assets`.
  check-assets.mjs  `npm run assets:check` — the manifest against the files on disk
  png.mjs           a minimal PNG writer over node:zlib, and a pixel canvas
  make-tiles.mjs    the 16×16 tileset; tile index order is a contract
  make-actors.mjs   4-direction walk sheets, one per costume
  make-portraits.mjs 48×48 dialogue portraits
  make-assets.mjs   writes public/assets/*.png AND src/content/tile-index.ts
  sheet.mjs         shared: de-fringe, find objects, cut them out
  terrain.mjs       shared: downscale, make a tile wrap, stencil fringes
  slice-pack.mjs    the harbour objects          } `npm run assets:slice`
  slice-terrain.mjs quay-tiles + three characters} re-cuts every supplied
  slice-characters.mjs the other seven, who walk  } sheet from the masters
  slice-coast.mjs   coast-tiles                  } in docs/references/
  slice-objects.mjs the interior and lab packs   } in docs/references/
  compare-terrain.mjs  the stencil boundaries beside the sheet's authored
                    border pieces, as one PNG. Changes nothing; §8 decision.
  make-prop-manifest.mjs  writes src/content/assets-{interior,lab}.ts
  guard.mjs         refuses to overwrite a PNG that has been edited by hand

assets.lock.json  sha-256 of every generated file as the generator last wrote it.
                  This is how hand-painted art survives `npm run assets`.

public/assets/    generated PNGs. Ordinary images: open them, paint over them,
                  keep the dimensions and frame order, and the game will not notice.
                  Once you have, the generator leaves them alone until you pass
                  `npm run assets -- --force`.

src/content/      DATA ONLY. No logic, no imports from src/game.
  palette.ts        every colour in the game
  assets.ts         THE ASSET MANIFEST. Every file, its size, frames, origin,
                    collision, depth and animation. `source: 'authored'` means the
                    generators must not write it, --force included.
  world.ts          THE WORLD FORMAT. One shape, read by the game and the editor.
                    Also the interaction a placed object may carry: identifiers
                    only, plus a 24-character verb. No prose. See §4.
  project.ts        SEVERAL WORLDS that know about each other, and the only
                    checks one world cannot make: does that door's map exist,
                    and is its arrival cell inside it.
  notes.ts          The approved notes an `examine` object may show. BUILT by
                    reading investigation.ts, so nothing is retyped and nothing
                    can drift. What it withholds is listed at the top of it.
  demo.ts           The three demonstration maps — laboratory, village, cottage
                    — with a portal, a door, an instrument and a villager.
  assets-interior.ts GENERATED. 74 cottage-interior props. Do not edit.
  assets-lab.ts     GENERATED. 91 field-laboratory props. SCENERY, see §3.
  places.ts         the places that ship, by id. `?place=<id>` opens one, and a
                    project staged by the editor is consulted first.
  harbour.ts        the 32 px prototype scene: materials, props, composition
  quay.ts           the quay's specification, shopping list and acceptance tests
  quay-scene.ts     the 64 px quay: materials by frame number, props, composition
  village.ts        the 32×32 ground and props as character art, plus the spawn
  buildings.ts      one row per building: where it stands, its kit, its windows
  interiors.ts      one 13×10 room per building
  npcs.ts           who is in the village and what they say
  investigation.ts  the case: samples, findings, hashed answers, outbound tools
  tile-index.ts     GENERATED. Do not edit.
  portrait-index.ts GENERATED. Do not edit.

src/game/         the engine. Knows nothing about CFTR or the nineteenth century.
  scenes/BootScene.ts   loading and the animation table
  scenes/WorldScene.ts  the village and every interior, in one scene
  systems/maps.ts       character art → tiles and a passability grid
  systems/buildings.ts  stamps a building's courses, with the right anchors
  systems/terrain.ts    materials → tiles, and the fringes between them
  systems/answers.ts    normalisation and hashed checking
  systems/motion.ts     the walk: cadence, frame rates, turning, breathing
  systems/clock.ts      day and night
  systems/weather.ts    fronts of rain and sea fog, passing over minutes
  systems/audio.ts      synthesised ambience and melody; no audio files, no library
  systems/bus.ts        the canvas ↔ DOM channel

src/ui/           the DOM interface: dialogue, laboratory, notebook.

src/editor/       THE WORLD EDITOR. `npm run editor`. Not in the student build
                  (`npm run build`); published beside it by `build:editor`.
  atlas.ts          the asset manifest, loaded as canvases, grouped by category
  render.ts         a world on a 2D canvas, through the game's own terrain code
  state.ts          the document: undo, redo, the local draft
  main.ts           the tools and the wiring
```

See **docs/EDITOR.md** for the workflow, the file format and what the editor
deliberately will not edit.

The editor can place a person on a map and attach an **existing** villager's
identity to them, which borrows that villager's already-approved lines. It has no
field for writing a new line, and `WorldNpc` in `world.ts` has nowhere to keep
one. That is §4, not scope: a tool that could type atmosphere into a world could
leak a case. `npm run test:world` and `tests/editor.py` both assert the absence.

The same rule holds for objects. An object can be given one of nine
interactions, and every one of them names an identifier that already exists — a
note in `notes.ts`, a villager in `npcs.ts`, a sample or an archive in the
investigation. The only free text is the verb on the prompt, capped at 24
characters by `LABEL_MAX` and by `validateWorld`. There is no textarea anywhere
in the editor; `tests/editor.py` and `npm run test:project` assert it.

### The rule that keeps it modular

**Adding content must never mean editing the engine.** A new village, a new character,
a new instrument or a new investigation is a new file in `src/content/` and nothing
else. If a piece of content needs an engine change, the content format is wrong — say
so rather than special-casing it.

See also **STYLE_GUIDE.md**: palette, tile and sprite dimensions, perspective,
shadows, animation conventions, and the list of art mistakes this project has already
made once.

## 7. How to extend it

| To add | Do this |
|---|---|
| **A character** | Ten supplied 64 px actor sheets are already in the manifest (`actor-folk-*`, `actor-quay`). To add a PERSON, append to `NPCS` in `src/content/npcs.ts`. To stand an existing one somewhere else, place them in the editor and pick them from the **who** list — that borrows their approved lines rather than writing new ones.  For a new look, add a costume to `tools/make-actors.mjs` and a portrait to `make-portraits.mjs`, then `npm run assets`. |
| **A building** | A kit in `HOUSE_STYLES` (`tools/make-tiles.mjs`) + `npm run assets`, a row in `BUILDINGS` (`src/content/buildings.ts`), and a room under the same `id` in `interiors.ts`. The engine stamps the courses and derives the door; nothing in `src/game/` changes. |
| **A tile** | Add a painter to `tools/make-tiles.mjs` and **append** it to `TILES` — never reorder, or every existing map scrambles. Run `npm run assets`. |
| **A prop** (anything bigger than a tile) | A painter in `tools/make-harbour.mjs`, an entry in `PROPS` in `src/content/assets.ts` giving its size, origin, collision and depth, and one line in a scene's `PLACEMENTS`. Nothing in `src/game/` changes. |
| **Hand-drawn artwork** | Draw it to the manifest's dimensions, drop it in `public/assets/`, set that entry's `source` to `'authored'`. The generators will not touch it, `--force` included. |
| **A place** | Build it in the editor (`npm run editor`), export the JSON into `src/content/`, and add one line to `PLACES` in `src/content/places.ts`. Nothing in `src/game/` changes. Hand-writing one as a `.ts` works too — same object; see `quay-scene.ts`. |
| **Several connected places** | A project in the editor: a map each, a door or portal between them, **Export**. Save it in `src/content/` and spread its worlds into `PLACES`, as `demo.ts` does. Every map a door can name has to be there. |
| **A thing to press E at** | Give the object an interaction in the editor. If it should show something new, that something is a new entry in `src/content/notes.ts` (approved text, copied from the case) or a new sample in the investigation — not a new field. |
| **A third-party pack** | `public/assets/third-party/<id>/` with its licence file beside it, a `PACKS` entry, assets with `source: 'third-party'` and `pack: '<id>'`, then `npm run assets:check`. The instructor sets `approved`. See that folder's README. |
| **A terrain material** | An entry in the scene's `MATERIALS` with a priority, plus `<name>Edge0..15` and `<name>Corner0..3` fringe tiles in the tileset. See STYLE_GUIDE §10. |
| **An investigation** | A new file shaped like `src/content/investigation.ts`. Compute hashes with `node -e "console.log(require('crypto').createHash('sha256').update('ANSWER').digest('hex'))"` (of the NORMALISED answer). Seal what each finding says once solved, and the conclusion, with `node tools/seal.mjs <plaintext.json>`; keep that file out of the repository. |
| **An instrument** | A readout block in the investigation's `samples`, and a link in `tools`. It displays; it does not interpret. |
| **A historical period** | A palette in `palette.ts` and a tileset variant. The engine does not know what century it is. |
| **A decoration** | A painter in `make-tiles.mjs`, appended to `TILES`, then one line in `OBJECT_LEGEND` giving its character, whether it blocks, and its `anchor`. Nothing in `src/game/` changes. |
| **An environmental effect** | Four consecutive tiles named `thing0..thing3`, `animate: 'thing'` in the legend, and one line in `FAMILY` in `WorldScene.ts` saying how fast it runs. |
| **Something that lights up at night** | `night: 'tileWhenLit'` in the legend, and `glow: <radius multiplier>` if it should throw light on the ground. |

### Prompts that work on this codebase

The layout above is meant to make a change nameable in one sentence. These are the
shapes that work:

- *"Redraw the barrel in `tools/make-tiles.mjs`: taller, with three iron hoops instead
  of two. Keep it within 16×16 and to the three-tone rule. Run `npm run assets`."*
- *"Give the smith a leather cap in `COSTUMES` in `tools/make-actors.mjs`, and the same
  cap in his portrait."*
- *"Move the church to the north-west corner of `src/content/village.ts` and put the
  harbour on the east edge. Keep every door reachable."*
- *"Add a market stall: a tile, a legend entry with anchor 1, and three of them along
  the east side of the square."*
- *"Add a `seagull` effect: four tiles, an animate family, scattered over the quay."*

A prompt that names a file and a rule from STYLE_GUIDE.md will land. A prompt that says
"make the village look better" will not.

## 8. Working practice

- One feature at a time. The game runs after every milestone.
- **Do not claim something works unless it has been tested in a browser.** Label
  unverified work as such. Check the console.
- Make low-risk implementation decisions independently. **Ask the instructor** before
  changing scientific content, learning objectives, expected interpretations,
  assessment criteria, major art direction, scope, or deployment.
- Challenge designs that add complexity without educational value.
- Report per milestone: what was built, which files changed, how to run it, what passed
  or failed, known limitations, decisions needed, next task.
- Local git commits, focused and reversible.

## 9. Open decisions

| # | Decision | Status |
|---|---|---|
| V1 | The project name. `saltwater` is a working directory name chosen by the agent, not an approved title. | **Open** |
| V2 | The folk saying in Mother Bruun's dialogue. Historically attested, but not in the course material, so it is a proposal. | **Open** |
| V3 | Whether the regulatory layer (sponsor, dossier, determination) ever reaches the village, and in what form. | **Open** |
| V4 | Whether `clinical-hold/` is retired or kept. It holds the only authored version of case 001's full text, and it is **not in this repository**. | **Open** |
| A1 | Authored terrain boundaries. The coastal sheet's hand-drawn border strips and corner pieces are sliced but deliberately unused; the game composes boundaries from generated stencils. `node tools/compare-terrain.mjs` writes the comparison. | **Open** — STYLE_GUIDE §16 |
| D00 | The main art direction is the supplied third-party artwork (the quay and the demonstration packs). The generated 16 px village is placeholder. | **Decided** 10 December 2026, by the instructor. |
| D0 | Publishing the world editor beside the game, at `editor.html` on the Pages site. | **Decided** 10 December 2026, by the instructor. `npm run build` still excludes it. |
| D1 | Answers readable in the published bundle: the text that states them is now sealed. | **Done** 10 December 2026 — docs/AUDIT.md §3.1 A |
| D1b | The repository is public, so its history and tests show the answers to anyone who looks there. | **Accepted** 10 December 2026, by the instructor. The repository stays public. |
| D2–D6 | The questions raised by the gameplay audit: where the sample is taken, the church register, the world reacting to findings, an investigator sheet in the supplied style, and rebuilding Saltvik in the supplied kit. | **Open** — docs/AUDIT.md §4 |
| A2 | Three of the ten supplied characters (`folk-strawhat`, `folk-elder`, `folk-maid`) still walk on the three-pose sheet and are visibly stiffer than the seven redrawn on 7 December 2026. Matching them needs artwork. | **Open** — STYLE_GUIDE §18 |
