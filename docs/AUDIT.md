# Audit — gameplay, UI and UX

*10 December 2026, after `e5cb03e`; revised the same day once the instructor
confirmed that the supplied art is the main design. Written before the stories are
built, so that they are built on a game that plays well.*

**Method.** The game and the editor were played in headless Chromium at
1366 × 768, 1920 × 1080 and as an iPhone 13 (390 × 844, touch), from the dev
server and from a production build served out of a subdirectory, the way
GitHub Pages serves it. All four suites were run before and after the changes:
Node 63 + 79 + 27 plus the asset check, browser 138 (was 129) and 93. Every
finding below was seen in the browser; the few marked *(code)* were read from
the source instead.

Everything in §3 and §4 is a **recommendation**. The ones that touch content,
assessment or scope are marked **instructor** and are not for an agent to
settle (AGENTS.md §8).

---

## 1. Summary

**The main design is the supplied third-party art**: the quay and the three
demonstration maps, built from `danish-harbour`, `old-world-interior` and
`field-laboratory`. That's the instructor's direction (10 December 2026). The
generated 16 px village is placeholder. The investigation still lives in the
placeholder village, so most of what a student does today happens in the art
that won't ship. §3.0 is about closing that gap; the rest of the audit applies
to both worlds.

The engine is in good shape: it runs clean, the asset pipeline is
disciplined, the editor is genuinely usable, and the withholding rules are
enforced in code and tests. What the game lacks is **a reason to walk around**.

- **The village doesn't feed the investigation.** The sample is in the
  laboratory from the first second. The brief says *"Take a sample"*, but
  nothing in the village can be sampled, and the save's `took` list is written
  by the demo map and read by nothing. A student can solve the whole case
  without leaving the spawn point: L, copy, ClinVar, N, type three answers.
- **The world doesn't answer the player.** Solving a finding changes nothing
  outside the notebook: no villager reacts, nothing opens, nothing is marked.
  `bus.emit('solved')` has no listener.
- **Interactions were broken in small ways that add up.** See §2. Each one
  alone is minor, but together they made talking to people — the only thing
  to do in the village — feel unreliable.
- **Phones could not play it**: two of the five HUD buttons were off-screen,
  and there was no way to press E.
- **The answers were in the bundle in plain text**, in the success messages
  stored next to the hashes. Now sealed. See §3.1.

---

## 2. Fixed in this pass

Small, unambiguous defects: each is an implementation fault, not a design
choice. Each has a regression assertion in `tests/play.py` unless noted.

| | what was wrong | fix |
|---|---|---|
| 1 | **"Press E again for more" did nothing.** With a panel open, the world ignored E and so did the interface, so the hint named a key that didn't work. You had to close the box and press E again to get each line. | E or Space with someone speaking shows their next line; after the last line it closes the box. The key event is stopped so the same press can't reopen it. `src/ui/ui.ts` |
| 2 | **Clicking a person walked you to them and stopped.** The code comment said it "starts the conversation"; it didn't. | The click remembers who it was for, and arriving beside them starts the conversation. Any key, click or panel cancels it. `WorldScene.ts` |
| 3 | **Villagers walked onto the player's tile**, and kept wandering mid-conversation, sometimes into the player. `canStand` checked walls and other villagers, not the player. | Wandering excludes the player's tile, and nobody wanders while a panel is open. |
| 4 | **L and N opened their panels but didn't close them.** | The key that opens a panel closes it. |
| 5 | **Tab in the notebook flipped the camera behind it** instead of moving to the Record button, so the notebook couldn't be used from the keyboard. | With a panel open, Tab belongs to the browser. |
| 6 | **On a phone, Laboratory and Notebook were off the right edge** and unreachable; there was no E key; the controls line described a keyboard. | The HUD wraps on narrow screens, the prompt can be tapped (it *is* E on touch), and a touch screen gets its own controls line. Checked as an iPhone 13; no assertion, as the suites don't emulate touch. |
| 7 | **Nothing showed while 11 MB of art loaded**: about 9 s of empty page at 12 Mbit/s. | A loading bar. On first visit the case brief also covers most of the wait. |
| 8 | **The main design was walked through at half size.** The walk view insisted on 24 × 15 cells being visible. At 64 px that's 1536 × 960, larger than nearly every browser window, so on a 1366 × 768 laptop, and even on a full-HD screen once the browser's toolbars are subtracted, the supplied art was shown at 0.5. | The walk view keeps the art at 1:1 while a 12 × 8 cell neighbourhood fits, and the camera follows. A phone now gets 0.5 with the camera following, instead of 0.25 showing the whole map as a postage stamp. `WorldScene.zoomFor` |
| 9 | **Grey bands hung off the right of the 64 px maps.** The rain and mist were clipped to the map using `camera.scrollX`, which only equals the view's left edge at zoom 1, and the 64 px maps were the only ones drawn below it. | Clipped with `camera.worldView` and drawn where the view is. `systems/weather.ts` |
| 10 | **The browser suites only ran on macOS** (hard-coded Chrome path). | `$CHROME`, then the usual macOS and Linux locations; `--no-sandbox` when running as root. |

---

## 3. Recommendations, by priority

### 3.0 The main design: making the supplied-art world the game

Played at 1366 × 768, 1920 × 1080 and on a phone: `?place=demo-lab`,
`demo-village`, `demo-cottage`, `quay`.

1. **The player looks like a villager.** **instructor, artwork** In every 64 px
   place the investigator is drawn with `quay-actor.png` ("white coif, brown
   dress, cream apron"). In `demo-village` the player and Mother Bruun are two
   nearly identical women in a cobbled square, and nothing says which one you
   are. The premise is *an investigator with modern equipment in a village
   that has none*, and the one figure who should look out of place doesn't.
   This is the most important missing piece of art: **one investigator sheet**
   in the pack's style, the same layout as `quay-actor.png` (64 × 96 frames,
   seven columns, four rows down/left/right/up, column 0 standing), plus a
   48 × 48 portrait if the investigator ever appears in a dialogue box. Under
   STYLE_GUIDE §12 an agent may not draw it.
2. **The game opens in the placeholder.** **instructor** `index.html` with no
   `?place=` is the generated village, and that's where the case, the six
   villagers and the six buildings are. The supplied-art world has three small
   maps (14 × 10, 20 × 14, 12 × 9), one person and five interactive objects;
   the quay has none at all. The work is to rebuild Saltvik in the supplied
   kit with the editor: the harbour, the six households, the church, Ingeborg's
   fields. Put the existing villagers in it (the editor borrows their approved
   lines), place the sample, the register and the instrument, then make it the
   default place. That's content and map work, no engine change (AGENTS.md
   §6). It's the natural first milestone of the story work.
3. **Nothing shows what can be used.** **(code)** Among 225 props, the five that
   do something look the same as the rest; you find them by standing in front
   of them. In the 16 px village that was tolerable because there were few
   objects. In a dense 64 px scene it isn't. A small marker (a soft outline,
   or a glint when the player is within two cells) is engine work in
   `WorldScene` that every map would get for free.
4. **The cobble shows its grid.** The quay's cobble repeats per cell with a
   visible seam in the demonstration square. That's decision A1 (authored
   borders versus generated stencils, STYLE_GUIDE §16), and it shows most
   where the main design is most seen.
5. **Text written for the old village.** The controls line says "for the whole
   village" inside the laboratory and the cottage, and the case brief opens on
   every map. Both should come from the place being shown.

### 3.1 Before students see the public URL

**A. The answers were readable in the published JavaScript.** **Done, 10
December 2026, with the instructor's agreement.**

The three expected answers were stored hashed, but each finding's success
message sat beside its hash in plain text and spelled its answer out, and so
did the conclusion. Searching the bundle turned up all three answers.

They are now **sealed**: AES-GCM via WebCrypto, keyed on SHA-256 of a fixed
label and the normalised answer (the conclusion on all three answers
together). The right answer opens its own message; nothing readable sits in
the bundle, and the hashes are unchanged. `tools/seal.mjs` produces the sealed
strings from a plain-text file the instructor keeps outside the repository,
checking each answer against its hash first; `--check` confirms the strings in
`investigation.ts` still open. The examples in AGENTS.md and the code comments
were changed to values that aren't the real answers.

What it doesn't cover, so nobody overestimates it:

- **The repository is public, and its history keeps every earlier version**,
  including the plain messages in `investigation.ts` up to `1f7a4aa`. Anyone
  who finds the repository can read them there. **The instructor accepts
  this (10 December 2026): the repository stays public.** Nobody should
  rewrite history or make it private on this account.
- **The tests type the real answers**, because they have to prove those are
  accepted (`tests/play.py`, `tests/browser.py`).
- **It is a speed bump.** There are 64 codons; a student who writes a script
  can try them all, exactly as the tests do. The aim is that the answer is
  never in plain sight, not that it can't be found.

**B. The editor is public at `editor.html`.** You asked for this. It can't
write dialogue or scientific text (AGENTS.md §4) and it isn't linked from the
game, so the risk is low. But a student who finds it can play-test any map
they make, and both share one origin and one LocalStorage. Worth knowing;
nothing to change.

### 3.2 Gameplay — the loop

The design rule is *the world gives the mystery, the tools give the evidence,
the student does the reasoning*. Today the world gives the mystery only in
dialogue, and the evidence arrives without being looked for.

1. **Make the sample something you take.** **instructor** Start the
   laboratory empty ("No samples yet"). The swab comes from a person or place
   in the village: from Halvard's daughter, with Halvard's consent, as a
   conversation step. The engine already has it: `sample` interactions,
   `save.took`, and the lab can filter on `took`. That makes walking and
   talking the gate to the science, without the game interpreting anything.
2. **Fix the naming mismatch.** **instructor** The sample's id is
   `grete-brother`, its label is *"the smith's daughter"*, Halvard says he has
   a daughter of seven, and Grete talks about *her brother* being always
   inside. Whose swab is it? The answer decides who the player must find.
3. **Keep promises the dialogue makes.** **instructor** Pastor Lind says *"The
   register is in the church… Read it if it serves you."* There's no register
   to read. Either an `examine` note in the church (text from you) or a
   different line. A promise the game doesn't keep teaches the student to stop
   listening.
4. **Let the world react to findings.** A villager line, a lit window or a
   door that opens once a finding is recorded, keyed on `solved` (the event
   already fires). It must react to the *fact* of a finding, never restate its
   content. **instructor** for any new line.
5. **A case log of what's left to do, not what to think.** The notebook could
   list open threads that are navigational, not scientific: "Spoken to 2 of 6",
   "Sample: not taken", "Findings: 1 of 3 recorded". It tells the student
   where they are without telling them anything about CFTR. Low risk; worth
   doing with the first story.
6. **Interiors are empty.** Six enterable buildings and nobody inside. The
   editor can now place villagers and interactive objects; furnishing them is
   content work, not engine work.
7. **The demonstration maps have the better art and no case.** HANDOFF §4
   already names this as the next milestone.

### 3.3 UI

1. **The opening brief shows on every map**, including the quay and the
   demonstration lab, where "Mother Bruun can tell you…" has no referent. Tie
   the brief to the place that holds the case.
2. **The controls line never goes away** and covers the bottom row of the map.
   Fade it once the player has walked and spoken; bring it back from a `?`
   button.
3. **The HUD sits on top of the map** with no backing on a wrapped second row
   (phone). A solid bar on narrow screens, or reserve its height.
4. **The laboratory repeats in the notebook.** Samples appear in both, the
   notebook copy without copy buttons. Give the notebook a one-line link back
   to the instrument instead, or give it the copy buttons too.
5. **"Sound on" before any sound plays.** The label shows the setting, but
   audio can't start until the first gesture. Minor; "Sound: on" with a muted
   icon until the context starts would be honest.
6. **Answer feedback is one line of small text.** "Not that. Check it against
   the archives." is right in tone; it should be more visible (the field
   border, a brief shake) so a student isn't left unsure whether Record did
   anything.

### 3.4 UX and accessibility

1. **No reset.** Progress lives in LocalStorage with no way to start again
   short of clearing site data. A teacher demonstrating it twice needs one.
   Put it in the notebook, behind a confirm.
2. **Tab outside a panel is still the overview key**, so the HUD buttons
   can't be reached from the keyboard. Consider `O` for overview and leave Tab
   to the browser.
3. *(code)* **Panels don't trap focus**, and closing one doesn't return focus to what
   opened it.
4. *(code)* **No `prefers-reduced-motion`** handling for the camera fades and weather.
5. **Firefox and Safari are still unverified** (HANDOFF §4). Now that there's a
   public URL, test one real iPad and one Firefox before a class uses it.

### 3.5 Performance

1. **Everything loads up front**: every place's art, about 11 MB, before the
   first frame. A student opening the village downloads the quay, the harbour,
   the demonstration interiors and 165 editor-only props. Load per place
   (`BootScene` for the shared kit, the rest on first visit). About 9 s at
   12 Mbit/s today.
2. **One 1.3 MB script** (Phaser plus the content). Gzipped it's 350 kB;
   splitting Phaser into its own chunk would let it cache across deploys.

### 3.6 The editor

The editor came through well. It loaded, placed, exported and play-tested
from the production build in a subdirectory, with no console errors. Notes:

1. **A help overlay.** The five-minute version in `docs/EDITOR.md` isn't
   reachable from the tool. A `?` that shows it would help a colleague who
   opens the public URL cold.
2. **Drafts live in one browser.** Fine for one author; say so in the UI so
   nobody loses a map by switching laptops. Export is the save.

---

## 4. Decisions this audit asks for

| # | question | see |
|---|---|---|
| ~~D1~~ | Encrypt the success messages and the conclusion so the answers aren't in the bundle? **Done**, 10 December 2026. | §3.1 A |
| **D2** | Should the sample be taken in the village, and from whom: the smith's daughter or Grete's brother? | §3.2 1–2 |
| **D3** | The church register: a readable note (your text), or a different line for Pastor Lind? | §3.2 3 |
| **D4** | May the world react to a recorded finding, and with what lines? | §3.2 4 |
| **D5** | An investigator sheet in the supplied style: can it be commissioned or drawn? It's the one piece of art the main design can't do without. | §3.0 1 |
| **D6** | Rebuild Saltvik and the case in the supplied kit and make it the default place, as the first story milestone? | §3.0 2 |
