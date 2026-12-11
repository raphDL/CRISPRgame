# Handoff — where SALTWATER stands

*Written 8 December 2026, at commit `552b186`, as the project moves to GitHub.*

This is the document to read after `AGENTS.md` and before touching anything: what
exists, what it cost to learn, what is deliberately unfinished, and what the next
piece of work probably is. It records the things that are **not** derivable from
the code — decisions, rejected directions, and the reasons behind constraints that
otherwise look arbitrary.

---

## 1. What exists

A playable top-down investigation game, plus a local world editor, built in eleven
milestones. Every one of them is a single commit with a long message; `git log` is
a usable history of the reasoning, not just of the diffs.

| | what it is | state |
|---|---|---|
| **The village** | 32 × 32 tiles at 16 px, six enterable buildings, six villagers, day/night, weather, synthesised audio, a portable laboratory and a notebook | playable, generated art |
| **The quay** | the same engine at 64 px, built entirely from the instructor's supplied artwork | playable |
| **The harbour** | a 32 px prototype | **art direction rejected** (STYLE_GUIDE §10) and kept on purpose, as the comparison |
| **The demonstration** | three connected maps — a modern laboratory, a historical village, a furnished cottage — with a portal, a door, an instrument and a villager | playable, `?place=demo-village` |
| **The world editor** | paint terrain, place 225 supplied props and any of the cast (ten Danish and nineteen Imperial Russian people supplied at 64 px, seven generated at 16 px), give an object one of nine interactions, connect maps, play-test | working; published beside the game at `editor.html` since 10 December 2026, still excluded from `npm run build` |
| **The investigation** | case 001's *identification* layer: three structured findings against hashed answers, plus unscored free prose | one case |

### Running it

```sh
npm install
npm run dev          # the game        → http://localhost:5173
npm run editor       # the world editor → /editor.html
npm run build        # the student build; emits index.html only, never the editor
```

Node **22.6 or newer** is required — not for the game, but for the test suites and
the asset tools, which import TypeScript directly and rely on native type
stripping. Developed on Node 26.

The PNGs under `public/assets/` are committed, so a fresh clone runs without any
asset step. `npm run assets` redraws the generated art; `npm run assets:slice`
re-cuts every supplied sheet from the masters in `docs/references/`. Neither is
needed to play.

### Testing

```sh
npm test                    # world 63, project 83, manifest 27, and the manifest
                            # against the files on disk. No browser needed.

npm run dev                 # in one terminal, then:
python3 tests/play.py       # 141 assertions in headless Chrome
python3 tests/editor.py     #  93 assertions, same browser
```

The browser suites need Chrome and `pip install websocket-client`; they drive it
over the DevTools Protocol and fail on **any** console error. They are the only
thing that can honestly say the game works — see AGENTS.md §8.

---

## 2. What was learned

The long version is the numbered list in `STYLE_GUIDE.md`, now fifty entries, each
one a mistake that was actually made. These are the themes worth carrying into any
new session:

- **The withholding discipline is the project's most fragile asset.** What the
  course deliberately does *not* tell a student is the whole exercise. It is why
  the editor has no text box, why `src/content/notes.ts` is *built* by reading the
  investigation rather than retyped, and why a friendly villager is a security
  risk. AGENTS.md §4, STYLE_GUIDE rule 46.
- **Supplied artwork beats clever code.** The walk was stiff because the sheet drew
  three poses, not because the engine was wrong; the fix was asking for frames.
  The same lesson had already been learnt about terrain and props. STYLE_GUIDE §12
  and §18.
- **Numbers that must agree have to be derived, not typed twice.** The walk's frame
  rate comes from the step duration; the fringe masks come from one stencil set;
  `notes.ts` comes from the investigation. Anything typed in two places drifts, and
  the drift is always invisible until it is embarrassing.
- **Content must never require an engine change.** A new map, character, prop or
  investigation is a file in `src/content/`. If it is not, the format is wrong.
  This has held for eleven milestones and is the reason the editor was possible.
- **Hand the instructor evidence, not an argument.** Open art questions are settled
  by generating a picture of both options and stopping —
  `node tools/compare-terrain.mjs` is the pattern. STYLE_GUIDE rule 47.
- **A test that cannot see a console error is not a test.** Most real breakage in
  this project showed up as a warning in the browser, not as a failed assertion.

---

## 3. Open decisions — the instructor's, not the agent's

Nothing below should be settled by an agent acting alone. AGENTS.md §9 holds the
canonical table; this is the same list with the context an agent would otherwise
have to reconstruct.

| # | question | where the evidence is |
|---|---|---|
| **V1** | The project name. `saltwater` is a working directory name an agent chose, never an approved title. | — |
| **V2** | Mother Bruun's folk saying: historically attested, but not in the course material, so it is fiction and marked as a proposal. | `src/content/npcs.ts` |
| **V3** | Whether the regulatory layer — sponsor, dossier, determination — ever reaches a nineteenth-century village, and in what form. The gap is the premise and cannot be papered over. | AGENTS.md §1 |
| **V4** | Whether the older `clinical-hold/` project is retired. It holds the only authored copy of case 001's full text. **It is not in this repository.** | outside the repo |
| **A1** | Authored terrain boundaries. The supplied coastal sheet has hand-drawn border strips and corner pieces; they are sliced but deliberately unused, because the game composes boundaries from generated stencils instead. | `docs/shots/terrain-boundaries.png`, STYLE_GUIDE §16 |
| **A2** | Three characters still walk on the old three-pose sheet (`folk-strawhat`, `folk-elder`, `folk-maid`); the other seven were redrawn. Matching them means new artwork. | STYLE_GUIDE §18 |

---

## 4. What is deliberately unfinished

- **One investigation, one case, its identification layer only.** The trial, the
  adverse event and the determination are not in it, by design.
- **The village's own art is generated placeholder**, drawn in code. The quay and
  the demonstration maps use the supplied artwork, **which is the main design**
  (instructor, 10 December 2026). Both styles ship for now; they are not mixed in
  one map. Moving the case into the supplied-art world is the open work:
  docs/AUDIT.md §3.0.
- **The Imperial Russian art (11 December 2026) is only half in.** Nineteen
  characters are cut and placeable in the editor; the four building and prop
  sheets are masters in docs/references and not cut yet. The copies supplied
  were reduced WebP files; the villagers come out a quarter short of the cast
  for that reason. Where the setting goes in the story is the instructor's call.
  See docs/references/README.md.
- **Interiors are sparse** and nobody stands in them.
- **Tested in headless Chrome only.** Firefox and Safari are unverified.
- **The editor is published, but not part of the game.** Since 10 December 2026
  the Pages site carries it at `editor.html` (the instructor's decision), built
  by `npm run build:editor`. `npm run build` still emits `index.html` alone, and
  the suites assert that the editor is absent from it. It is a tool for the instructor, not a feature
  of the game.

**[docs/AUDIT.md](AUDIT.md)** (10 December 2026) is a play-through audit of
gameplay, UI and UX: what was fixed, what is recommended, and four decisions
it needs from the instructor. Read it before planning the stories.

A reasonable next milestone, if one is wanted: put the demonstration's three maps
to actual use — the investigation currently lives in the generated village, and
the supplied-art maps have no case in them yet. That is a content job, not an
engine job, which is the point.

---

## 5. Things a clone will not tell you

- **The course material is not in this repository and must not be.** Everything
  scientific in the game was copied from the student-facing page of
  `22240-CRISPR-main/exercises/safety/index.html` (case 001) while that folder sat
  beside this one. Provenance is recorded in the header of
  `src/content/investigation.ts`. The `_keys/` directory — answer keys, and the
  per-case notes on what each page withholds — **never ships**, and nothing in the
  build, the tests or the asset tools reads from outside this repository. To work
  on scientific content again, put the course folder back at
  `../22240-CRISPR-main` and keep it read-only.
- **All artwork in `public/assets/third-party/` was produced by the repository
  owner** and approved by them on 7 December 2026, not bought or downloaded. Each
  pack carries a licence file beside it recording that, and `src/content/assets.ts`
  gates every file on an `approved: true` flag. An agent may not add to it.
- **The masters live in `docs/references/`** and every slice is derived from them:
  edit the sheet, not the slice, then re-run `npm run assets:slice`.
- **`assets.lock.json` is how hand-painted work survives the generators.** They
  refuse to overwrite a PNG whose hash has changed.
- **Commits so far were authored as `raphael@raphael-2.local`**, a local hostname
  address, so GitHub will not link them to an account. Future commits can be
  attached to yours with `git config user.email you@example.com` (GitHub's
  `@users.noreply.github.com` address works if you would rather not publish a real
  one). Rewriting the existing history is possible but not worth it.

---

## 6. Starting a new agent session

Say what you want in the shape the codebase is organised in — a file and a rule —
and it will land. AGENTS.md §7 has a table of "to add X, do Y" and a list of
prompts that work. The first instruction to any new agent should be:

> Read `AGENTS.md`, then `docs/HANDOFF.md`, then tell me what you think the state
> of the project is before you change anything.

If the answer comes back without mentioning the withholding discipline, the agent
has not read enough.

---

## 7. Appendix: GitHub, and the public site

The repository is `raphDL/CRISPRgame`, default branch `main`. Its siblings on
the author's machine — the course material, the older `clinical-hold/` project
and a scratch `prompt.txt` — are **not** in it and should stay out.

`.github/workflows/pages.yml` builds and tests on every push to `main` and
publishes the site:

| | |
|---|---|
| the game | `https://raphdl.github.io/CRISPRgame/` |
| the world editor | `https://raphdl.github.io/CRISPRgame/editor.html` |
| any place directly | `…/CRISPRgame/?place=quay`, `?place=demo-village`, … |

It needs one setting, once: **Settings → Pages → Source: GitHub Actions.**
Until then the deploy job fails; re-run it afterwards. To stop publishing
without editing the workflow, add the Actions variable
**`PUBLISH_TO_PAGES` = `false`**.

The site is `npm run build:editor`. The student build, `npm run build`, still
emits the game alone, and the workflow fails if it ever emits the editor.

Before the first push, consider `git config user.email` — see §5.
