/*
 * Connected worlds and placed interactions, tested without a browser.
 *
 *   npm run test:project
 *
 * Two things are pinned here, and they are the two that are expensive to get
 * wrong:
 *
 *   1. A CONNECTION is consistent across files. A door is a prop in one world
 *      and an arrival cell in another, and the operations that touch both —
 *      duplicate, rename, delete — have to leave the pair making sense. The
 *      failure mode is a black screen in the game and a correct-looking map in
 *      the editor, which is the worst combination to debug.
 *
 *   2. An INTERACTION carries identifiers and never content. That is AGENTS.md
 *      §4, and it is asserted here as a property of the format rather than
 *      trusted to review: the type has no field for prose, and validation
 *      rejects a label long enough to hold a sentence.
 *
 * Node imports the TypeScript directly, stripping the types — which works
 * because tsconfig sets `erasableSyntaxOnly`, so src/content/ contains nothing
 * that has to be compiled rather than deleted.
 */

import {
  INTERACTION_KINDS, KIND_VERBS, LABEL_MAX, asWorld, emptyWorld, validateWorld,
  worldFromJson, worldToJson,
} from '../src/content/world.ts';
import {
  PROJECT_FORMAT, allExits, cloneProject, duplicateWorld, emptyProject, exitsIn,
  freeId, projectFromJson, projectOf, projectToJson, removeWorld, renameWorldId,
  returnTripFor, startWorld, validateProject, worldIn,
} from '../src/content/project.ts';
import { NOTES, noteById } from '../src/content/notes.ts';
import { INVESTIGATION } from '../src/content/investigation.ts';
import { seal, unseal } from '../src/game/systems/answers.ts';
import { QUAY_PLACE } from '../src/content/places.ts';
import { footprintOf, prop as propAsset } from '../src/content/assets.ts';

let ok = 0;
let fail = 0;
const check = (label, cond, extra) => {
  if (cond) { ok += 1; console.log(`pass  ${label}`); }
  else { fail += 1; console.log(`FAIL  ${label}${extra === undefined ? '' : ` -> ${extra}`}`); }
};

/* ───────────────────────── a project to work on ───────────────────────── */

/** A blank map borrowing the quay's legend, which is the only 64 px set there is. */
function blank(id, name, size = 8) {
  const src = QUAY_PLACE;
  const fill = Object.entries(src.materials).find(([, m]) => m.walk)?.[0]
    ?? Object.keys(src.materials)[0];
  return emptyWorld({
    id,
    name,
    size,
    tileSize: src.tileSize,
    tileset: src.tileset,
    actor: src.actor,
    materials: JSON.parse(JSON.stringify(src.materials)),
    fill,
    tileIndex: src.tileIndex,
  });
}

/** A key for a prop that exists, so a test project is also a loadable one. */
const DOOR_KEY = QUAY_PLACE.props[0].key;

function pair() {
  const outside = blank('village', 'The village');
  const inside = blank('cottage', 'A cottage');
  outside.props.push({
    key: DOOR_KEY,
    x: 3,
    y: 4,
    interact: { kind: 'enter', to: { place: 'cottage', x: 2, y: 6, facing: 'up' } },
  });
  inside.props.push({
    key: DOOR_KEY,
    x: 2,
    y: 7,
    interact: { kind: 'enter', to: { place: 'village', x: 3, y: 5, facing: 'down' } },
  });
  return projectOf('Two maps', [outside, inside], 'village');
}

const p = pair();

check('a project of two connected maps is valid', validateProject(p).length === 0, validateProject(p));
check('the format number is pinned', p.format === PROJECT_FORMAT && PROJECT_FORMAT === 1);
check('startWorld honours `start`', startWorld(p).id === 'village');
check('startWorld falls back to the first map',
  startWorld({ ...p, start: undefined }).id === 'village');
check('worldIn finds a map by id', worldIn(p, 'cottage')?.name === 'A cottage');
check('worldIn returns null for a map that is not there', worldIn(p, 'nowhere') === null);

/* ───────────────────────── exits ───────────────────────── */

check('exitsIn finds the door in a map', exitsIn(worldIn(p, 'village')).length === 1);
check('allExits finds both ends', allExits(p).length === 2);
check('an exit records which map it is IN and which prop it is',
  allExits(p).every((e) => worldIn(p, e.from).props[e.prop].interact.to.place === e.to.place));
check('only `enter` and `travel` count as exits',
  (() => {
    const q = cloneProject(p);
    const w = worldIn(q, 'village');
    for (const kind of ['examine', 'talk', 'sample', 'readout', 'document', 'archive']) {
      w.props.push({ key: DOOR_KEY, x: 1, y: 1, interact: { kind, note: 'brief-0' } });
    }
    return exitsIn(w).length === 1;
  })());

check('a door with a way back is paired',
  returnTripFor(p, allExits(p)[0]) !== null);
check('the pairing is mutual',
  returnTripFor(p, allExits(p)[1]) !== null);
check('"within one cell" is what counts as a way back, because a door lands you '
  + 'in front of itself',
  (() => {
    const q = cloneProject(p);
    // The cottage's way out arrives two cells from the village door: too far.
    worldIn(q, 'cottage').props[0].interact.to.y = 7;
    return returnTripFor(q, allExits(q)[0]) === null;
  })());
check('an exit to a map that is not in the project has no way back',
  (() => {
    const q = cloneProject(p);
    worldIn(q, 'village').props[0].interact.to.place = 'nowhere';
    return returnTripFor(q, allExits(q)[0]) === null;
  })());

/* ───────────────────────── a portal is a door ───────────────────────── */

check('a temporal portal is the same connection with an effect on it',
  (() => {
    const q = cloneProject(p);
    const w = worldIn(q, 'village');
    w.props.push({
      key: DOOR_KEY,
      x: 6,
      y: 6,
      interact: { kind: 'travel', to: { place: 'cottage', x: 1, y: 1 }, effect: 'flash' },
    });
    const made = exitsIn(w).find((e) => e.kind === 'travel');
    return validateProject(q).length === 0 && made && made.to.place === 'cottage';
  })());
check('an effect that is not one of the three is rejected',
  (() => {
    const w = blank('x', 'x');
    w.props.push({
      key: DOOR_KEY, x: 1, y: 1, interact: { kind: 'travel', to: { place: 'x', x: 0, y: 0 }, effect: 'wobble' },
    });
    return validateWorld(w).some((m) => /effect/.test(m));
  })());

/* ───────────────────────── what only a project can catch ───────────────────────── */

check('a door to a map that is not in the project is reported',
  (() => {
    const q = cloneProject(p);
    worldIn(q, 'village').props[0].interact.to.place = 'laboratory';
    return validateProject(q).some((m) => /not in this project/.test(m));
  })());
check('an arrival cell outside the map it arrives in is reported',
  (() => {
    const q = cloneProject(p);
    worldIn(q, 'village').props[0].interact.to.x = 99;
    return validateProject(q).some((m) => /outside cottage/.test(m));
  })());
check('two maps sharing an id are reported',
  (() => {
    const q = cloneProject(p);
    q.worlds[1].id = 'village';
    return validateProject(q).some((m) => /share the id/.test(m));
  })());
check('a `start` naming no map is reported',
  validateProject({ ...p, start: 'ghost' }).some((m) => /start names/.test(m)));
check('a project with no maps is reported', validateProject({ ...p, worlds: [] }).length > 0);
check('a project that is not an object at all is reported',
  validateProject(null).length > 0 && validateProject('x').length > 0);
check('an arrival on a cell you cannot stand on is NOT an error, because a '
  + 'half-built map is normal and the game clears a space on arrival',
  validateProject(p).length === 0);

/* ───────────────────────── duplicate, rename, delete ───────────────────────── */

check('duplicating a map gives it a free id',
  duplicateWorld(p, 'cottage').worlds.map((w) => w.id).join(',') === 'village,cottage,a-cottage-copy');
check('a duplicate’s doors that pointed AT ITSELF follow the copy',
  (() => {
    const q = cloneProject(p);
    // give the cottage a door to itself, as a trapdoor would be
    worldIn(q, 'cottage').props.push({
      key: DOOR_KEY, x: 5, y: 5, interact: { kind: 'enter', to: { place: 'cottage', x: 1, y: 1 } },
    });
    const copy = duplicateWorld(q, 'cottage').worlds.at(-1);
    return copy.props[1].interact.to.place === copy.id;
  })());
check('and its doors to OTHER maps are left alone, because a copy of the cottage '
  + 'still wants the one village that exists',
  duplicateWorld(p, 'cottage').worlds.at(-1).props[0].interact.to.place === 'village');
check('duplicating does not touch the original project',
  (() => {
    const before = projectToJson(p);
    duplicateWorld(p, 'cottage');
    return projectToJson(p) === before;
  })());
check('duplicating twice gives two different ids',
  (() => {
    const once = duplicateWorld(p, 'cottage', 'Inside');
    const twice = duplicateWorld(once, 'cottage', 'Inside');
    const ids = twice.worlds.map((w) => w.id);
    return new Set(ids).size === ids.length;
  })());
check('freeId derives an id from a name and never collides',
  freeId(p, 'The Village') === 'the-village' && freeId(p, 'village') === 'village-2');
check('freeId survives a name with nothing usable in it', freeId(p, '!!!') === 'map');

check('renaming a map follows every door that pointed at it',
  (() => {
    const q = renameWorldId(p, 'cottage', 'bruun-cottage');
    return worldIn(q, 'village').props[0].interact.to.place === 'bruun-cottage'
      && validateProject(q).length === 0;
  })());
check('renaming the start map moves `start` with it',
  renameWorldId(p, 'village', 'quay-village').start === 'quay-village');
check('renaming to the same id changes nothing',
  projectToJson(renameWorldId(p, 'village', 'village')) === projectToJson(p));

check('deleting a map leaves the doors that led to it, and they are reported, '
  + 'rather than guessing where the author meant them to go',
  (() => {
    const q = removeWorld(p, 'cottage');
    return q.worlds.length === 1
      && validateProject(q).some((m) => /not in this project/.test(m));
  })());
check('deleting the start map moves the start', removeWorld(p, 'village').start === 'cottage');
check('deleting the last map is refused', removeWorld(emptyProject('one', blank('a', 'A')), 'a').worlds.length === 1);

/* ───────────────────────── the file ───────────────────────── */

const trip = projectFromJson(projectToJson(p));
check('a project survives a JSON round trip', 'project' in trip);
check('and comes back identical', JSON.stringify(trip.project) === JSON.stringify(p));
check('a project file that is not JSON is rejected with a reason',
  'errors' in projectFromJson('{nope'));
check('a project file that is JSON but not a project is rejected',
  'errors' in projectFromJson('{"format":1}'));
check('cloneProject is a deep copy',
  (() => {
    const q = cloneProject(p);
    q.worlds[0].props[0].interact.to.x = 99;
    return worldIn(p, 'village').props[0].interact.to.x === 2;
  })());
check('one map lifted out of a project is still a complete world',
  validateWorld(worldIn(p, 'cottage')).length === 0);
check('a world carrying an interaction survives a JSON round trip',
  (() => {
    const got = worldFromJson(worldToJson(worldIn(p, 'village')));
    return 'world' in got && got.world.props[0].interact.kind === 'enter';
  })());

/* ───────────────────────── interactions, as a format ───────────────────────── */

check('every kind has a default verb, so a placed object is never prompt-less',
  INTERACTION_KINDS.every((k) => typeof KIND_VERBS[k] === 'string')
  && Object.keys(KIND_VERBS).length === INTERACTION_KINDS.length);
check('`none` has no verb, because it is not interactive', KIND_VERBS.none === '');

const withInteract = (interact) => {
  const w = blank('x', 'x');
  w.props.push({ key: DOOR_KEY, x: 1, y: 1, interact });
  return validateWorld(w);
};

check('a kind that is not in the closed list is rejected',
  withInteract({ kind: 'teleport-and-explain' }).some((m) => /kind/.test(m)));
check('`enter` with no destination is rejected',
  withInteract({ kind: 'enter' }).some((m) => /destination|to/.test(m)));
check('a destination with no place is rejected',
  withInteract({ kind: 'enter', to: { x: 1, y: 1 } }).length > 0);
check('a destination outside its own map is a PROJECT problem, not a world one, '
  + 'because one world cannot know how big another is',
  withInteract({ kind: 'enter', to: { place: 'elsewhere', x: 500, y: 500 } }).length === 0);
check('a facing that is not one of the four is rejected',
  withInteract({ kind: 'enter', to: { place: 'x', x: 0, y: 0, facing: 'widdershins' } }).length > 0);

check(`a prompt longer than ${LABEL_MAX} characters is rejected, because a verb `
  + 'cannot carry a finding',
  withInteract({ kind: 'examine', note: 'brief-0', label: 'x'.repeat(LABEL_MAX + 1) })
    .some((m) => /label/.test(m)));
check('a prompt of exactly the cap is accepted',
  withInteract({ kind: 'examine', note: 'brief-0', label: 'x'.repeat(LABEL_MAX) }).length === 0);

check('the format has NO field for prose anywhere in an interaction',
  (() => {
    const json = JSON.stringify(worldIn(p, 'village'));
    // Every key an interaction may carry, and not one of them is free text.
    const allowed = new Set(['kind', 'to', 'effect', 'note', 'npc', 'sample',
      'document', 'archive', 'label', 'place', 'x', 'y', 'facing']);
    const used = new Set();
    const walk = (it) => {
      for (const [k, v] of Object.entries(it)) {
        used.add(k);
        if (v && typeof v === 'object') walk(v);
      }
    };
    walk(JSON.parse(json).props[0].interact);
    return [...used].every((k) => allowed.has(k));
  })());

check('an id that names nothing is NOT a world-level error, because world.ts '
  + 'must not depend on which case is loaded',
  withInteract({ kind: 'examine', note: 'no-such-note' }).length === 0);

/* ───────────────────────── the approved notes ───────────────────────── */

check('there are notes to place', NOTES.length > 0);
check('every note has a stable id and some text',
  NOTES.every((n) => n.id && n.text && n.summary && n.group));
check('note ids are unique', new Set(NOTES.map((n) => n.id)).size === NOTES.length);
check('noteById finds one, and nothing for a name that is not there',
  noteById(NOTES[0].id)?.text === NOTES[0].text && noteById('ghost') === null
  && noteById(undefined) === null);
check('every note is text that already exists in the investigation, verbatim',
  (() => {
    const approved = new Set([
      ...INVESTIGATION.brief,
      ...INVESTIGATION.samples.map((s) => s.provenance),
      ...INVESTIGATION.tools.map((t) => t.why),
    ]);
    return NOTES.every((n) => approved.has(n.text));
  })());
check('the case’s CONCLUSION is not placeable, because an examinable barrel '
  + 'that reads out the finding is the answer key nailed to a wall',
  !NOTES.some((n) => n.text === INVESTIGATION.conclusion));
check('no finding’s reward text is placeable, because out of order it is a hint',
  !NOTES.some((n) => INVESTIGATION.findings.some((f) => f.sealed === n.text)));
/*
 * The text that states an answer is SEALED, not written out. Its plain form is
 * the instructor's, kept outside the repository, so these checks cannot name
 * it; they check its shape instead: no plain field, and ciphertext that a
 * wrong answer does not open.
 */
check('no finding carries its reward text in plain form',
  INVESTIGATION.findings.every((f) => !('onCorrect' in f)
    && typeof f.sealed === 'string' && /^[A-Za-z0-9+/]+=*$/.test(f.sealed) && f.sealed.length > 40));
check('nor does the conclusion',
  typeof INVESTIGATION.conclusion === 'string' && /^[A-Za-z0-9+/]+=*$/.test(INVESTIGATION.conclusion));
check('a wrong answer does not open a sealed finding',
  (await Promise.all(INVESTIGATION.findings.map((f) => unseal(f.sealed, 'GGG')))).every((t) => t === null));
check('and sealing round-trips under the right key and only that key',
  await (async () => {
    const sealed = await seal('a test sentence', 'XYZ');
    return (await unseal(sealed, 'XYZ')) === 'a test sentence' && (await unseal(sealed, 'XYY')) === null;
  })());
check('no finding’s question is placeable either',
  !NOTES.some((n) => INVESTIGATION.findings.some((f) => f.prompt === n.text)));

/* ───────────────────────── per-instance placement ───────────────────────── */

check('an instance may be made smaller',
  (() => {
    const w = blank('x', 'x');
    w.props.push({ key: DOOR_KEY, x: 1, y: 1, scale: 0.5 });
    return validateWorld(w).length === 0;
  })());
check('an instance may NOT be magnified past the size its artwork was drawn for',
  (() => {
    const w = blank('x', 'x');
    w.props.push({ key: DOOR_KEY, x: 1, y: 1, scale: 2 });
    return validateWorld(w).some((m) => /scale/.test(m));
  })());
check('a scale of zero or less is rejected',
  (() => {
    const w = blank('x', 'x');
    w.props.push({ key: DOOR_KEY, x: 1, y: 1, scale: 0 });
    return validateWorld(w).some((m) => /scale/.test(m));
  })());
check('a render-order nudge must be a number',
  (() => {
    const w = blank('x', 'x');
    w.props.push({ key: DOOR_KEY, x: 1, y: 1, depth: 'front' });
    return validateWorld(w).some((m) => /depth|order/.test(m));
  })());

const sample = propAsset(DOOR_KEY);
check('a prop’s footprint is the manifest’s, unscaled',
  footprintOf(sample, { x: 0, y: 0 }).length === sample.collision.length);
check('a shrunk prop blocks fewer cells, but never none, so it cannot become a '
  + 'thing you walk through by accident',
  (() => {
    const small = footprintOf(sample, { x: 0, y: 0, scale: 0.25 });
    return small.length >= 1 && small.length <= sample.collision.length;
  })());
check('a footprint is the manifest’s offsets, moved to the prop’s cell',
  JSON.stringify(footprintOf(sample, { x: 4, y: 6 }))
  === JSON.stringify(sample.collision.map(([dx, dy]) => [4 + dx, 6 + dy])));

/* ───────────────────────── the demonstration, if it is shipped ───────────────────────── */

let demo = null;
try {
  ({ DEMO_PROJECT: demo } = await import('../src/content/demo.ts'));
} catch { /* not shipped yet */ }

if (demo) {
  check('the shipped demonstration project is valid', validateProject(demo).length === 0,
    validateProject(demo));
  check('it has the three locations the milestone asks for', demo.worlds.length >= 3);
  check('every map in it is a valid world on its own',
    demo.worlds.every((w) => validateWorld(asWorld(w)).length === 0));
  check('it connects the laboratory and the village with a portal',
    allExits(demo).some((e) => e.kind === 'travel'));
  check('and the village and the interior with a door',
    allExits(demo).some((e) => e.kind === 'enter'));
  check('every connection in it goes both ways',
    allExits(demo).every((e) => returnTripFor(demo, e)));
  check('it places an instrument that opens the existing laboratory interface',
    demo.worlds.some((w) => w.props.some((q) => q.interact?.kind === 'readout'
      || q.interact?.kind === 'sample')));
  check('every sample it names exists in the investigation',
    demo.worlds.every((w) => w.props.every((q) => !q.interact?.sample
      || INVESTIGATION.samples.some((sm) => sm.id === q.interact.sample))));
  check('every note it names is an approved one',
    demo.worlds.every((w) => w.props.every((q) => !q.interact?.note
      || noteById(q.interact.note))));
  check('it stands a villager who already has approved lines',
    demo.worlds.some((w) => (w.npcs ?? []).some((n) => n.npc)));
}

console.log(`\n${ok} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
