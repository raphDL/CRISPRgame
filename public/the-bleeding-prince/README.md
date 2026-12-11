# The Bleeding Prince

A standalone scientific detective mission for the SALTWATER / 22240 CRISPR game.
Imperial Russia, 1912: a modern geneticist with a door into the past investigates
Tsarevich Alexei's bleeding, engineers a cure, and uncovers who turned that cure
into a crisis.

It is **self-contained**: a static, no-build ES-module app living entirely in
`public/the-bleeding-prince/`. It imports nothing from the base game and the base
game imports nothing from it, so it cannot break the existing village/quay game.
Because it lives under `public/`, Vite serves it in dev and copies it verbatim
into both production builds, so it works on GitHub Pages with no workflow change.

## Launch

```bash
npm run dev           # from the repo root
```

- Mission: **http://localhost:5173/the-bleeding-prince/**
- Dev mode: add `?dev=1`, or press the backtick key `` ` `` in-game, to jump
  between acts, inspect evidence/samples/flags and reset.

On the deployed site it is at `…/<repo>/the-bleeding-prince/` (it ships inside
`dist/` and `dist-editor/`).

## What is playable now

- **Acts I and II are fully playable** with placeholder scientific datasets:
  get inside, meet Alexei and Alexandra, collect blood, BLAST the FASTA to find
  the gene, align the family to find the three candidate SNPs, pursue any of the
  **three Act II routes** (archives / graveyard / servants' gossip) to the
  healthy maternal relative, identify the pathogenic variant and name the
  disease.
- **Acts III–VII are scaffolded and reachable end-to-end**: the mentor's
  Socratic authorisation, guide-RNA submission, the Act IV editing-results false
  lead, Act V RNA-seq + Drug X + toxicology, Act VI forensic match, and Act VII
  confrontation with a branching ending and a historical debrief. Their content
  is deliberately lighter than I/II and is where we iterate next.

## Architecture

Content is data; the engine is dumb. You can rewrite the whole story without
touching a line of engine code.

```
public/the-bleeding-prince/
  index.html            page shell (six overlay layers + scene)
  mission.css           two-world theme (1912 candlelight / modern lab)
  engine/               the dumb parts — know shapes, not story
    bus.js              tiny event bus
    state.js            persistent state (localStorage), flags/evidence/samples
    dom.js              el()/mount() helpers, no framework
    effects.js          apply a dialogue/hotspot effect to state (one place)
    dialogue.js         walks a conversation graph
    render.js           draws the current location + top bar + drawer
    lab.js              the modern-lab panels (the player's instruments)
    science.js          answer checking (hashed), FASTA generation, download
    devmode.js          act-jumps, inspector, reset  (also used by the test)
    main.js             boot + progression + ending + test API
  content/              the story — edit these freely
    acts.js             7 acts: brief, objective hint, complete(save) condition
    locations.js        9 historical locations + the lab, hotspots, unlock gates
    characters.js       cast metadata (identity only; lines live in dialogue/)
    dialogue/index.js   every conversation, as data
    evidence.js         evidence items, each with a second later meaning
    samples.js          samples + genotype logic (NOT shown in UI)
    puzzles.js          structured puzzles, hashed accepted answers
    tools.js            links to the REAL external tools (BLAST/Ensembl/Benchling)
    hints.js            progressive, mentor-delivered hints (opt-in)
    endings.js          the Act VII choice + historical debrief
  data/                 placeholder dataset docs (fasta/, rnaseq/)
  tests/smoke.cjs       headless route/deadlock + full-playthrough test
```

### How progression works (and why it can't deadlock)

Each act in `content/acts.js` has a pure `complete(save)` function. `computeAct`
unlocks the highest act whose predecessors are all complete. Act II's completion
needs the healthy-relative control sample, which **any** of the three routes
provides (`sm-relative` from A/B, `sm-guard` from C) — no route is required and
none blocks another. `tests/smoke.cjs` drives each route and asserts the variant
puzzle becomes solvable and every later act stays reachable to an ending.

```bash
# with the dev server running:
node public/the-bleeding-prince/tests/smoke.cjs
```

## Editing the mission

- **Change a line of dialogue:** `content/dialogue/index.js`. Nodes are
  `{ speaker, text, choices|next, effects }`. `effects` may set a `flag`, a
  `route`, add a `note`, or record an `ending`.
- **Add a location / hotspot:** `content/locations.js`. Hotspots are `look`
  (adds evidence + shows text), `sample` (adds a sample), `travel`, or `action`
  (applies effects). `unlock(save)` gates the room; `reveal(save)` gates a
  hotspot, so a revisited room can show something new.
- **Add or change a puzzle answer:** `content/puzzles.js`. Answers are stored as
  SHA-256 hashes of the normalised string (lowercase, non-alphanumerics → space).
  Regenerate a hash with:
  ```bash
  node -e "const n=s=>s.toLowerCase().replace(/[^a-z0-9]+/g,' ').trim();\
  console.log(require('crypto').createHash('sha256').update(n(process.argv[1])).digest('hex'))" "your answer"
  ```
- **Swap placeholder art:** backdrops are CSS gradients keyed by class in
  `mission.css` (`.bg-*`); point them at images dropped in `assets/` when final
  art exists.

## Scientific status — READ BEFORE USING WITH STUDENTS

Per the mission brief §8, the datasets here are **clearly-marked placeholders**:

- The real Romanov variant was an **F9 splice-site mutation, c.278-3A>G**. This
  mission uses **three fictional coding SNPs** instead, on purpose, because they
  make the first alignment puzzle tractable. This is documented in
  `content/samples.js` and in the Act VII debrief.
- The FASTA template (`F9_TEMPLATE` in `content/samples.js`) is **not a validated
  human F9 sequence**; it is a placeholder so the BLAST→align pipeline is real.
  Replace it with a verified fragment before classroom use (`data/fasta/README`).
- The crisis mechanism, the "vascular stress response" pathway, **Drug X**, the
  toxin and its flower are **entirely fictional** and are **not** a real
  poisoning or treatment. See `data/rnaseq/README` and the debrief.
- The base-editor / guide-RNA answers encode the mission's simplified correction
  logic, **not a validated therapeutic design**, and should be confirmed by the
  instructor.

The engine never tells a student their *reasoning* is right — only structured
facts are checked, and a wrong answer is rejected, not corrected (the base game's
rule, `engine/science.js`). The genotype table is used internally and **never**
shown in the UI; students reconstruct it from the sequencing files.

## Known gaps / next iterations

- Acts III–VII need their dialogue and interactions fleshed out to the depth of
  I–II; right now they are a correct, playable skeleton.
- Final art: backdrops and portraits are CSS/letters placeholders.
- Real, verified scientific datasets (FASTA, guide RNA, RNA-seq, forensic
  profiles) to replace the placeholders.
- A single consistent nucleotide model between the alignment view and the
  base-editor answer, once the real F9 fragment is chosen.
