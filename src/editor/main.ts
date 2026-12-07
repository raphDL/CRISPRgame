/*
 * The world editor.
 *
 * Four tools, one canvas, and the same world format the game loads. It knows
 * about terrain, props, the spawn and the camera, and deliberately nothing
 * else: no dialogue, no villagers, no scientific content, no scripting. Those
 * belong to the content files and to the instructor, and a tool that could edit
 * them would be a tool that could quietly break the withholding discipline in
 * AGENTS.md §4.
 *
 * Everything it can place comes from the asset manifest through atlas.ts, and
 * everything it draws goes through the game's own terrain system through
 * render.ts. There is no list of assets and no copy of the terrain rules in
 * this file, which is what makes "register new artwork and it appears" true
 * rather than aspirational.
 */

import './editor.css';
import { QUAY_PLACE, PLAYTEST_KEY, PROJECT_KEY } from '../content/places';
import {
  asWorld, cloneWorld, emptyWorld, resizeWorld, validateWorld, worldFromJson, worldToJson,
  FACINGS as WORLD_FACINGS, INTERACTION_KINDS, KIND_VERBS, LABEL_MAX,
  type Destination, type Facing, type Interaction, type InteractionKind,
  type World, type WorldNpc, type WorldProp,
} from '../content/world';
import {
  allExits, duplicateWorld, emptyProject, freeId, projectFromJson, projectToJson,
  removeWorld, renameWorldId, returnTripFor, validateProject, worldIn,
  type Exit, type Project,
} from '../content/project';
import { NOTES } from '../content/notes';
import { DEMO_PROJECT } from '../content/demo';
import { INVESTIGATION } from '../content/investigation';
import { FACINGS, loadAtlas, propCells, type Atlas, type PropEntry } from './atlas';
import {
  draw, fitCamera, pickAt, terrainOf, toWorld,
  type Camera, type Overlays, type Sel,
} from './render';
import { Doc, readDraft } from './state';

type Tool = 'select' | 'paint' | 'place' | 'spawn';

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;

/* ───────────────────────── boot ───────────────────────── */

const canvas = $<HTMLCanvasElement>('canvas');
const ctx = canvas.getContext('2d')!;

let atlas: Atlas;
let doc: Doc;
let cam: Camera = { x: 0, y: 0, zoom: 1 };
let tool: Tool = 'select';
let material = '';
let libraryKey = '';
/** Whether the library selection is a prop or a person. */
let libraryKind: 'p' | 'n' = 'p';
let brush = 1;
let selected: Sel[] = [];

/*
 * Props and people live in two lists, so a selection has to say which. The
 * alternative — one list of everything, with a type tag — would mean the world
 * file carried people inside `props`, and then anything reading props has to
 * know about dialogue. Two lists in the file, one notion of "selected" in the
 * tool.
 */
const listOf = (w: World, k: 'p' | 'n'): Array<WorldProp | WorldNpc> => {
  if (k === 'p') return w.props;
  if (!w.npcs) w.npcs = [];
  return w.npcs;
};
const entityAt = (w: World, sel: Sel) => listOf(w, sel.k)[sel.i] as
  (WorldProp & WorldNpc) | undefined;
const sameSel = (a: Sel, b: Sel) => a.k === b.k && a.i === b.i;
let hoverCell: [number, number] | null = null;
let terrainError: string | null = null;

const overlays: Overlays = { grid: true, collision: false, selected: [] };

/**
 * The starting project.
 *
 * Last session's draft if there is a sound one, otherwise a project of one map:
 * a COPY of the quay — not the quay itself, because the editor must never be
 * able to mutate what the game ships. The content files are the source of
 * truth; this is a workbench.
 */
function initialProject(): Project {
  return readDraft() ?? emptyProject('Untitled project', cloneWorld(QUAY_PLACE));
}

async function boot() {
  atlas = await loadAtlas('./');
  doc = new Doc(initialProject());
  doc.on(() => {
    refreshChrome();
    requestRender();
  });
  material = Object.keys(doc.world.materials)[0] ?? '';
  buildMaterials();
  buildLibrary();
  wire();
  resize();
  fit();
  refreshChrome();

  /*
   * A handle for the test harness, the same bargain as `__w` in WorldScene: the
   * editor is one canvas, so what is selected, what the world now looks like and
   * whether undo worked are not observable from the DOM. Read-write, because a
   * test that cannot place an object cannot test placing an object — but nothing
   * in the editor reads it, so it cannot change behaviour by existing.
   */
  (window as unknown as Record<string, unknown>).__ed = {
    get doc() { return doc; },
    get world() { return doc.world; },
    get project() { return doc.project; },
    get current() { return doc.current; },
    get atlas() { return atlas; },
    get selected() { return selected; },
    // A bare number means "the prop at this index", which is what a test that
    // only cares about objects wants to write.
    set selected(v: Array<Sel | number>) {
      selected = v.map((s2) => (typeof s2 === 'number' ? { k: 'p' as const, i: s2 } : s2));
      refreshChrome();
      requestRender();
    },
    get tool() { return tool; },
    get camera() { return cam; },
    setTool,
    fit,
    paint(cells: Array<[number, number]>, ch: string) {
      material = ch;
      strokeBase = cloneWorld(doc.world);
      strokePainted = new Set();
      for (const c of cells) paintAt(c);
      endStroke();
    },
    placePerson(sprite: string, x: number, y: number) {
      libraryKey = sprite;
      libraryKind = 'n';
      placeAt((x + 0.5) * doc.world.tileSize, (y + 0.5) * doc.world.tileSize);
    },
    place(key: string, x: number, y: number) {
      libraryKey = key;
      libraryKind = 'p';
      // the middle of the cell, as a click would be
      placeAt((x + 0.5) * doc.world.tileSize, (y + 0.5) * doc.world.tileSize);
    },
    deleteSelection,
    duplicateSelection,
    /* ── projects, for the connection tests ── */
    selectMap,
    addMap,
    duplicateMap,
    deleteMapNamed(id: string) {
      doc.editProject('delete map', (p) => removeWorld(p, id));
    },
    renameMapTo(to: string, name?: string) {
      const from = doc.current;
      doc.editProject('rename map', (p) => {
        const next = renameWorldId(p, from, to);
        const w = worldIn(next, to);
        if (w && name !== undefined) w.name = name;
        return next;
      });
      doc.select(to);
    },
    /** Give the selected prop (or the one at `i`) an interaction, as the panel would. */
    setInteract(i: number, it: Interaction | null) {
      doc.edit('interaction', (w) => {
        const prop = w.props[i];
        if (!prop) return;
        if (!it || it.kind === 'none') delete prop.interact;
        else prop.interact = it;
      });
    },
    makeReturnTrip,
    exits: () => allExits(doc.project),
    returnTripFor: (e: Exit) => returnTripFor(doc.project, e),
    exportText: () => worldToJson(doc.world),
    exportProjectText: () => projectToJson(doc.project),
    importProjectText: importJson,
    problems: () => validateProject(doc.project),
    /** What is under a point, in world pixels — the hit test the canvas uses. */
    pickAt: (wx: number, wy: number) => pickAt(doc.world, atlas, wx, wy),
    importText: importJson,
    newWorldOfSize(size: number) {
      const src = QUAY_PLACE;
      const fill = Object.entries(src.materials)
        .find(([, m]) => m.walk)?.[0] ?? Object.keys(src.materials)[0];
      doc.replace(emptyWorld({
        id: `village-${size}`,
        name: `New village ${size}x${size}`,
        size,
        tileSize: src.tileSize,
        tileset: src.tileset,
        actor: src.actor,
        materials: JSON.parse(JSON.stringify(src.materials)),
        fill,
        tileIndex: src.tileIndex,
      }));
      selected = [];
      material = fill;
      buildMaterials();
      gridVersion = -1;
      fit();
    },
    /**
     * Stage for play-testing without opening a window.
     *
     * Both keys, exactly as the Play-test button writes them, so a browser test
     * can stage a project here and then load the game in the same tab.
     */
    stageForPlaytest() {
      const w = asWorld({ ...doc.world, id: doc.world.id || 'draft' });
      localStorage.setItem(PROJECT_KEY, projectToJson({ ...doc.project, start: doc.current }));
      localStorage.setItem(PLAYTEST_KEY, worldToJson(w));
      return validateProject(doc.project);
    },
  };
}

/* ───────────────────────── rendering ───────────────────────── */

let pending = false;
let grid = terrainGrid();

function terrainGrid() {
  const r = terrainOf(doc?.world ?? QUAY_PLACE);
  if ('error' in r) { terrainError = r.error; return null; }
  terrainError = null;
  return r.grid;
}

let gridVersion = -1;

function requestRender() {
  if (pending) return;
  pending = true;
  requestAnimationFrame(() => {
    pending = false;
    if (gridVersion !== doc.version) {
      grid = terrainGrid();
      gridVersion = doc.version;
    }
    overlays.selected = selected;
    overlays.brush = tool === 'paint' && hoverCell ? brushCells(hoverCell) : undefined;
    overlays.ghost = tool === 'place' && libraryKey && hoverCell
      ? (libraryKind === 'n'
        ? { key: libraryKey, x: hoverCell[0], y: hoverCell[1] }
        : { key: libraryKey, ...snapTo(hoverCell) })
      : undefined;
    draw(ctx, doc.world, atlas, cam, overlays, grid, dpr);
    updateStatus();
  });
}

let dpr = 1;

function resize() {
  const r = canvas.getBoundingClientRect();
  dpr = Math.min(2, window.devicePixelRatio || 1);
  canvas.width = Math.round(r.width * dpr);
  canvas.height = Math.round(r.height * dpr);
  // The camera and every pointer coordinate are in CSS pixels. `dpr` is handed
  // to draw() and applied there as the base transform; nothing else in the
  // editor knows about device pixels. Mixing the two is how an editor ends up
  // drawing in one place and clicking in another on a retina screen.
  requestRender();
}

function viewport() {
  const r = canvas.getBoundingClientRect();
  return { w: r.width, h: r.height };
}

function fit() {
  const { w, h } = viewport();
  cam = fitCamera(doc.world, w, h);
  requestRender();
}

function zoomBy(factor: number, atScreen?: [number, number]) {
  const { w, h } = viewport();
  const [sx, sy] = atScreen ?? [w / 2, h / 2];
  const [wx, wy] = toWorld(cam, sx, sy);
  cam.zoom = Math.min(8, Math.max(0.05, cam.zoom * factor));
  cam.x = wx - sx / cam.zoom;
  cam.y = wy - sy / cam.zoom;
  requestRender();
}

/* ───────────────────────── the panels ───────────────────────── */

function buildMaterials() {
  const host = $('materials');
  host.replaceChildren();
  const sheet = atlas.sheets.get(doc.world.tileset);
  for (const [ch, m] of Object.entries(doc.world.materials)) {
    const b = document.createElement('button');
    b.className = `swatch${ch === material ? ' on' : ''}`;
    b.title = `${ch} — ${m.tile}${m.walk ? '' : ' (blocks)'}`;
    b.dataset.ch = ch;
    const c = document.createElement('canvas');
    c.width = 44;
    c.height = 44;
    const cc = c.getContext('2d')!;
    cc.imageSmoothingEnabled = false;
    const frame = m.frames?.[0] ?? (doc.world.tileIndex?.[m.tile] ?? -1);
    if (sheet && frame >= 0) {
      const fw = sheet.asset.frame.width;
      const fh = sheet.asset.frame.height;
      const sp = sheet.asset.spacing ?? 0;
      const mg = sheet.asset.margin ?? 0;
      cc.drawImage(
        sheet.image,
        mg + (frame % sheet.columns) * (fw + sp),
        mg + Math.floor(frame / sheet.columns) * (fh + sp),
        fw, fh, 0, 0, 44, 44,
      );
    } else {
      cc.fillStyle = '#2A3340';
      cc.fillRect(0, 0, 44, 44);
    }
    b.append(c);
    const tag = document.createElement('span');
    tag.className = 'tag';
    tag.textContent = ch;
    b.append(tag);
    b.addEventListener('click', () => {
      material = ch;
      setTool('paint');
      buildMaterials();
    });
    host.append(b);
  }
}

function thumbnail(e: PropEntry, box = 54): HTMLCanvasElement {
  const c = document.createElement('canvas');
  // Downscale freely, but only ever magnify by a whole number: the 16 px
  // village characters are a quarter of the thumbnail box, and at 2.25x they
  // would be a blur of a person rather than a small person.
  const fit = Math.min(box / e.frameWidth, box / e.frameHeight);
  const k = fit >= 2 ? Math.floor(fit) : Math.min(fit, 1);
  c.width = Math.max(1, Math.round(e.frameWidth * k));
  c.height = Math.max(1, Math.round(e.frameHeight * k));
  const cc = c.getContext('2d')!;
  cc.imageSmoothingEnabled = false;
  cc.drawImage(e.image, 0, 0, e.frameWidth, e.frameHeight, 0, 0, c.width, c.height);
  return c;
}

function buildLibrary() {
  const host = $('library');
  const q = $<HTMLInputElement>('search').value.trim().toLowerCase();
  host.replaceChildren();
  for (const cat of atlas.categories) {
    const props = q ? cat.props.filter((p) => p.asset.key.toLowerCase().includes(q)) : cat.props;
    if (!props.length) continue;
    const sec = document.createElement('div');
    sec.className = 'cat';
    const h = document.createElement('h3');
    h.textContent = `${cat.name} (${props.length})`;
    sec.append(h);
    const tiles = document.createElement('div');
    tiles.className = 'tiles';
    for (const e of props) {
      const b = document.createElement('button');
      b.className = `tile${e.asset.key === libraryKey ? ' on' : ''}`;
      b.title = `${e.asset.key}\n${e.frameWidth}x${e.frameHeight}px`
        + `${e.asset.scale ? ` at ${e.asset.scale}x` : ''}`
        + `\n${e.asset.collision.length} cell(s) blocked`;
      b.append(thumbnail(e));
      const label = document.createElement('span');
      label.textContent = e.asset.key.replace(/^[qil]-/, '');
      b.append(label);
      b.addEventListener('click', () => {
        libraryKey = e.asset.key;
        libraryKind = 'p';
        setTool('place');
        buildLibrary();
      });
      tiles.append(b);
    }
    sec.append(tiles);
    host.append(sec);
  }
  /*
   * People come last because they are not scenery. They are drawn from the same
   * actor sheets the game animates, so a villager placed here walks and faces
   * the way the game makes them walk and face — the editor is not inventing a
   * second kind of person.
   */
  /*
   * Biggest first, because the real trap here is scale: the supplied cast is
   * 64x96 and the generated village cast is 16x24, and a 16 px person dropped
   * on a 64 px map is a speck. Sorting by height puts the ones that match the
   * quay's artwork at the top, and the tooltip gives the pixel size.
   */
  const people = [...atlas.actors.values()]
    .filter((a) => !q || a.name.toLowerCase().includes(q))
    .sort((a, b2) => b2.frameHeight - a.frameHeight || a.name.localeCompare(b2.name));
  if (people.length) {
    const sec = document.createElement('div');
    sec.className = 'cat';
    const h = document.createElement('h3');
    h.textContent = `People (${people.length})`;
    sec.append(h);
    const tiles = document.createElement('div');
    tiles.className = 'tiles';
    for (const a of people) {
      const b = document.createElement('button');
      b.className = `tile${a.name === libraryKey && libraryKind === 'n' ? ' on' : ''}`;
      b.title = `${a.name}\n${a.frameWidth}x${a.frameHeight}px per frame`
        + '\nstands on one cell; blocks nothing';
      b.append(thumbnail({
        image: a.image, frameWidth: a.frameWidth, frameHeight: a.frameHeight,
      } as PropEntry));
      const label = document.createElement('span');
      label.textContent = a.name;
      b.append(label);
      b.addEventListener('click', () => {
        libraryKey = a.name;
        libraryKind = 'n';
        setTool('place');
        buildLibrary();
      });
      tiles.append(b);
    }
    sec.append(tiles);
    host.append(sec);
  }

  if (!host.childElementCount) {
    const p = document.createElement('p');
    p.className = 'dim';
    p.textContent = q ? 'Nothing matches.' : 'No approved assets in the manifest.';
    host.append(p);
  }
}

function refreshChrome() {
  $<HTMLButtonElement>('undo').disabled = !doc.canUndo;
  $<HTMLButtonElement>('redo').disabled = !doc.canRedo;
  $('dirty').textContent = doc.saved ? '' : 'unsaved';
  buildMaps();
  buildConnections();
  buildInspector();
  buildWorldProps();
  buildProblems();
}

/* ───────────────────────── maps ───────────────────────── */

function button(label: string, title: string, fn: () => void): HTMLButtonElement {
  const b = document.createElement('button');
  b.textContent = label;
  b.title = title;
  b.addEventListener('click', fn);
  return b;
}

/**
 * The project's maps, and which one is open.
 *
 * One list, rebuilt on every change, because the alternative — keeping DOM in
 * step with the project by hand — is how a deleted map goes on being offered as
 * a destination. Rebuilding a dozen rows costs nothing.
 */
function buildMaps() {
  const host = $('maps');
  host.replaceChildren();

  const name = document.createElement('input');
  name.type = 'text';
  name.value = doc.project.name;
  name.addEventListener('change', () => doc.editProject('project name', (p) => {
    p.name = name.value;
  }));
  host.append(field('project', name));

  for (const w of doc.project.worlds) {
    const b = document.createElement('button');
    b.className = `map${w.id === doc.current ? ' on' : ''}`;
    b.title = `${w.width}x${w.height} cells @ ${w.tileSize}px`;
    const label = document.createElement('span');
    label.textContent = w.name || w.id;
    const id = document.createElement('span');
    id.className = 'id';
    id.textContent = w.id;
    b.append(label, id);
    if ((doc.project.start ?? doc.project.worlds[0]?.id) === w.id) {
      const star = document.createElement('span');
      star.className = 'start';
      star.textContent = '· start';
      b.append(star);
    }
    b.addEventListener('click', () => selectMap(w.id));
    host.append(b);
  }

  const acts = $('mapactions');
  acts.replaceChildren(
    button('New map', 'Add another map to this project', newMap),
    button('Duplicate', 'Copy the map on screen', () => duplicateMap()),
    button('Rename', 'Change this map\u2019s name and id, following every door', renameMap),
    button('Delete', 'Remove this map from the project', deleteMap),
    button('Set as start', 'Play-testing opens this map first', () => doc.editProject('start', (p) => {
      p.start = doc.current;
    })),
    button('Load demonstration', 'Open the three demonstration maps as a project', loadDemo),
  );
}

/**
 * Open the shipped demonstration as an editable project.
 *
 * A COPY of it, through the JSON round trip, because the editor must never be
 * able to mutate what the game ships — the same rule as the quay. Editing it and
 * exporting gives a file the instructor can keep; the version in
 * src/content/demo.ts is untouched until somebody edits that file.
 */
function loadDemo() {
  if (!doc.saved && !confirm('Replace everything in this editor with the demonstration?')) return;
  const got = projectFromJson(projectToJson(DEMO_PROJECT));
  if ('errors' in got) {
    alert(`The demonstration project is not loadable:\n\n${got.errors.join('\n')}`);
    return;
  }
  doc.replaceProject(got.project);
  selected = [];
  material = Object.keys(doc.world.materials)[0] ?? '';
  buildMaterials();
  gridVersion = -1;
  fit();
}

function selectMap(id: string) {
  if (id === doc.current) return;
  selected = [];
  doc.select(id);
  material = Object.keys(doc.world.materials)[0] ?? '';
  buildMaterials();
  gridVersion = -1;
  fit();
}

/**
 * A new map in this project.
 *
 * It borrows the OPEN map's cell size, tileset, legend and character rather
 * than always the quay's, because the usual reason to add a map is that the one
 * you are looking at needs an inside — and a 64 px village whose cottage
 * interior came out at 32 px is a mistake you only find after furnishing it.
 */
function newMap(): void {
  const answer = prompt('New map — how many cells across?', '20');
  if (answer === null) return;
  addMap(Math.max(4, Math.min(256, Math.round(Number(answer) || 20))));
}

/**
 * Add a map of a given size. The part of `newMap` with no dialog in it, so the
 * browser tests can drive it — a `prompt()` in a headless tab never answers.
 */
function addMap(size: number, title = `Map ${doc.project.worlds.length + 1}`): World {
  const src = doc.world ?? QUAY_PLACE;
  const fill = Object.entries(src.materials)
    .find(([, m]) => m.walk)?.[0] ?? Object.keys(src.materials)[0];
  const world = emptyWorld({
    id: freeId(doc.project, title),
    name: title,
    size,
    tileSize: src.tileSize,
    tileset: src.tileset,
    actor: src.actor,
    materials: JSON.parse(JSON.stringify(src.materials)),
    fill,
    tileIndex: src.tileIndex,
  });
  doc.editProject('new map', (p) => { p.worlds.push(world); });
  selected = [];
  doc.select(world.id);
  material = fill;
  buildMaterials();
  gridVersion = -1;
  fit();
  return world;
}

function duplicateMap(name?: string) {
  const from = doc.current;
  doc.editProject('duplicate map', (p) => duplicateWorld(p, from, name));
  const made = doc.project.worlds[doc.project.worlds.length - 1];
  if (made) selectMap(made.id);
}

/**
 * Rename the open map, id and all, and follow every door that pointed at it.
 *
 * The id is what other maps store, so this is the one editing action that
 * cannot be done safely in the World panel's id box: see renameWorldId in
 * project.ts for what it has to rewrite.
 */
function renameMap() {
  const w = doc.world;
  const title = prompt('Name for this map:', w.name);
  if (title === null) return;
  const wanted = prompt(
    'Identifier (used by doors; lower case, no spaces):',
    w.id,
  );
  if (wanted === null) return;
  const to = wanted.trim().toLowerCase().replace(/[^a-z0-9-]+/g, '-');
  doc.editProject('rename map', (p) => {
    const next = to && to !== w.id && !worldIn(p, to) ? renameWorldId(p, w.id, to) : p;
    const target = worldIn(next, to && !worldIn(p, to) ? to : w.id);
    if (target) target.name = title;
    return next;
  });
  if (to && to !== w.id) doc.select(to);
  refreshChrome();
  requestRender();
}

function deleteMap() {
  if (doc.project.worlds.length < 2) {
    alert('A project needs at least one map.');
    return;
  }
  const w = doc.world;
  const doors = allExits(doc.project).filter((e) => e.to.place === w.id && e.from !== w.id);
  const warning = doors.length
    ? `\n\n${doors.length} door(s) in other maps lead here. They will be left `
      + 'pointing at a map that no longer exists, and listed under Problems.'
    : '';
  if (!confirm(`Delete "${w.name || w.id}" from this project?${warning}`)) return;
  const id = w.id;
  selected = [];
  doc.editProject('delete map', (p) => removeWorld(p, id));
  gridVersion = -1;
  fit();
}

/* ───────────────────────── connections ───────────────────────── */

/**
 * Every door and portal in the project, both ends shown.
 *
 * The thing worth seeing here is what is MISSING: an exit with no way back is
 * marked one-way, with a button that builds the return trip. Bidirectional
 * connections are two ordinary exits rather than one special object, so the
 * only way to keep them honest is to make the gap visible.
 */
function buildConnections() {
  const host = $('connections');
  host.replaceChildren();
  const exits = allExits(doc.project);
  if (!exits.length) {
    const p = document.createElement('p');
    p.className = 'dim';
    p.textContent = 'None. Give an object the "enter" or "travel" interaction.';
    host.append(p);
    return;
  }
  for (const e of exits) {
    const back = returnTripFor(doc.project, e);
    const row = document.createElement('button');
    row.className = `link${back ? '' : ' one-way'}`;
    row.title = back ? 'Both ways. Click to show this end.' : 'One way. Click to show this end.';
    row.textContent = `${e.from} ${e.x},${e.y} ${back ? '\u2194' : '\u2192'} `
      + `${e.to.place} ${e.to.x},${e.to.y}${e.kind === 'travel' ? '  (portal)' : ''}`;
    row.addEventListener('click', () => {
      selectMap(e.from);
      selected = [{ k: 'p', i: e.prop }];
      refreshChrome();
      requestRender();
    });
    host.append(row);
    if (!back) {
      host.append(button(
        'Make the return trip',
        'Place a matching way back in the destination map',
        () => makeReturnTrip(e),
      ));
    }
  }
}

/**
 * Build the other half of a one-way connection.
 *
 * It places a WALK-ON pad in the destination, on the arrival cell, pointing at
 * the cell in front of the exit it came from. A pad rather than a door picture,
 * because the destination may be a laboratory floor or a cottage rug and there
 * is no object that would be right in all of them — and because a thing you can
 * walk onto cannot block the arrival cell it sits on.
 *
 * The author is expected to move it onto the real door and then swap the
 * artwork. That is a smaller job than working out, by hand, which cell in which
 * map the way back has to name.
 */
function makeReturnTrip(e: Exit) {
  const key = returnPadKey();
  if (!key) {
    alert('No walk-on object in the manifest to use as a pad. '
      + 'Place an object in the destination map and give it the "enter" interaction.');
    return;
  }
  const to: Destination = { place: e.from, x: e.x, y: e.y, facing: 'down' };
  doc.editProject('return trip', (p) => {
    const there = worldIn(p, e.to.place);
    if (!there) return;
    there.props.push({
      key,
      x: Math.max(0, Math.min(there.width - 1, e.to.x)),
      y: Math.max(0, Math.min(there.height - 1, e.to.y)),
      interact: {
        kind: e.kind,
        to,
        ...(e.kind === 'travel' ? { effect: 'flash' as const } : {}),
      },
    });
  });
  selectMap(e.to.place);
  const there = worldIn(doc.project, e.to.place);
  if (there) selected = [{ k: 'p', i: there.props.length - 1 }];
  refreshChrome();
  requestRender();
}

/** A walk-on object to stand a connection on, if the manifest has one. */
function returnPadKey(): string | null {
  for (const e of atlas.props.values()) if (e.asset.ground) return e.asset.key;
  return atlas.props.keys().next().value ?? null;
}

function field(label: string, input: HTMLElement): HTMLElement {
  const d = document.createElement('div');
  d.className = 'field';
  const l = document.createElement('label');
  l.textContent = label;
  d.append(l, input);
  return d;
}

function numberInput(value: number, step: number, onChange: (v: number) => void) {
  const i = document.createElement('input');
  i.type = 'number';
  i.value = String(value);
  i.step = String(step);
  /*
   * A number input renders its value in the browser's locale, so on a machine
   * set to a comma-decimal locale "0.3" is shown as "0,3" — and on some of them
   * that is what comes back out. `Number('0,3')` is NaN, the guard below
   * swallows it, and a nudge silently refuses to change. Accepting both
   * separators costs one replace and removes a bug that only appears on
   * somebody else's computer.
   */
  i.addEventListener('change', () => {
    const v = Number(String(i.value).replace(',', '.'));
    if (Number.isFinite(v)) onChange(v);
    else i.value = String(value);
  });
  return i;
}

function buildInspector() {
  const host = $('inspector');
  host.replaceChildren();
  if (!selected.length) {
    const p = document.createElement('p');
    p.className = 'dim';
    p.textContent = 'Nothing selected.';
    host.append(p);
    return;
  }
  if (selected.length > 1) {
    const p = document.createElement('p');
    p.textContent = `${selected.length} selected.`;
    host.append(p, actions());
    return;
  }
  const sel = selected[0];
  const thing = entityAt(doc.world, sel);
  if (!thing) return;

  const key = document.createElement('div');
  key.className = 'key';
  key.textContent = sel.k === 'n' ? `person · ${thing.sprite}` : thing.key;
  host.append(key);

  host.append(
    field('cell x', numberInput(thing.x, 1, (v) => patch(sel, { x: Math.round(v) }))),
    field('cell y', numberInput(thing.y, 1, (v) => patch(sel, { y: Math.round(v) }))),
  );

  if (sel.k === 'n') {
    buildPersonFields(host, sel, thing as WorldNpc);
  } else {
    buildPropFields(host, sel, thing as WorldProp);
  }
  host.append(actions());
}

function buildPropFields(host: HTMLElement, sel: Sel, p: WorldProp) {
  const e = atlas.props.get(p.key);
  host.append(
    field('nudge x', numberInput(p.ox ?? 0, 0.25, (v) => patch(sel, { ox: v }))),
    field('nudge y', numberInput(p.oy ?? 0, 0.25, (v) => patch(sel, { oy: v }))),
  );
  if (e && e.frames > 1) {
    host.append(field('frame', numberInput(p.frame ?? 0, 1, (v) => patch(sel, {
      frame: Math.max(0, Math.min(e.frames - 1, Math.round(v))),
    }))));
  }
  const flip = document.createElement('input');
  flip.type = 'checkbox';
  flip.checked = !!p.flip;
  flip.addEventListener('change', () => patch(sel, { flip: flip.checked || undefined }));
  host.append(field('flip', flip));

  /*
   * Scale is DOWNWARD ONLY — validateWorld rejects anything above 1 — because
   * the manifest's own scale already states the size the artwork was drawn to
   * be seen at, and magnifying pixel art past 1:1 is the mistake STYLE_GUIDE
   * §12 exists to prevent. Making one crate smaller to sit further back is
   * ordinary set dressing; making one twice the size is a different asset.
   */
  host.append(field('scale', numberInput(p.scale ?? 1, 0.05, (v) => patch(sel, {
    scale: v >= 1 ? undefined : Math.max(0.05, round4(v)),
  }))));
  host.append(field('order', numberInput(p.depth ?? 0, 1, (v) => patch(sel, {
    depth: Math.round(v) || undefined,
  }))));

  if (e) {
    const note = document.createElement('p');
    note.className = 'note';
    const cells = propCells(e, p).length;
    note.textContent = `${e.frameWidth}x${e.frameHeight} px`
      + `${e.asset.scale ? ` drawn at ${e.asset.scale}x` : ''}`
      + `${p.scale ? ` · instance ${p.scale}x` : ''}`
      + ` · blocks ${cells} cell(s)`
      + ` · depth ${e.asset.depth}${p.depth ? ` ${p.depth > 0 ? '+' : ''}${p.depth}` : ''}`
      + `${e.asset.ground ? ' · walk-on' : ''}`;
    host.append(note);
  }

  buildInteractionFields(host, sel, p);
}

/* ───────────────────────── the interaction field ─────────────────────────
 *
 * WHAT THIS PANEL CAN AND CANNOT DO
 *
 * It chooses a KIND from a closed list, and then an IDENTIFIER from content
 * that already exists and was already approved: a note from notes.ts, a
 * villager from npcs.ts, a sample or an archive from the investigation. Every
 * list below is read from the content files, so there is nothing here to keep in
 * step and nothing here to type.
 *
 * There is no box for prose. The only free text is `label`, the verb on the
 * prompt, capped at LABEL_MAX characters. That is AGENTS.md §4: a tool that
 * could write what a crate says is a tool that could hand a student a finding
 * they were supposed to work out. The cap is enforced again in validateWorld,
 * because the file can also be edited by hand.
 */

function patchInteract(sel: Sel, change: Partial<Interaction>) {
  doc.edit('interaction', (w) => {
    const prop = w.props[sel.i];
    if (!prop) return;
    const next: Interaction = { kind: 'none', ...prop.interact, ...change };
    if (next.kind === 'none') delete prop.interact;
    else prop.interact = next;
  });
}

function head(host: HTMLElement, text: string) {
  const h = document.createElement('p');
  h.className = 'group-head';
  h.textContent = text;
  host.append(h);
}

function picker(
  options: Array<{ value: string; label: string; group?: string }>,
  value: string | undefined,
  placeholder: string,
  onChange: (v: string) => void,
): HTMLSelectElement {
  const sel = document.createElement('select');
  const none = document.createElement('option');
  none.value = '';
  none.textContent = placeholder;
  none.selected = !value;
  sel.append(none);
  const groups = new Map<string, HTMLOptGroupElement>();
  for (const o of options) {
    const opt = document.createElement('option');
    opt.value = o.value;
    opt.textContent = o.label;
    opt.selected = o.value === value;
    if (o.group) {
      let g = groups.get(o.group);
      if (!g) {
        g = document.createElement('optgroup');
        g.label = o.group;
        groups.set(o.group, g);
        sel.append(g);
      }
      g.append(opt);
    } else {
      sel.append(opt);
    }
  }
  sel.addEventListener('change', () => onChange(sel.value));
  return sel;
}

function buildInteractionFields(host: HTMLElement, sel: Sel, p: WorldProp) {
  head(host, 'Interaction');
  const it = p.interact;
  const kind: InteractionKind = it?.kind ?? 'none';

  host.append(field('when used', picker(
    INTERACTION_KINDS.filter((k) => k !== 'none').map((k) => ({
      value: k, label: `${k} — ${KIND_VERBS[k]}`,
    })),
    kind === 'none' ? undefined : kind,
    '— nothing —',
    (v) => patchInteract(sel, { kind: (v || 'none') as InteractionKind }),
  )));

  if (kind === 'none') {
    const note = document.createElement('p');
    note.className = 'note';
    note.textContent = 'Scenery. Pressing E at it does nothing.';
    host.append(note);
    return;
  }

  if (kind === 'enter' || kind === 'travel') buildDestinationFields(host, sel, p);
  if (kind === 'examine') {
    host.append(field('note', picker(
      NOTES.map((n) => ({ value: n.id, label: n.summary, group: n.group })),
      it?.note,
      '— choose an approved note —',
      (v) => patchInteract(sel, { note: v || undefined }),
    )));
  }
  if (kind === 'talk') {
    host.append(field('who', picker(
      atlas.villagers.map((v) => ({ value: v.id, label: v.name || v.id })),
      it?.npc,
      '— choose a villager —',
      (v) => patchInteract(sel, { npc: v || undefined }),
    )));
  }
  if (kind === 'sample' || kind === 'readout') {
    host.append(field('sample', picker(
      INVESTIGATION.samples.map((sm) => ({ value: sm.id, label: `${sm.id} — ${sm.label}` })),
      it?.sample,
      '— choose a sample —',
      (v) => patchInteract(sel, { sample: v || undefined }),
    )));
  }
  if (kind === 'document') {
    host.append(field('document', picker(
      [{ value: 'brief', label: 'the case brief' }, { value: 'notebook', label: 'the notebook' }],
      it?.document,
      '— choose a document —',
      (v) => patchInteract(sel, { document: v || undefined }),
    )));
  }
  if (kind === 'archive') {
    host.append(field('archive', picker(
      INVESTIGATION.tools.map((t) => ({ value: t.name, label: t.name })),
      it?.archive,
      '— choose an archive —',
      (v) => patchInteract(sel, { archive: v || undefined }),
    )));
  }

  const label = document.createElement('input');
  label.type = 'text';
  label.maxLength = LABEL_MAX;
  label.value = it?.label ?? '';
  label.placeholder = KIND_VERBS[kind];
  label.addEventListener('change', () => patchInteract(sel, {
    label: label.value.trim() || undefined,
  }));
  host.append(field('prompt', label));

  const note = document.createElement('p');
  note.className = 'note';
  note.textContent = `The prompt is a verb and nothing else, at most ${LABEL_MAX} `
    + 'characters. What it shows is written in src/content/, not here.';
  host.append(note);
}

function buildDestinationFields(host: HTMLElement, sel: Sel, p: WorldProp) {
  const it = p.interact!;
  const to = it.to;
  host.append(field('goes to', picker(
    doc.project.worlds.map((w) => ({ value: w.id, label: w.name || w.id })),
    to?.place,
    '— choose a map —',
    (v) => {
      // Default the arrival to that map's spawn, which is always inside it and
      // is almost always where you want to come out. 0,0 is a corner that may
      // well be a wall.
      const there = worldIn(doc.project, v);
      patchInteract(sel, {
        to: {
          place: v,
          x: to?.x ?? there?.spawn.x ?? 0,
          y: to?.y ?? there?.spawn.y ?? 0,
          ...(to?.facing ? { facing: to.facing } : {}),
        },
      });
    },
  )));
  if (!to) return;

  const setTo = (change: Partial<Destination>) => patchInteract(sel, { to: { ...to, ...change } });
  host.append(
    field('arrive x', numberInput(to.x, 1, (v) => setTo({ x: Math.max(0, Math.round(v)) }))),
    field('arrive y', numberInput(to.y, 1, (v) => setTo({ y: Math.max(0, Math.round(v)) }))),
    field('facing', picker(
      WORLD_FACINGS.map((f) => ({ value: f, label: f })),
      to.facing,
      '— unchanged —',
      (v) => setTo({ facing: (v || undefined) as Facing | undefined }),
    )),
  );

  if (it.kind === 'travel') {
    host.append(field('effect', picker(
      [
        { value: 'fade', label: 'fade — a doorway' },
        { value: 'flash', label: 'flash — a jump in time' },
        { value: 'dissolve', label: 'dissolve — slow, cold' },
      ],
      it.effect,
      '— fade —',
      (v) => patchInteract(sel, { effect: (v || undefined) as Interaction['effect'] }),
    )));
  }

  const acts = document.createElement('div');
  acts.className = 'actions';
  acts.append(button(
    'Arrive at its spawn',
    'Use the destination map\u2019s player start as the arrival cell',
    () => {
      const there = worldIn(doc.project, to.place);
      if (there) setTo({ x: there.spawn.x, y: there.spawn.y });
    },
  ));
  acts.append(button('Open that map', 'Edit the destination', () => selectMap(to.place)));
  host.append(acts);
}

function buildPersonFields(host: HTMLElement, sel: Sel, n: WorldNpc) {
  const facing = document.createElement('select');
  for (const f of FACINGS) {
    const o = document.createElement('option');
    o.value = f;
    o.textContent = f;
    o.selected = (n.facing ?? 'down') === f;
    facing.append(o);
  }
  facing.addEventListener('change', () => patch(sel, { facing: facing.value as WorldNpc['facing'] }));
  host.append(field('facing', facing));

  host.append(field('roam', numberInput(n.roam ?? 0, 1, (v) => patch(sel, {
    roam: Math.max(0, Math.round(v)) || undefined,
  }))));

  /*
   * Who they are — chosen from the villagers that already exist, never typed.
   *
   * Attaching an id borrows that villager's name and their APPROVED lines.
   * There is no box here to write a new line in, and there will not be: see
   * WorldNpc in src/content/world.ts and AGENTS.md §4.
   */
  const who = document.createElement('select');
  const none = document.createElement('option');
  none.value = '';
  none.textContent = '— nobody (scenery) —';
  none.selected = !n.npc;
  who.append(none);
  for (const v of atlas.villagers) {
    const o = document.createElement('option');
    o.value = v.id;
    o.textContent = v.name || v.id;
    o.selected = n.npc === v.id;
    who.append(o);
  }
  who.addEventListener('change', () => {
    // Identity only. The sprite stays whatever was placed: the village cast is
    // drawn at 16 px, and inheriting their sheet would shrink a person to a
    // thumbnail the moment you said who they were on a 64 px map.
    patch(sel, { npc: who.value || undefined });
  });
  host.append(field('who', who));

  const note = document.createElement('p');
  note.className = 'note';
  const theirName = atlas.villagers.find((v) => v.id === n.npc)?.name ?? n.npc;
  note.textContent = n.npc
    ? `Speaks the lines already written for ${theirName} in src/content/npcs.ts.`
    : 'Scenery. Stands there and says nothing. Dialogue is written in '
      + 'src/content/npcs.ts, not here.';
  host.append(note);
}

function actions(): HTMLElement {
  const d = document.createElement('div');
  d.className = 'actions';
  const mk = (label: string, fn: () => void) => {
    const b = document.createElement('button');
    b.textContent = label;
    b.addEventListener('click', fn);
    return b;
  };
  d.append(
    mk('Duplicate', duplicateSelection),
    mk('Delete', deleteSelection),
    mk('Flip', () => doc.edit('flip', (w) => {
      for (const sel of selected) {
        if (sel.k !== 'p') continue;
        w.props[sel.i].flip = !w.props[sel.i].flip || undefined;
      }
    })),
  );
  return d;
}

function buildWorldProps() {
  const host = $('worldprops');
  host.replaceChildren();
  const w = doc.world;

  const name = document.createElement('input');
  name.type = 'text';
  name.value = w.name;
  name.addEventListener('change', () => doc.edit('rename', (d) => { d.name = name.value; }));
  host.append(field('name', name));

  const id = document.createElement('input');
  id.type = 'text';
  id.value = w.id;
  id.addEventListener('change', () => doc.edit('id', (d) => { d.id = id.value.trim(); }));
  host.append(field('id', id));

  host.append(
    field('width', numberInput(w.width, 1, (v) => resize2(Math.max(1, Math.round(v)), w.height))),
    field('height', numberInput(w.height, 1, (v) => resize2(w.width, Math.max(1, Math.round(v))))),
    field('cell px', numberInput(w.tileSize, 1, (v) => doc.edit('tileSize', (d) => {
      d.tileSize = Math.max(1, Math.round(v));
    }))),
  );

  const note = document.createElement('p');
  note.className = 'note';
  note.textContent = `${w.props.length} object(s)`
    + `${w.npcs?.length ? ` · ${w.npcs.length} person(s)` : ''}`
    + ` · tileset "${w.tileset}" · actor "${w.actor}"`
    + ` · spawn ${w.spawn.x},${w.spawn.y}`;
  host.append(note);

  const sq = document.createElement('button');
  sq.textContent = 'Make square';
  sq.addEventListener('click', () => {
    const n = Math.max(w.width, w.height);
    resize2(n, n);
  });
  host.append(sq);
}

function resize2(width: number, height: number) {
  doc.edit('resize', (d) => {
    const r = resizeWorld(d, width, height, material || Object.keys(d.materials)[0]);
    Object.assign(d, r);
  });
  fit();
}

function buildProblems() {
  const host = $('problems');
  host.replaceChildren();
  /*
   * The open map first, then the project's own problems.
   *
   * A project check repeats every world's problems with its id in front, which
   * is noise here — so those are filtered out by rebuilding exactly the strings
   * it would have produced. What is left is what only a project can see: a door
   * to a map that is not here, an arrival cell outside the map it arrives in,
   * two maps sharing an id.
   */
  const lines: string[] = [...validateWorld(doc.world)];
  const perWorld = new Set(doc.project.worlds
    .flatMap((w) => validateWorld(w).map((m) => `${w.id}: ${m}`)));
  for (const m of validateProject(doc.project)) if (!perWorld.has(m)) lines.push(m);
  if (terrainError) lines.push(terrainError);
  for (const p of doc.world.props) {
    if (!atlas.props.get(p.key)) lines.push(`no asset called "${p.key}" — it will not draw`);
  }
  for (const m of atlas.problems) lines.push(m);
  if (!lines.length) {
    const p = document.createElement('p');
    p.className = 'dim';
    p.textContent = 'None.';
    host.append(p);
    return;
  }
  for (const l of [...new Set(lines)].slice(0, 12)) {
    const p = document.createElement('p');
    p.className = 'bad';
    p.textContent = l;
    host.append(p);
  }
}

function updateStatus() {
  const w = doc.world;
  const cell = hoverCell ? `${hoverCell[0]},${hoverCell[1]}` : '—';
  const maps = doc.project.worlds.length;
  $('status').textContent = `${doc.project.name} (${maps} map${maps === 1 ? '' : 's'})`
    + `  ·  ${w.name}  ·  ${w.width}x${w.height} cells @ ${w.tileSize}px`
    + `  ·  ${w.props.length} objects  ·  cursor ${cell}  ·  ${Math.round(cam.zoom * 100)}%`;
  $('zoomlabel').textContent = `${Math.round(cam.zoom * 100)}%`;
  const hints: Record<Tool, string> = {
    select: 'drag to move · shift-click to add · Ctrl/Cmd-D duplicate · Del to remove\narrows nudge a cell, shift-arrows nudge a quarter',
    paint: 'drag to paint · [ and ] change the brush',
    place: libraryKey ? `click to place ${libraryKey}` : 'choose an object on the left',
    spawn: 'click a cell to move where the player starts',
  };
  $('hint').textContent = `${hints[tool]}\nspace or middle-drag to pan · wheel to zoom · F to fit`;
}

/* ───────────────────────── editing ───────────────────────── */

function patch(sel: Sel, change: Partial<WorldProp & WorldNpc>) {
  doc.edit('edit', (w) => { Object.assign(listOf(w, sel.k)[sel.i], change); });
}

function deleteSelection() {
  if (!selected.length) return;
  const goneP = new Set(selected.filter((s) => s.k === 'p').map((s) => s.i));
  const goneN = new Set(selected.filter((s) => s.k === 'n').map((s) => s.i));
  doc.edit('delete', (w) => {
    if (goneP.size) w.props = w.props.filter((_, i) => !goneP.has(i));
    if (goneN.size && w.npcs) w.npcs = w.npcs.filter((_, i) => !goneN.has(i));
  });
  selected = [];
  refreshChrome();
  requestRender();
}

function duplicateSelection() {
  if (!selected.length) return;
  const copies = selected
    .map((sel) => ({ sel, src: entityAt(doc.world, sel) }))
    .filter((c) => c.src);
  doc.edit('duplicate', (w) => {
    for (const c of copies) {
      listOf(w, c.sel.k).push({ ...c.src!, x: c.src!.x + 1, y: c.src!.y + 1 });
    }
  });
  // Select the copies, so the next drag moves what was just made rather than
  // the original underneath it.
  const added: Sel[] = [];
  let np = doc.world.props.length - copies.filter((c) => c.sel.k === 'p').length;
  let nn = (doc.world.npcs ?? []).length - copies.filter((c) => c.sel.k === 'n').length;
  for (const c of copies) {
    if (c.sel.k === 'p') { added.push({ k: 'p', i: np }); np += 1; }
    else { added.push({ k: 'n', i: nn }); nn += 1; }
  }
  selected = added;
  refreshChrome();
  requestRender();
}

function brushCells([cx, cy]: [number, number]): Array<[number, number]> {
  const r = (brush - 1) / 2;
  const out: Array<[number, number]> = [];
  for (let y = cy - r; y <= cy + r; y += 1) {
    for (let x = cx - r; x <= cx + r; x += 1) {
      if (x >= 0 && y >= 0 && x < doc.world.width && y < doc.world.height) out.push([x, y]);
    }
  }
  return out;
}

/**
 * Paint, coalescing a stroke into ONE undo step.
 *
 * `strokeBase` is the world as it was when the pointer went down. Every move
 * event rewrites from that base rather than pushing a new step, so undo after
 * dragging a brush across the map takes back the stroke, not the last cell of
 * it. Anything else makes undo useless for the tool it is most needed for.
 */
let strokeBase: World | null = null;
let strokePainted = new Set<string>();

function paintAt(cell: [number, number]) {
  if (!strokeBase) return;
  for (const [x, y] of brushCells(cell)) strokePainted.add(`${x},${y}`);
  const base = strokeBase;
  const rows = [...base.terrain];
  for (const k of strokePainted) {
    const [x, y] = k.split(',').map(Number);
    rows[y] = rows[y].slice(0, x) + material + rows[y].slice(x + 1);
  }
  doc.world = { ...base, terrain: rows };
  doc.version += 1;
  gridVersion = -1;
  requestRender();
}

function endStroke() {
  if (!strokeBase || !strokePainted.size) { strokeBase = null; return; }
  const painted = doc.world;
  doc.world = strokeBase;
  strokeBase = null;
  strokePainted = new Set();
  doc.edit('paint', (w) => { w.terrain = painted.terrain; });
}

function snapTo([cx, cy]: [number, number]): { x: number; y: number; ox: number; oy: number } {
  return { x: cx, y: cy, ox: 0, oy: 0 };
}

/**
 * Turn a point into a cell and a nudge.
 *
 * The point is where the prop's ANCHOR goes — the middle of its base, since
 * that is what the manifest's origin means — and a prop with no nudge anchors
 * at the bottom centre of its cell. So the cell is the one whose anchor is
 * NEAREST, not the one the pointer happens to be inside, and the nudge is
 * whatever is left over.
 *
 * Deriving the cell from `floor` instead looks equivalent and is not: a click
 * on the line between two rows is inside the lower one, so the prop would be
 * recorded a row down with a nudge of a whole cell back up. Same picture, wrong
 * cell — and the cell is what collision and depth sorting use, so the object
 * would block the wrong ground and sort in front of things it is behind.
 *
 * Normalising this way also keeps every nudge within half a cell, which is what
 * makes `ox`/`oy` readable in the file.
 */
function snapPoint(wx: number, wy: number): { x: number; y: number; ox: number; oy: number } {
  const T = doc.world.tileSize;
  const div = Number($<HTMLSelectElement>('snap').value);
  const fx = wx / T - 0.5;
  const fy = wy / T - 1;
  const x = Math.round(fx);
  const y = Math.round(fy);
  let ox = fx - x;
  let oy = fy - y;
  if (div > 0) {
    ox = Math.round(ox * div) / div;
    oy = Math.round(oy * div) / div;
  }
  return { x, y, ox: round4(ox), oy: round4(oy) };
}

function placeAt(wx: number, wy: number) {
  if (!libraryKey) return;
  const s = snapPoint(wx, wy);
  if (s.x < 0 || s.y < 0 || s.x >= doc.world.width || s.y >= doc.world.height) return;
  if (libraryKind === 'n') {
    // People stand ON a cell. No sub-cell nudge: they walk the grid, and a
    // villager half a cell off it would step back onto the grid the moment
    // they moved.
    doc.edit('place person', (w) => {
      listOf(w, 'n').push({ sprite: libraryKey, x: s.x, y: s.y, facing: 'down' } as WorldNpc);
    });
    selected = [{ k: 'n', i: (doc.world.npcs ?? []).length - 1 }];
  } else {
    doc.edit('place', (w) => {
      w.props.push({
        key: libraryKey,
        x: s.x,
        y: s.y,
        ...(s.ox ? { ox: s.ox } : {}),
        ...(s.oy ? { oy: s.oy } : {}),
      });
    });
    selected = [{ k: 'p', i: doc.world.props.length - 1 }];
  }
  refreshChrome();
  requestRender();
}

/* ───────────────────────── pointer ───────────────────────── */

let drag: null | {
  mode: 'pan' | 'move' | 'paint';
  sx: number; sy: number;
  camx: number; camy: number;
  base?: Array<{ sel: Sel; x: number; y: number; ox: number; oy: number }>;
  moved: boolean;
} = null;
let spaceDown = false;

function cellAt(wx: number, wy: number): [number, number] | null {
  const T = doc.world.tileSize;
  const x = Math.floor(wx / T);
  const y = Math.floor(wy / T);
  if (x < 0 || y < 0 || x >= doc.world.width || y >= doc.world.height) return null;
  return [x, y];
}

function pointerWorld(ev: PointerEvent): [number, number] {
  const r = canvas.getBoundingClientRect();
  return toWorld(cam, ev.clientX - r.left, ev.clientY - r.top);
}

function onDown(ev: PointerEvent) {
  // Capture keeps a drag alive when the pointer leaves the canvas. It throws on
  // a synthetic event with no real pointer behind it, which is how the test
  // harness drives a drag, and losing capture is not worth failing over.
  try { canvas.setPointerCapture(ev.pointerId); } catch { /* not capturable */ }
  const [wx, wy] = pointerWorld(ev);
  const panning = ev.button === 1 || ev.button === 2 || spaceDown;

  if (panning) {
    drag = { mode: 'pan', sx: ev.clientX, sy: ev.clientY, camx: cam.x, camy: cam.y, moved: false };
    canvas.classList.add('panning');
    return;
  }
  if (ev.button !== 0) return;

  if (tool === 'paint') {
    strokeBase = cloneWorld(doc.world);
    strokePainted = new Set();
    const c = cellAt(wx, wy);
    if (c) paintAt(c);
    drag = { mode: 'paint', sx: ev.clientX, sy: ev.clientY, camx: cam.x, camy: cam.y, moved: false };
    return;
  }
  if (tool === 'place') { placeAt(wx, wy); return; }
  if (tool === 'spawn') {
    const c = cellAt(wx, wy);
    if (c) doc.edit('spawn', (w) => { w.spawn = { x: c[0], y: c[1] }; });
    return;
  }

  // select
  const hit = pickAt(doc.world, atlas, wx, wy);
  if (!hit) {
    if (!ev.shiftKey) selected = [];
    refreshChrome();
    requestRender();
    return;
  }
  const already = selected.some((s2) => sameSel(s2, hit));
  if (ev.shiftKey) {
    selected = already ? selected.filter((s2) => !sameSel(s2, hit)) : [...selected, hit];
  } else if (!already) {
    selected = [hit];
  }
  drag = {
    mode: 'move',
    sx: ev.clientX,
    sy: ev.clientY,
    camx: cam.x,
    camy: cam.y,
    base: selected.map((sel) => {
      const t = entityAt(doc.world, sel)!;
      return { sel, x: t.x, y: t.y, ox: t.ox ?? 0, oy: t.oy ?? 0 };
    }),
    moved: false,
  };
  refreshChrome();
  requestRender();
}

function onMove(ev: PointerEvent) {
  const [wx, wy] = pointerWorld(ev);
  hoverCell = cellAt(wx, wy);

  if (!drag) { requestRender(); return; }
  drag.moved = true;

  if (drag.mode === 'pan') {
    cam.x = drag.camx - (ev.clientX - drag.sx) / cam.zoom;
    cam.y = drag.camy - (ev.clientY - drag.sy) / cam.zoom;
    requestRender();
    return;
  }
  if (drag.mode === 'paint') {
    if (hoverCell) paintAt(hoverCell);
    return;
  }
  // move
  const T = doc.world.tileSize;
  const div = Number($<HTMLSelectElement>('snap').value);
  let dx = (ev.clientX - drag.sx) / cam.zoom / T;
  let dy = (ev.clientY - drag.sy) / cam.zoom / T;
  if (div > 0) {
    dx = Math.round(dx * div) / div;
    dy = Math.round(dy * div) / div;
  }
  const base = drag.base!;
  /*
   * Live preview without pushing history — the undo step is committed on
   * pointer-up, so a drag is one step rather than sixty.
   *
   * Only the props array is rebuilt. Deep-copying the world here instead would
   * serialise the whole terrain on every pointer event, which is invisible on a
   * 20 x 11 quay and a stutter on a 128 x 128 village — and the terrain cannot
   * change during a drag anyway.
   */
  const next: World = {
    ...doc.world,
    props: doc.world.props.slice(),
    ...(doc.world.npcs ? { npcs: doc.world.npcs.slice() } : {}),
  };
  for (const b of base) {
    const list = listOf(next, b.sel.k);
    list[b.sel.i] = { ...list[b.sel.i] };
  }
  for (const b of base) {
    const total = { x: b.x + b.ox + dx, y: b.y + b.oy + dy };
    // The cell is whichever one the anchor is nearest; the remainder becomes
    // the nudge. Rounding the pair together is what keeps a free-snap drag
    // from jumping a cell as the offset crosses a half.
    const cellX = Math.floor(total.x + 0.5);
    const cellY = Math.floor(total.y + 0.5);
    const t = listOf(next, b.sel.k)[b.sel.i] as WorldProp & WorldNpc;
    t.x = Math.max(0, Math.min(next.width - 1, cellX));
    t.y = Math.max(0, Math.min(next.height - 1, cellY));
    if (b.sel.k === 'p') {
      t.ox = round4(total.x - t.x);
      t.oy = round4(total.y - t.y);
    }
  }
  doc.world = next;
  doc.version += 1;
  requestRender();
}

const round4 = (v: number) => Math.round(v * 10000) / 10000;

function onUp(ev: PointerEvent) {
  canvas.classList.remove('panning');
  if (!drag) return;
  const d = drag;
  drag = null;
  if (d.mode === 'paint') { endStroke(); refreshChrome(); return; }
  if (d.mode === 'move' && d.moved) {
    /*
     * The preview has already been applied straight onto `doc.world` without
     * touching history. To make the whole drag ONE undo step, put the world
     * back the way it was before the drag started and then commit the preview
     * through `edit`, which is the only thing that pushes history.
     */
    const movedProps = doc.world.props.map((p) => ({ ...p }));
    const movedNpcs = (doc.world.npcs ?? []).map((n) => ({ ...n }));
    const before: World = {
      ...doc.world,
      props: doc.world.props.slice(),
      ...(doc.world.npcs ? { npcs: doc.world.npcs.slice() } : {}),
    };
    for (const b of d.base!) {
      const list = listOf(before, b.sel.k);
      list[b.sel.i] = {
        ...list[b.sel.i],
        x: b.x,
        y: b.y,
        ...(b.sel.k === 'p' ? { ox: b.ox || undefined, oy: b.oy || undefined } : {}),
      };
    }
    doc.world = before;
    doc.edit('move', (w) => {
      w.props = movedProps;
      if (movedNpcs.length || w.npcs) w.npcs = movedNpcs;
    });
  }
  void ev;
  refreshChrome();
}

/* ───────────────────────── files ───────────────────────── */

function download(text: string, name: string) {
  const blob = new Blob([text], { type: 'application/json' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = name;
  a.click();
  URL.revokeObjectURL(a.href);
}

/** The whole project: every map and every connection between them, one file. */
function exportProject() {
  const slug = doc.project.name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
  download(projectToJson(doc.project), `${slug || 'project'}.project.json`);
  doc.saved = true;
  refreshChrome();
}

/**
 * One map, on its own.
 *
 * Still worth having: `PLACES` in src/content/places.ts takes a single world,
 * and a map lifted out of a project is a complete world — see the note at the
 * top of project.ts. Its doors will name maps that are not there, which is
 * exactly what `validateProject` reports when it is imported somewhere else.
 */
function exportJson() {
  download(worldToJson(doc.world), `${doc.world.id || 'world'}.json`);
  doc.saved = true;
  refreshChrome();
}

/**
 * Open a file, whether it holds a project or a single map.
 *
 * Sniffed by trying the project format first and falling back to a world, which
 * is the behaviour an author expects from one Open button. A world is imported
 * INTO the open project, replacing the map on screen; a project replaces
 * everything, which is why it asks.
 */
function importJson(text: string) {
  const asProject = projectFromJson(text);
  if ('project' in asProject) {
    if (!doc.saved
      && !confirm('Replace everything in this editor with the project in that file?')) return;
    doc.replaceProject(asProject.project);
    selected = [];
    material = Object.keys(doc.world.materials)[0] ?? '';
    buildMaterials();
    gridVersion = -1;
    fit();
    return;
  }
  const got = worldFromJson(text);
  if ('errors' in got) {
    alert('That file is neither a project nor a map this editor can open.\n\n'
      + `As a project:\n${asProject.errors.join('\n')}\n\n`
      + `As one map:\n${got.errors.join('\n')}`);
    return;
  }
  doc.replace(got.world);
  selected = [];
  material = Object.keys(doc.world.materials)[0] ?? '';
  buildMaterials();
  gridVersion = -1;
  fit();
}

/**
 * Hand the whole project to the game and open it.
 *
 * The PROJECT is staged, not just the map on screen, because the thing most
 * worth testing is a connection — and a door whose destination was not handed
 * over leads nowhere. The game reads both keys (see places.ts); the single-world
 * key is written too, so a tab already open on `?place=draft` still works.
 *
 * Written straight to localStorage. Nothing leaves the browser — AGENTS.md §2.
 */
function playtest() {
  const problems = validateProject(doc.project);
  if (problems.length) {
    alert(`This project will not load yet:\n\n${problems.join('\n')}`);
    return;
  }
  doc.flushDraft();
  // Play-testing starts on the map being edited, which is what "Play-test" means
  // while you are looking at one. The project's own `start` is what the game
  // uses when it is opened without a place.
  const staged: Project = { ...doc.project, start: doc.current };
  const w = asWorld({ ...doc.world, id: doc.world.id || 'draft' });
  try {
    localStorage.setItem(PROJECT_KEY, projectToJson(staged));
    localStorage.setItem(PLAYTEST_KEY, worldToJson(w));
  } catch (e) {
    alert(`Could not hand the project to the game: ${(e as Error).message}`);
    return;
  }
  window.open('./index.html?place=draft', 'saltwater-playtest');
}

/* ───────────────────────── wiring ───────────────────────── */

function setTool(t: Tool) {
  tool = t;
  for (const b of document.querySelectorAll<HTMLButtonElement>('#tools button')) {
    b.classList.toggle('on', b.dataset.tool === t);
  }
  $('paintpanel').hidden = t !== 'paint';
  canvas.classList.toggle('painting', t === 'paint' || t === 'place' || t === 'spawn');
  requestRender();
}

function wire() {
  for (const b of document.querySelectorAll<HTMLButtonElement>('#tools button')) {
    b.addEventListener('click', () => setTool(b.dataset.tool as Tool));
  }
  $('new').addEventListener('click', newMap);
  $('export').addEventListener('click', exportProject);
  $('exportone').addEventListener('click', exportJson);
  $('open').addEventListener('click', () => $<HTMLInputElement>('file').click());
  $<HTMLInputElement>('file').addEventListener('change', async (e) => {
    const f = (e.target as HTMLInputElement).files?.[0];
    if (f) importJson(await f.text());
    (e.target as HTMLInputElement).value = '';
  });
  $('play').addEventListener('click', playtest);
  $('undo').addEventListener('click', () => { selected = []; doc.undo(); gridVersion = -1; });
  $('redo').addEventListener('click', () => { selected = []; doc.redo(); gridVersion = -1; });
  $('fit').addEventListener('click', fit);
  $('zoomin').addEventListener('click', () => zoomBy(1.25));
  $('zoomout').addEventListener('click', () => zoomBy(0.8));
  $<HTMLInputElement>('showgrid').addEventListener('change', (e) => {
    overlays.grid = (e.target as HTMLInputElement).checked;
    requestRender();
  });
  $<HTMLInputElement>('showcollision').addEventListener('change', (e) => {
    overlays.collision = (e.target as HTMLInputElement).checked;
    requestRender();
  });
  $<HTMLInputElement>('brush').addEventListener('input', (e) => {
    brush = Number((e.target as HTMLInputElement).value);
    $('brushlabel').textContent = String(brush);
    requestRender();
  });
  $<HTMLInputElement>('search').addEventListener('input', buildLibrary);

  canvas.addEventListener('pointerdown', onDown);
  canvas.addEventListener('pointermove', onMove);
  canvas.addEventListener('pointerup', onUp);
  canvas.addEventListener('pointercancel', onUp);
  canvas.addEventListener('contextmenu', (e) => e.preventDefault());
  canvas.addEventListener('wheel', (e) => {
    e.preventDefault();
    const r = canvas.getBoundingClientRect();
    zoomBy(e.deltaY < 0 ? 1.12 : 1 / 1.12, [e.clientX - r.left, e.clientY - r.top]);
  }, { passive: false });

  window.addEventListener('resize', resize);
  window.addEventListener('keydown', onKey);
  window.addEventListener('keyup', (e) => { if (e.code === 'Space') spaceDown = false; });
  window.addEventListener('beforeunload', () => doc.flushDraft());
}

function onKey(e: KeyboardEvent) {
  const t = e.target as HTMLElement;
  if (t && /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName)) return;

  if (e.code === 'Space') { spaceDown = true; e.preventDefault(); return; }
  const mod = e.metaKey || e.ctrlKey;
  if (mod && e.key.toLowerCase() === 'z') {
    e.preventDefault();
    selected = [];
    gridVersion = -1;
    if (e.shiftKey) doc.redo(); else doc.undo();
    return;
  }
  if (mod && e.key.toLowerCase() === 'd') { e.preventDefault(); duplicateSelection(); return; }
  if (mod && e.key.toLowerCase() === 's') { e.preventDefault(); exportProject(); return; }
  if (e.key === 'Delete' || e.key === 'Backspace') { e.preventDefault(); deleteSelection(); return; }
  if (e.key === 'Escape') { selected = []; refreshChrome(); requestRender(); return; }
  if (e.key === 'v' || e.key === 'V') { setTool('select'); return; }
  if (e.key === 'b' || e.key === 'B') { setTool('paint'); return; }
  if (e.key === 'p' || e.key === 'P') { setTool('place'); return; }
  if (e.key === 'f' || e.key === 'F') { fit(); return; }
  if (e.key === '[') { brush = Math.max(1, brush - 2); syncBrush(); return; }
  if (e.key === ']') { brush = Math.min(9, brush + 2); syncBrush(); return; }

  const nudge: Record<string, [number, number]> = {
    ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1],
  };
  const d = nudge[e.key];
  if (d && selected.length) {
    e.preventDefault();
    const step = e.shiftKey ? 0.25 : 1;
    doc.edit('nudge', (w) => {
      for (const sel of selected) {
        const t = listOf(w, sel.k)[sel.i] as WorldProp & WorldNpc;
        if (!t) continue;
        // People walk the grid, so they move by whole cells whatever the
        // modifier says; a villager on half a cell would step back onto the
        // grid the moment they moved.
        const s2 = sel.k === 'n' ? Math.sign(step) || 1 : step;
        const tx = t.x + (t.ox ?? 0) + d[0] * s2;
        const ty = t.y + (t.oy ?? 0) + d[1] * s2;
        t.x = Math.max(0, Math.min(w.width - 1, Math.floor(tx + 0.5)));
        t.y = Math.max(0, Math.min(w.height - 1, Math.floor(ty + 0.5)));
        if (sel.k === 'p') {
          t.ox = round4(tx - t.x) || undefined;
          t.oy = round4(ty - t.y) || undefined;
        }
      }
    });
  }
}

function syncBrush() {
  $<HTMLInputElement>('brush').value = String(brush);
  $('brushlabel').textContent = String(brush);
  requestRender();
}

boot().catch((e) => {
  document.body.innerHTML = `<pre style="padding:20px;color:#E07A5F">`
    + `The editor could not start.\n\n${(e as Error).stack ?? e}</pre>`;
});
