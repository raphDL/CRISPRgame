/*
 * THE DEMONSTRATION: three places, two connections, one instrument, one person.
 *
 * This file exists to show that the pieces built in the "world creator to game
 * creator" milestone compose into something you can walk through — and to be a
 * worked example the instructor can take apart in the editor. It is data, like
 * every other file here: `Load the demonstration` in the editor opens it, and
 * every map in it can be edited, saved and exported like any other.
 *
 * What it demonstrates, in the order the milestone asks for it:
 *
 *   1. a small modern laboratory          demo-lab
 *   2. a historical village               demo-village
 *   3. one furnished building interior    demo-cottage
 *   4. a portal between 1 and 2           the standing stones ↔ the arrival pad
 *   5. a door between 2 and 3             the cottage ↔ its inside
 *   6. a placed scientific instrument     the sequencer, which opens the
 *                                         portable laboratory — the SAME panel
 *                                         the case already uses
 *   7. an NPC with approved dialogue      Mother Bruun, borrowed from npcs.ts
 *
 * WHAT IT DOES NOT DO, deliberately
 * ---------------------------------
 * Nothing here is new scientific content. The sequencer names an existing
 * sample id; the archive terminal names one of the investigation's existing
 * tools; the noticeboard names an approved note built from the case brief; the
 * villager is an existing villager and speaks her existing lines. There is no
 * string in this file that a student will read as science, and that is checked
 * by tests/project.mjs rather than left to good intentions. AGENTS.md §4.
 *
 * It also invents no artwork. Every key below is already in the manifest, and
 * the three locations are built out of the harbour, interior and laboratory
 * packs as supplied.
 *
 * ABOUT THE FLOORS
 * ----------------
 * The laboratory and the cottage stand on the quay's cobble terrain, because
 * the supplied packs ship floors as walk-on PROPS rather than as terrain tiles
 * and the cottage's boards happen to be almost exactly two cells across. So the
 * cottage lays boards over the cobble on a two-cell grid, and the laboratory
 * leaves the cobble showing with grates and a pad on top of it. If terrain
 * sheets for an indoor floor are ever drawn, both become one `terrain` row each
 * and the props come out — no engine change either way.
 */

import { MATERIALS } from './quay-scene.ts';
import { asWorld, type World } from './world.ts';
import { projectOf, type Project } from './project.ts';

/** The cells the laboratory and the cottage stand on: cobble, wall to wall. */
const indoors = (w: number, h: number): string[] => Array.from({ length: h }, () => 'c'.repeat(w));

/* ───────────────────────── 1. the laboratory ─────────────────────────
 *
 * Present day, and the only place in the game where the investigator's own
 * equipment lives. The instrument DISPLAYS and EXPORTS — AGENTS.md §2 — so the
 * sequencer opens the portable laboratory and stops there. It does not read the
 * sequence for you and there is no field in the format that could make it.
 */
const LAB: World = asWorld({
  id: 'demo-lab',
  name: 'Field laboratory',
  tileset: 'quay-tiles',
  actor: 'actor-quay',
  tileSize: 64,
  terrain: indoors(14, 10),
  materials: MATERIALS,
  spawn: { x: 7, y: 7 },
  props: [
    /*
     * The floor, one panel per cell.
     *
     * `scale` on the instance, not in the manifest: the supplied panel is 111 px
     * for a 64 px cell, so 0.62 of it is 69 px — a cell wide with a few pixels
     * of overlap, which is what makes the floor continuous rather than gridded.
     * It is the per-instance scale this milestone added, used for the thing it
     * was added for. The manifest keeps the panel at its drawn size, because
     * that is what it is; this map says how big it wants it here.
     */
    ...Array.from({ length: 10 }, (_, y) => Array.from({ length: 14 }, (_, x) => ({
      key: 'l-floor-pale', x, y, scale: 0.62,
    }))).flat(),

    /* the back wall, a plain panel per cell, with two windows let into it */
    ...Array.from({ length: 14 }, (_, x) => ({ key: 'l-wall-plain', x, y: 1 })),
    { key: 'l-window-wide', x: 3, y: 1 },
    { key: 'l-window-wide', x: 9, y: 1 },
    { key: 'l-wall-corner', x: 0, y: 2 },
    { key: 'l-wall-corner', x: 13, y: 2, flip: true },

    /* the bench run along the back, and the cold store at the end of it */
    { key: 'l-bench-drawers', x: 2, y: 3 },
    { key: 'l-bench-reagents', x: 3, y: 3 },
    { key: 'l-bench-ports', x: 4, y: 3 },
    { key: 'l-shelf-reagents', x: 5, y: 2 },
    { key: 'l-freezer', x: 11, y: 3 },
    { key: 'l-fridge-glass', x: 12, y: 3 },

    /*
     * The archive terminal: a screen that tells you what an archive is FOR and
     * gives you the link out to it. The rationale and the URL are the ones
     * already in the investigation's `tools`; this places them, it does not
     * write them.
     */
    {
      key: 'l-screen-plinth',
      x: 1,
      y: 6,
      interact: { kind: 'archive', archive: 'ClinVar', label: 'Look it up' },
    },

    /*
     * The instrument. `readout` opens the portable laboratory on an existing
     * sample — the same panel, the same text, the same copy button as the case
     * has always had. Nothing is interpreted here.
     */
    {
      key: 'l-sequencer',
      x: 6,
      y: 4,
      interact: { kind: 'readout', sample: 'grete-brother', label: 'Read the trace' },
    },
    { key: 'l-thermocycler-small', x: 8, y: 4 },
    { key: 'l-microscope', x: 4, y: 6 },
    { key: 'l-stool-wheeled', x: 4, y: 7 },
    { key: 'l-trolley', x: 9, y: 6 },
    { key: 'l-bin-hazard-yellow', x: 12, y: 6 },

    /* a grate let into the floor, to break the panels up */
    { key: 'l-floor-grate', x: 7, y: 8 },

    /*
     * The way back to 1895. A walk-on pad, so arriving on it cannot put the
     * player inside a solid object, and `travel` rather than `enter` only
     * because the two want different transitions — the connection underneath is
     * the same one the cottage door uses. See Interaction in world.ts.
     */
    {
      key: 'l-pad-round',
      x: 11,
      y: 7,
      interact: {
        kind: 'travel',
        to: { place: 'demo-village', x: 15, y: 9, facing: 'down' },
        effect: 'flash',
        label: 'Step through',
      },
    },
  ],
});

/* ───────────────────────── 2. the village ─────────────────────────
 *
 * Late nineteenth century: grass, a cobbled yard, two houses and the stones on
 * the rise above the shore. The cottage IS the door — the interaction sits on
 * the house itself, so facing its front wall and pressing E goes in. That is
 * why there is no separate door object: a prop's footprint is what you face.
 */
const VILLAGE: World = asWorld({
  id: 'demo-village',
  name: 'Saltvik village',
  tileset: 'quay-tiles',
  actor: 'actor-quay',
  tileSize: 64,
  terrain: [
    'gggggggggggggggggggg',
    'gggggggggggggggggggg',
    'gggggggggggggggggggg',
    'gggggggggggggggggggg',
    'gggggggggggggggggggg',
    'ggggggggggggggggggss',
    'ggggcccccccccggggsss',
    'ggggcccccccccgggssss',
    'ggggcccccccccgggssss',
    'ggggcccccccccgggssss',
    'ggggcccccccccggggsss',
    'ggggcccccccccgggggss',
    'gggggggggggggggggggg',
    'gggggggggggggggggggg',
  ],
  materials: MATERIALS,
  spawn: { x: 8, y: 11 },
  props: [
    {
      key: 'q-house-gabled',
      x: 5,
      y: 5,
      interact: {
        kind: 'enter',
        to: { place: 'demo-cottage', x: 6, y: 8, facing: 'up' },
        label: 'Go inside',
      },
    },
    { key: 'q-house-timbered', x: 11, y: 5 },
    { key: 'q-tree-oak', x: 2, y: 3 },
    { key: 'q-tree-birch', x: 18, y: 3 },
    { key: 'q-bush-flowering', x: 3, y: 10 },
    { key: 'q-barrel-large', x: 10, y: 8 },
    { key: 'q-crate-closed', x: 11, y: 8 },
    { key: 'q-lamp-iron', x: 7, y: 7 },
    { key: 'q-rope-coil', x: 6, y: 10 },

    /*
     * The noticeboard. An `examine` object shows an APPROVED note and can show
     * nothing else: the editor picks an id out of notes.ts, which is built by
     * reading the case rather than by retyping it.
     */
    {
      key: 'q-sign-board',
      x: 9,
      y: 10,
      interact: { kind: 'examine', note: 'brief-0', label: 'Read the notice' },
    },

    /* the other end of the portal: the stones on the sand above the shore */
    {
      key: 'q-rocks',
      x: 15,
      y: 8,
      interact: {
        kind: 'travel',
        to: { place: 'demo-lab', x: 11, y: 8, facing: 'up' },
        effect: 'flash',
        label: 'Step through',
      },
    },
  ],
  /*
   * Mother Bruun, who already exists in npcs.ts and already has lines that were
   * written against the withholding discipline. Placing her here borrows them.
   * There is no field in this file — or in the editor — for a new one.
   */
  npcs: [
    // roam 0 on purpose: borrowing a villager's identity borrows their roaming
    // too, and she is standing at her own door rather than drifting across the
    // yard. It also makes her findable, which matters for a demonstration.
    { sprite: 'folk-goodwife', x: 8, y: 9, facing: 'down', npc: 'midwife', roam: 0 },
  ],
});

/* ───────────────────────── 3. the cottage ─────────────────────────
 *
 * One furnished room, boards laid on a two-cell grid, and a door back out that
 * arrives in front of the house it belongs to — which is what makes the pair
 * bidirectional. "In front of" rather than "on": see returnTripFor in
 * project.ts for why a cell of tolerance is the right test.
 */
const COTTAGE: World = asWorld({
  id: 'demo-cottage',
  name: 'Inside the cottage',
  tileset: 'quay-tiles',
  actor: 'actor-quay',
  tileSize: 64,
  terrain: indoors(12, 9),
  materials: MATERIALS,
  spawn: { x: 6, y: 7 },
  props: [
    /* the boards. Walk-on props, so they sort under everything and block nothing. */
    ...[1, 3, 5, 7, 9, 11].flatMap((x) => [2, 4, 6, 8].map((y) => ({
      key: y === 4 ? 'i-floor-boards-pale' : 'i-floor-boards-wide',
      x,
      y,
      // The boards are 126 x 134 px — almost exactly two cells — so they lay on
      // a two-cell grid with no scaling at all. A board hangs UP and LEFT from
      // its cell (origin 0.5, 1), which is why the rows stop at 8 in a room 9
      // deep; the last column is pulled back half a cell so the run stops at
      // the wall instead of over it.
      ...(x === 11 ? { ox: -0.5 } : {}),
    }))),

    /* the walls, and the chimney breast they are built around */
    ...Array.from({ length: 12 }, (_, x) => ({ key: 'i-wall-single', x, y: 1 })),
    { key: 'i-wall-corner', x: 0, y: 2 },
    { key: 'i-wall-corner', x: 11, y: 2, flip: true },
    { key: 'i-window-curtain', x: 2, y: 1 },
    { key: 'i-window-shutters', x: 9, y: 1 },
    { key: 'i-fireplace', x: 5, y: 2 },
    { key: 'i-cauldron', x: 6, y: 3 },

    /* furniture enough to read as somebody's room */
    { key: 'i-table-laid', x: 3, y: 5 },
    { key: 'i-chair', x: 2, y: 5 },
    { key: 'i-chair', x: 4, y: 5, flip: true },
    { key: 'i-stool', x: 3, y: 6 },
    { key: 'i-bed-red', x: 9, y: 4 },
    { key: 'i-nightstand', x: 10, y: 5 },
    { key: 'i-oil-lamp', x: 10, y: 5, oy: -0.3 },
    { key: 'i-dresser-plates', x: 1, y: 3 },
    { key: 'i-clock-long', x: 8, y: 2 },
    { key: 'i-rug-round', x: 6, y: 6 },
    { key: 'i-crate-apples', x: 11, y: 7 },
    { key: 'i-plant-geranium', x: 2, y: 2 },

    /* the way out */
    {
      key: 'i-door-plank',
      x: 6,
      y: 7,
      interact: {
        kind: 'enter',
        to: { place: 'demo-village', x: 5, y: 6, facing: 'down' },
        label: 'Go out',
      },
    },
  ],
});

/** The three maps, as one project the editor can open. */
export const DEMO_PROJECT: Project = projectOf(
  'Demonstration — three places',
  [VILLAGE, COTTAGE, LAB],
  'demo-village',
);

/** The same three, by id, for `?place=<id>` and for the doors between them. */
export const DEMO_PLACES: Record<string, World> = {
  'demo-village': VILLAGE,
  'demo-cottage': COTTAGE,
  'demo-lab': LAB,
};
